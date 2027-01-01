// First-run onboarding (docs/spec/ux.md §2) and the upgrade's "Check my
// plan" short flow (§2 "Existing users"), as full-screen steps with no tab
// bar. setupScreen(root) is main.js's hook: it draws the flow (or the
// upgrade screen) while meta.setupPending says setup isn't finished, and
// returns false when the normal tabs should show.
//
// Answers are a draft saved as you go (this browser only), so a reload
// resumes on the same step. Nothing is written to the plan until the last
// step; the plan is then built by the engine (defaultProgramSettings,
// newProgramState, applyPlanChange). No log is ever changed.

import * as G from "../gen/index.js";
import { STATE, now, render, todayKey, todayDay, persistProfile, persistProgramStates, persistMeta, persistLogs, invalidate } from "../state.js";
import * as LB from "../engine/logbook.js";
import { parseTime, assumedRunGoal } from "../engine/paces.js";
import { parseDecimal } from "../engine/inputs.js";
import { esc, fmtDate } from "./html.js";
import { maskTimeInput } from "./components.js";
import { ts, optsSetup } from "./strings-setup.js";
import { GEAR_GROUPS, GYM_PRESET_ITEMS, GYM_PRESET_ORDER, checkedCount, toggleItem } from "./gear.js";
import { expandEquipment, isFullGym } from "./onboarding-gym.js";
import { equipmentSwaps, gymSwapRecords } from "../gym.js";
import { renderUpgradeIntro, UPGRADE_STEPS, upgradeSteps, checkDraft } from "./upgrade-screen.js";
import { parseImport } from "../store.js";
import { confirmRestore } from "./data-card.js";

export const LIB = () => G.defaultData().library;
export const PROGRAMS = () => G.defaultData().programs;
export const DAY3 = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const LETTER = ["M", "T", "W", "T", "F", "S", "S"];
export const LEVELS = ["beginner", "intermediate", "advanced", "elite"];
export const HISTORY = ["lt1", "1to3", "3plus", "compete"];
export const levelName = l => ts(`level.${l}`);
const DRAFT_KEY = "ironlog-setup-draft";
const RUN_GOALS = [5000, 10000, 21097.5];

// ---------- Flow state ----------
// F = { mode: "fresh" | "check", step, d: answers, err }
let F = null;
let introShown = false;

function saveDraft(){
  try{ localStorage.setItem(DRAFT_KEY, JSON.stringify({ mode: F.mode, step: F.step, d: F.d })); }catch{ /* private mode: no resume */ }
}
function loadDraft(mode){
  try{
    const v = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null");
    if(v && v.mode === mode && v.d && typeof v.d === "object") return v;
  }catch{ /* ignore */ }
  return null;
}
export function clearDraft(){ try{ localStorage.removeItem(DRAFT_KEY); }catch{ /* ignore */ } }

// ---------- Helpers shared with the upgrade flow ----------

export const programKeyOf = d => d.program === "crossfit" ? (d.cfMode === "class" ? "crossfitClass" : "crossfit") : d.program;
// Intro to Lifting: a fixed course with one level and a choice of version, so
// setup skips the level, block length and maxes.
export const isCourse = d => !!(PROGRAMS()[programKeyOf(d)] || {}).course;
const levelOf = d => isCourse(d) ? "beginner" : d.level;
const versionOf = d => isCourse(d) ? d.introMode || "standard" : undefined;
const versionName = d => (G.courseVersion(PROGRAMS()[programKeyOf(d)], { templateSet: versionOf(d) }) || {}).name || "";
export const sexOf = d => d.sex === "female" || d.sex === "male" ? d.sex : null;

// Hyrox division id from the division type and the category.
export function divisionId(d){
  const cat = d.category || (sexOf(d) === "female" ? "women" : sexOf(d) === "male" ? "men" : null) || "men";
  const C = cat[0].toUpperCase() + cat.slice(1);
  const type = d.division || "open";
  if(type === "pro") return cat === "women" ? "womenPro" : "menPro";
  if(type === "doubles") return `doubles${C}`;
  if(type === "relay") return `relay${C}`;
  return cat === "women" ? "womenOpen" : "menOpen";
}

// "1:25:00" or "24:30" -> seconds, or null.
export function timeSec(raw){
  const s = String(raw || "").trim();
  if(!s) return null;
  const v = parseTime(s);
  return v > 0 ? v : NaN;
}

// A Hyrox finish time: null when empty, NaN outside 45 min to 4 h.
export function hyroxGoalSec(raw){
  const v = timeSec(raw);
  return v == null || Number.isNaN(v) ? v : (v >= 2700 && v <= 14400 ? v : NaN);
}

export function bodyweightOf(d){
  const p = parseDecimal(d.bw);
  return p.valid && !p.empty && p.value >= 30 && p.value <= 250 ? p.value : null;
}

// The level suggestion (ux §2 step 3) from the engine: maxes when there are
// any, training history alone otherwise, with the reason in plain words.
export function levelSuggestion(d, knownMaxes = {}){
  const m = {};
  for(const [k, v] of Object.entries(knownMaxes)) if(v > 0) m[k] = v;
  const r = G.suggestLevel({ bodyweightKg: bodyweightOf(d), sex: sexOf(d), trainingHistory: d.history || null }, m);
  return { level: r.level, reason: r.reason };
}

// Day-count options for the program and level (engine).
export function dayCounts(d){
  try{ return G.validDayCounts(programKeyOf(d), levelOf(d), { templateSet: versionOf(d) }); }catch{ return { options: [], unavailable: [] }; }
}

// The template's own weekdays for a count, or the engine's best spread.
export function defaultWeekdays(d, n){
  try{
    const l = G.defaultLayout(programKeyOf(d), levelOf(d), n, null, { templateSet: versionOf(d) });
    const days = l.layout.map((x, i) => (x.length ? i : -1)).filter(i => i >= 0);
    if(days.length === n) return days;
  }catch{ /* fall through */ }
  const s = G.suggestWeekdays(programKeyOf(d), levelOf(d), n, undefined, { templateSet: versionOf(d) });
  return s[0] || [];
}

// How the sessions land on the picked days: "Mon Long run · Tue Lower".
export function layoutPreview(d){
  if(!d.weekdays || d.weekdays.length !== d.days) return null;
  try{
    const key = programKeyOf(d);
    const r = G.defaultLayout(key, levelOf(d), d.days, d.weekdays, { templateSet: versionOf(d) });
    const prog = PROGRAMS()[key];
    const tpl = G.templateForProgram(prog, levelOf(d), d.days, isCourse(d) && versionOf(d) !== "standard" ? versionOf(d) : undefined);
    const sessionOf = k => prog.sessions[k] || prog.sessions[((tpl && tpl.entries.find(e => e.key === k)) || {}).session];
    const text = r.layout.map((xs, i) => xs.length ? `${DAY3[i]} ${xs.map(k => G.sessionLabel(sessionOf(k), levelOf(d)) || k).join(" + ")}` : null).filter(Boolean).join(" · ");
    return { text, blocked: r.blocked, warned: r.warned };
  }catch{ return null; }
}

export const fmtDays = list => (list || []).slice().sort((a, b) => a - b).map(i => DAY3[i]).join(" ");

// ---------- The plan the answers describe ----------

function gymList(d){
  if(d.preset === "full" && !d.gearAdjusted) return null;
  const list = d.gear || GYM_PRESET_ITEMS[d.preset || "full"];
  return isFullGym(list) ? null : list;
}

function runGoalOf(d){
  if(programKeyOf(d) !== "hybrid") return null;
  const dist = RUN_GOALS.includes(Number(d.runGoal)) ? Number(d.runGoal) : 10000;
  const sec = timeSec(d.runGoalTime);
  return sec > 0 ? { distanceM: dist, timeSec: sec } : assumedRunGoal(dist, d.level || "beginner");
}

// { key, settings, profile, state } for the answers so far.
export function buildPlan(d, { tms = {}, withGymSwaps = true } = {}){
  const key = programKeyOf(d);
  const sex = sexOf(d);
  const level = levelOf(d) || "beginner";
  const settings = G.defaultProgramSettings(key, level, { sex, templateSet: versionOf(d) });
  if(d.days){ settings.daysPerWeek = d.days; settings.preferredWeekdays = (d.weekdays && d.weekdays.length === d.days ? d.weekdays : defaultWeekdays(d, d.days)).slice().sort((a, b) => a - b); }
  if(level !== "beginner" && d.blockWeeks) settings.blockWeeks = d.blockWeeks;
  if(key === "hyrox"){
    const goal = hyroxGoalSec(d.goalTime);
    settings.hyrox = { division: divisionId(d), raceDate: d.raceDate || null, goalSec: goal > 0 ? goal : null };
    if(/^(women|doublesWomen|relayWomen)/.test(settings.hyrox.division)) settings.loadSet = "women";
  }
  const equipment = gymList(d);
  const profile = { ...G.defaultProfile(), ...(STATE.profile || {}), bodyweightKg: bodyweightOf(d), sex,
    equipment, activeProgram: key, programs: { [key]: settings }, runGoal: runGoalOf(d) };
  let state = G.newProgramState(key, { now: now(), tms, weekdays: settings.preferredWeekdays });
  if(withGymSwaps && equipment){
    const gs = equipmentSwaps(state, profile, expandEquipment(equipment), { level });
    state = { ...state, swaps: gymSwapRecords(gs, now().toISOString()) };
  }
  return { key, settings, profile, state };
}

// Lifts this plan loads from a max (percent1RM only, after gym swaps).
export function planMaxLifts(d){
  const { profile, state } = buildPlan(d);
  const seen = new Set(), out = [];
  const from = G.weekIdAt(todayKey());
  for(let i = 0; i < 14; i++){
    let day;
    try{ day = G.sessionsForDate(state, profile, null, [], G.addDays(from, i)); }catch{ continue; }
    for(const x of day.sessions) for(const p of x.parts){
      if(p.kind !== "lift" || !p.exercise || seen.has(p.exercise)) continue;
      const ex = LIB().byId[p.exercise];
      if(!ex || ex.loadMode === "rir" || ex.bodyweight) continue;
      seen.add(p.exercise); out.push(p.exercise);
    }
  }
  return out;
}

// Maxes typed in on the maxes step: { exercise: kg }.
export function typedMaxes(d){
  const out = {};
  for(const [id, m] of Object.entries(d.maxes || {})){
    if(!m || m.unknown) continue;
    if(m.mode === "set"){
      const kg = parseDecimal(m.setKg), reps = Number(m.setReps);
      if(kg.valid && kg.value > 0 && reps >= 1 && reps <= 10) out[id] = Math.round(G.e1rm(kg.value, reps) * 2) / 2;
    } else {
      const kg = parseDecimal(m.kg);
      if(kg.valid && kg.value > 0 && kg.value <= 500) out[id] = kg.value;
    }
  }
  return out;
}
export const maxesForLevel = tms => ({ "back-squat": tms["back-squat"], "front-squat": tms["front-squat"], "bench-press": tms["bench-press"], deadlift: tms.deadlift });

// ---------- Shared bits of markup ----------

export function optCard({ on, pick, name, how, who, chip, extra = "" }){
  return `<div class="opt ${on ? "on" : ""}" role="radio" aria-checked="${!!on}" tabindex="0" data-pick="${esc(pick)}">
    <span class="radio" aria-hidden="true"></span>
    <div style="min-width:0"><div class="nm">${esc(name)}${chip ? ` <span class="chip good">${esc(chip)}</span>` : ""}</div>
      ${how ? `<div class="how">${esc(how)}</div>` : ""}${who ? `<div class="who">${esc(who)}</div>` : ""}</div>${extra}
  </div>`;
}
export function seg(field, value, options, label){
  return `<div class="seg" role="radiogroup" aria-label="${esc(label || field)}" style="grid-template-columns:repeat(${options.length},1fr)">
    ${options.map(([v, l]) => `<button type="button" role="radio" aria-checked="${String(value) === String(v)}" class="${String(value) === String(v) ? "on" : ""}" data-pick="${esc(field)}:${esc(v)}">${esc(l)}</button>`).join("")}</div>`;
}
// `key` makes the error a live region: typing updates it without a redraw.
const field = (label, input, help = "", err = "", key = "") => `<label class="onb-field"><span class="lbl">${esc(label)}</span>${input}${help ? `<span class="onb-help">${esc(help)}</span>` : ""}${key ? `<span class="onb-err" data-live="err-${esc(key)}" role="alert">${esc(err)}</span>` : err ? `<span class="onb-err" role="alert">${esc(err)}</span>` : ""}</label>`;
// `time`: a mm:ss or h:mm:ss field typed on a number pad (components.js maskTimeInput).
export const input = (f, value, { mode = "decimal", placeholder = "", type = "text", min = "", id = "", time = false } = {}) =>
  `<input class="inp${time ? " timefield tab-num" : ""}" ${type === "date" ? `type="date" ${min ? `min="${esc(min)}"` : ""}` : `type="text" inputmode="${mode}"`} data-field="${esc(f)}" id="${esc(id || `f-${f}`)}" value="${esc(value ?? "")}" placeholder="${esc(placeholder)}" autocomplete="off"/>`;

// ---------- Steps (fresh install) ----------

const PROGRAM_CARDS = ["intro", "crossfit", "hyrox", "powerlifting", "hybrid", "strength"];
const PROGRAM_BLURB = { intro: "onb.program.intro", crossfit: "onb.program.crossfit", hyrox: "onb.program.hyrox", powerlifting: "onb.program.powerlifting", hybrid: "onb.program.hybrid", strength: "onb.program.sh" };
function dayRange(key){
  const p = PROGRAMS()[key];
  const tiers = [...Object.values(p.tiers || {}), ...(p.course ? Object.values(p.templateSets || {}) : [])];
  return { min: Math.min(...tiers.map(t => t.days?.min ?? 3)), max: Math.max(...tiers.map(t => t.days?.max ?? 5)) };
}

function programOptions(d){
  if(isCourse(d)){
    return `<div class="onb-opts"><div class="onb-field"><span class="lbl">${esc(ts("onb.intro.version"))}</span>
      <div class="onb-list" role="radiogroup" aria-label="${esc(ts("onb.intro.version"))}">${PROGRAMS()[d.program].course.versions.map(v => optCard({ on: versionOf(d) === v.id, pick: `introMode:${v.id}`, name: v.name, how: v.blurb })).join("")}</div></div></div>`;
  }
  if(d.program === "crossfit"){
    return `<div class="onb-opts">${field(ts("onb.crossfit.mode"), seg("cfMode", d.cfMode || "full", [["full", ts("onb.crossfit.full")], ["class", ts("onb.crossfit.supp")]], ts("onb.crossfit.mode")))}
      ${d.cfMode === "class" ? `<p class="onb-help">${esc(ts("onb.crossfit.supp.help"))}</p>` : ""}</div>`;
  }
  if(d.program === "hyrox"){
    const [open, pro, doubles, relay] = optsSetup("onb.hyrox.division.opts");
    const goal = hyroxGoalSec(d.goalTime);
    return `<div class="onb-opts">
      ${field(ts("onb.hyrox.division"), seg("division", d.division || "open", [["open", open], ["pro", pro], ["doubles", doubles], ["relay", relay]], ts("onb.hyrox.division")), ts("onb.hyrox.division.help"))}
      ${field(ts("onb.hyrox.race"), input("raceDate", d.raceDate || "", { type: "date", min: todayKey() }), ts("onb.hyrox.race.help"), d.raceDate && d.raceDate < todayKey() ? ts("onb.hyrox.race.past") : "", "raceDate")}
      ${field(ts("onb.hyrox.goal"), input("goalTime", d.goalTime || "", { mode: "numeric", time: true, placeholder: "1:25:00" }), ts("onb.hyrox.goal.help"), Number.isNaN(goal) ? ts("onb.hyrox.goal.bad") : "", "goalTime")}
    </div>`;
  }
  if(d.program === "hybrid"){
    const labels = optsSetup("onb.hybrid.goal.opts");
    const sec = timeSec(d.runGoalTime);
    return `<div class="onb-opts">
      ${field(ts("onb.hybrid.goal"), seg("runGoal", d.runGoal || 10000, RUN_GOALS.map((v, i) => [v, labels[i]]), ts("onb.hybrid.goal")), ts("onb.hybrid.goal.help"))}
      ${field(ts("onb.hybrid.goalTime"), input("runGoalTime", d.runGoalTime || "", { mode: "numeric", time: true, placeholder: Number(d.runGoal) === 5000 ? "24:30" : Number(d.runGoal) === 21097.5 ? "1:45:00" : "50:00" }), ts("onb.hybrid.goalTime.help"), Number.isNaN(sec) ? ts("onb.time.bad") : "", "runGoalTime")}
    </div>`;
  }
  return "";
}

const STEPS = {
  welcome: {
    view: () => ({ title: ts("onb.welcome.title"), noBar: true,
      html: `<p class="onb-lead">${esc(ts("onb.welcome.body"))}</p>
        <input type="file" id="onb-import" accept="application/json,.json" hidden/>
        <div class="onb-err" id="onb-import-err" role="alert"></div>`,
      next: { label: ts("onb.welcome.start") },
      below: `<button class="linkbtn onb-link" id="onb-restore">${esc(ts("onb.welcome.restore"))}</button>
        <p class="onb-foot">${esc(ts("onb.welcome.foot"))}</p>` }),
    wire: root => {
      const file = root.querySelector("#onb-import");
      root.querySelector("#onb-restore").onclick = () => { file.value = ""; file.click(); };
      file.onchange = async () => {
        const f = file.files && file.files[0];
        if(!f) return;
        const err = root.querySelector("#onb-import-err");
        let text;
        try{ text = await f.text(); }catch{ err.textContent = ts("onb.restore.failed"); return; }
        const res = parseImport(text, { now: now() });
        if(!res.ok){ err.textContent = ts("onb.restore.failed"); return; }
        clearDraft(); F = null;
        confirmRestore(res.data, { savedAt: res.exportedAt, reason: "before-import" });
      };
    },
  },

  program: {
    view: d => ({ title: ts("onb.program.title"), sub: ts("onb.laterProgram"),
      html: PROGRAM_CARDS.map(k => {
        const r = dayRange(k === "crossfit" ? "crossfit" : k);
        const name = k === "crossfit" ? ts("onb.program.cfTitle") : PROGRAMS()[k].name;
        return optCard({ on: d.program === k, pick: `program:${k}`, name, how: ts(PROGRAM_BLURB[k]), who: PROGRAMS()[k].course ? ts("onb.program.introDays", { ...r, weeks: PROGRAMS()[k].course.weeks }) : ts("onb.program.days", r) })
          + (d.program === k ? programOptions(d) : "");
      }).join(""),
      next: { label: ts("common.next"), disabled: !d.program } }),
    validate: d => {
      if(d.program === "hyrox"){
        if(d.raceDate && d.raceDate < todayKey()) return ts("onb.hyrox.race.past");
        if(Number.isNaN(hyroxGoalSec(d.goalTime))) return ts("onb.hyrox.goal.bad");
      }
      if(d.program === "hybrid" && Number.isNaN(timeSec(d.runGoalTime))) return ts("onb.time.bad");
      return null;
    },
    onPick: (d, f) => { if(f === "program" && d.program === "crossfit" && !d.cfMode) d.cfMode = "full"; },
  },

  about: {
    view: d => {
      const sexes = optsSetup("onb.about.sex.opts");
      const hist = optsSetup("onb.about.history.opts");
      const bwRaw = String(d.bw ?? "").trim();
      const bwBad = bwRaw && !bodyweightOf(d);
      const hyrox = programKeyOf(d) === "hyrox";
      const team = ["doubles", "relay"].includes(d.division);
      const needCat = hyrox && (d.sex === "none" || team);
      const cats = optsSetup("onb.hyrox.category.opts");
      const catOpts = [["women", cats[0]], ["men", cats[1]], ...(team && d.division !== "pro" ? [["mixed", cats[2]]] : [])];
      return { title: ts("onb.about.title"), sub: ts("onb.later"),
        html: `${field(ts("onb.about.bw"), input("bw", d.bw ?? "", { placeholder: "80" }), ts("onb.about.bw.help"), bwBad ? ts("onb.about.bw.bad") : "", "bw")}
          ${field(ts("onb.about.sex"), seg("sex", d.sex || "", [["female", sexes[0]], ["male", sexes[1]], ["none", sexes[2]]], ts("onb.about.sex")), ts("onb.about.sex.help"))}
          ${needCat ? field(ts("onb.hyrox.category"), seg("category", d.category || "", catOpts, ts("onb.hyrox.category")), d.sex === "none" ? ts("onb.hyrox.category.help") : "") : ""}
          ${isCourse(d) ? "" : `<div class="onb-field"><span class="lbl">${esc(ts("onb.about.history"))}</span>
            <div class="onb-list">${HISTORY.map((h, i) => optCard({ on: d.history === h, pick: `history:${h}`, name: hist[i] })).join("")}</div></div>`}
          <p class="onb-foot">${esc(ts("onb.about.privacy"))}</p>`,
        next: { label: ts("common.next"), disabled: !bodyweightOf(d) || (!d.history && !isCourse(d)) || (needCat && !d.category) } };
    },
    validate: d => !bodyweightOf(d) ? ts("onb.about.bw.bad") : !d.history && !isCourse(d) ? ts("onb.about.history.need") : null,
    onLeave: d => { if(!d.level && !isCourse(d)) d.level = levelSuggestion(d, d.knownMaxes || {}).level; },
  },

  level: {
    view: d => {
      const sug = levelSuggestion(d, d.knownMaxes || {});
      if(!d.level) d.level = sug.level;
      const block = G.blockShape("intermediate", 8, { program: programKeyOf(d) }).validLengths || [4, 12];
      const counted = steps().filter(s => s !== "welcome");
      return { title: ts("onb.level.title"), sub: ts("onb.level.sub"),
        html: `<div class="suggest"><div class="small" style="font-weight:600">${esc(ts("onb.level.suggested", { level: levelName(sug.level) }))}</div>
            <div class="xsmall lh" style="margin-top:3px;color:var(--text2)">${esc(ts("onb.level.why", { reason: sug.reason }))}</div>
            ${F.mode === "fresh" ? `<div class="xsmall muted" style="margin-top:3px">${esc(ts("onb.level.why.foot", { n: counted.indexOf("maxes") + 1 }))}</div>` : `<div class="xsmall muted" style="margin-top:3px">${esc(ts("upg.levelHelp"))}</div>`}</div>
          ${LEVELS.map(l => optCard({ on: d.level === l, pick: `level:${l}`, name: levelName(l), chip: l === sug.level ? ts("onb.level.chip") : "",
            how: ts(`level.${l}.how`, { min: block[0], max: block[block.length - 1] }), who: ts(`level.${l}.who`) })).join("")}
          ${F.mode === "fresh" && d.level === "beginner" ? `<div class="swap-notice info" role="note">${esc(ts("onb.level.intro"))} <button type="button" class="linkbtn link-accent" id="onb-to-intro">${esc(ts("onb.level.intro.go"))}</button></div>` : ""}`,
        next: { label: ts("common.next"), disabled: !d.level } };
    },
    wire: (root, d, redraw) => {
      const b = root.querySelector("#onb-to-intro");
      if(b) b.onclick = () => { d.program = "intro"; F.step = "program"; redraw('[data-pick="program:intro"]'); window.scrollTo(0, 0); };
    },
    onPick: d => {
      // A level change re-checks the day count and block length (ux §2 step 8).
      const c = dayCounts(d);
      if(d.days && !c.options.some(o => o.n === d.days)){ d.days = null; d.weekdays = null; }
      if(d.level === "beginner") d.blockWeeks = null;
    },
  },

  days: {
    view: d => {
      const c = dayCounts(d);
      // The program or version may have changed since a count was picked.
      if(d.days && !c.options.some(o => o.n === d.days)){ d.days = null; d.weekdays = null; }
      if(!d.days){ const rec = c.options.find(o => o.recommended) || c.options[0]; if(rec){ d.days = rec.n; d.weekdays = defaultWeekdays(d, rec.n); } }
      const program = PROGRAMS()[programKeyOf(d)].name, level = isCourse(d) ? versionName(d) : levelName(d.level);
      const unav = c.unavailable.map(u => `${u.n} ${u.n === 1 ? "day" : "days"} (${u.reason.charAt(0).toLowerCase()}${u.reason.slice(1)})`);
      return { title: ts("onb.days.title"), sub: ts("onb.days.sub", { program, level }),
        html: (c.options.length === 1 ? `<p class="onb-help">${esc(ts("onb.days.only", { program, level, n: c.options[0].n }))}</p>` : "")
          + c.options.map(o => `<div class="opt dayopt ${d.days === o.n ? "on" : ""}" role="radio" aria-checked="${d.days === o.n}" tabindex="0" data-pick="days:${o.n}">
              <span class="radio" aria-hidden="true"></span><span class="n">${o.n}</span>
              <div style="min-width:0"><div class="how" style="margin:0">${esc(o.description)}${o.recommended ? ` <span class="chip good">${esc(ts("onb.days.chip"))}</span>` : ""}</div></div></div>`).join("")
          + (unav.length ? `<p class="onb-help">${esc(ts("onb.days.unavailable", { list: unav.length > 1 ? `${unav.slice(0, -1).join(", ")} and ${unav[unav.length - 1]}` : unav[0] }))}</p>` : ""),
        next: { label: ts("common.next"), disabled: !d.days }, below: `<p class="onb-foot">${esc(ts("onb.days.next"))}</p>` };
    },
    onPick: (d, f) => { if(f === "days") d.weekdays = defaultWeekdays(d, d.days); },
  },

  which: {
    view: d => {
      const n = d.days, picked = d.weekdays || [];
      const k = picked.length;
      const prev = layoutPreview(d);
      let note = "";
      if(prev && prev.blocked.length){
        const alt = G.suggestWeekdays(programKeyOf(d), levelOf(d), n, picked, { templateSet: versionOf(d) })[0];
        const sug = alt ? alt.filter(x => !picked.includes(x)).map(x => DAY3[x]).join(" or ") + " instead of " + picked.filter(x => !alt.includes(x)).map(x => DAY3[x]).join(" and ") : "another day";
        note = `<div class="swap-notice warn" role="note">${esc(ts("onb.which.clash", { short: prev.blocked[0].short || prev.blocked[0].long || "two hard sessions land back to back", suggestion: sug }))}</div>`;
      } else if(prev && prev.warned.length) note = `<div class="swap-notice info" role="note">${esc(ts("onb.which.warn", { short: prev.warned[0].short || prev.warned[0].long }))}</div>`;
      const label = k === n ? ts("common.next") : k < n ? ts(n - k === 1 ? "onb.which.more1" : "onb.which.more", { n: n - k }) : ts(k - n === 1 ? "onb.which.fewer1" : "onb.which.fewer", { n: k - n });
      return { title: ts("onb.which.title"), sub: ts("onb.which.count", { n, k }),
        html: `<div class="onb-days" role="group" aria-label="${esc(ts("onb.which.title"))}">${LETTER.map((l, i) => `<button type="button" class="onb-day ${picked.includes(i) ? "on" : ""}" aria-pressed="${picked.includes(i)}" aria-label="${DAY3[i]}" data-day-toggle="${i}">${l}</button>`).join("")}</div>
          <div data-live="which-preview">${prev ? `<div class="card sub onb-preview small lh">${esc(prev.text)}</div>` : ""}${note}</div>`,
        next: { label, disabled: k !== n } };
    },
    wire: (root, d, redraw) => {
      root.querySelectorAll("[data-day-toggle]").forEach(b => {
        b.onclick = () => {
          const i = Number(b.dataset.dayToggle);
          const set = new Set(d.weekdays || []);
          if(set.has(i)) set.delete(i); else set.add(i);
          d.weekdays = [...set].sort((a, c) => a - c);
          redraw(`[data-day-toggle="${i}"]`);
        };
      });
    },
  },

  block: {
    view: d => {
      const key = programKeyOf(d);
      const rec = G.recommendedBlockWeeks(key, d.level);
      const def = rec ? rec.suggested : G.defaultProgramSettings(key, d.level).blockWeeks;
      if(!d.blockWeeks) d.blockWeeks = def;
      const race = key === "hyrox" && d.raceDate ? raceWeeks(d.raceDate) : null;
      if(race != null){
        const days = Math.round((Date.parse(`${d.raceDate}T12:00:00`) - Date.parse(`${todayKey()}T12:00:00`)) / 864e5);
        const text = days < 14 ? ts("onb.block.raceSoon", { n: days }) : race > 12 ? ts("onb.block.raceFar", { n: race }) : ts("onb.block.race", { n: race });
        return { title: ts("onb.block.title"), html: `<p class="onb-lead">${esc(text)}</p>`, next: { label: ts("common.next") } };
      }
      const shape = G.blockShape(d.level, d.blockWeeks, { program: key });
      const lengths = shape.validLengths || [4, 5, 6, 7, 8];
      return { title: ts("onb.block.title"), sub: ts("onb.block.explain"),
        html: `<div class="onb-pills" role="radiogroup" aria-label="${esc(ts("onb.block.title"))}">${lengths.map(n => `<button type="button" role="radio" aria-checked="${d.blockWeeks === n}" class="onb-pill ${d.blockWeeks === n ? "on" : ""}" data-pick="blockWeeks:${n}">${n}${n === def ? `<span class="onb-pill-chip">${esc(ts("onb.days.chip"))}</span>` : ""}</button>`).join("")}</div>
          <div class="onb-shape" aria-hidden="true">${shape.weeks.map(w => `<span class="wk ${w.kind}">${w.kind === "deload" ? "D" : w.kind === "test" ? "T" : w.kind === "taper" ? "Tp" : ""}</span>`).join("")}</div>
          <p class="onb-help">${esc(shape.description)}</p>${rec ? `<p class="onb-help">${esc(ts("onb.block.recommended", { level: d.level, min: rec.min, max: rec.max }))}${
            d.blockWeeks < rec.min || d.blockWeeks > rec.max ? ` ${esc(ts("onb.block.outside"))}` : ""}</p>` : ""}`,
        next: { label: ts("common.next") } };
    },
  },

  gym: {
    view: d => {
      if(!d.preset) d.preset = "full";
      const names = optsSetup("onb.gym.presets");
      const list = d.gear || GYM_PRESET_ITEMS[d.preset];
      const key = programKeyOf(d);
      const eq = new Set(expandEquipment(gymList(d)) || GYM_PRESET_ITEMS.full);
      const course = isCourse(d) && !eq.has("barbell");
      const hyroxNote = key === "hyrox" && (!eq.has("sled") || !eq.has("ski-erg"));
      let swapsNote = "";
      try{
        const { profile, state } = buildPlan(d, { withGymSwaps: false });
        const gs = profile.equipment ? equipmentSwaps(state, profile, expandEquipment(profile.equipment), { level: levelOf(d) }) : [];
        const named = gs.filter(s => s.to).map(s => `${G.exerciseName(LIB(), s.from)} → ${G.exerciseName(LIB(), s.to)}`);
        if(named.length) swapsNote = `<div class="swap-notice info" role="note">${esc(ts(named.length === 1 ? "onb.gym.swaps.one" : "onb.gym.swaps", { n: named.length, list: named.join(", ") }))}</div>`;
      }catch{ swapsNote = ""; }
      return { title: ts("onb.gym.title"), sub: ts("onb.gym.foot"),
        html: GYM_PRESET_ORDER.map((p, i) => optCard({ on: d.preset === p, pick: `preset:${p}`, name: names[i], who: ts(`onb.gym.preset.${p}.who`) })).join("")
          + `<button type="button" class="linkbtn link-accent" id="onb-adjust" aria-expanded="${!!d.adjustOpen}">${esc(ts("onb.gym.adjust"))}${d.gearAdjusted ? ` · ${esc(ts("onb.gym.adjusted", { n: checkedCount(list) }))}` : ""}</button>`
          + (d.adjustOpen ? `<div class="onb-gear">${GEAR_GROUPS.map(g => `<div class="gear-grp"><div class="lbl">${esc(g.title)}</div>${g.items.map(it =>
              `<label class="check-row"><input type="checkbox" data-gear="${esc(it.id)}" ${list.includes(it.id) ? "checked" : ""}/><span>${esc(it.label)}</span></label>`).join("")}</div>`).join("")}</div>` : "")
          + (hyroxNote ? `<p class="onb-help">${esc(ts("onb.gym.hyrox"))}</p>` : "")
          + (course ? `<div class="swap-notice warn" role="note">${esc(ts("onb.gym.course"))}</div>` : "") + swapsNote,
        next: { label: ts("common.next") } };
    },
    onPick: (d, f) => { if(f === "preset"){ d.gear = [...GYM_PRESET_ITEMS[d.preset]]; d.gearAdjusted = false; } },
    wire: (root, d, redraw) => {
      root.querySelector("#onb-adjust").onclick = () => { d.adjustOpen = !d.adjustOpen; redraw("#onb-adjust"); };
      root.querySelectorAll("[data-gear]").forEach(cb => {
        cb.onchange = () => {
          d.gear = toggleItem(d.gear || [...GYM_PRESET_ITEMS[d.preset]], cb.dataset.gear, cb.checked);
          d.gearAdjusted = true;
          redraw(`[data-gear="${cb.dataset.gear}"]`);
        };
      });
    },
  },

  maxes: {
    view: d => {
      const lifts = planMaxLifts(d);
      const beginner = d.level === "beginner";
      const key = programKeyOf(d);
      const runs = key === "hybrid" || key === "hyrox";
      d.maxes = d.maxes || {};
      const typed = typedMaxes(d);
      const anyTyped = Object.keys(typed).length > 0 || (runs && timeSec(d.runTime) > 0);
      const rows = lifts.map(id => maxRow(id, d.maxes[id] || {})).join("");
      const runRow = runs ? (() => {
        const sec = timeSec(d.runTime);
        const [k5, k10] = optsSetup("onb.max.run.dist");
        return `<div class="onb-max ${d.runUnknown ? "unknown" : ""}"><div class="onb-max-h"><span class="nm">${esc(ts("onb.max.run"))}</span>
            <button type="button" class="fchip ${d.runUnknown ? "on" : ""}" data-run-unknown aria-pressed="${!!d.runUnknown}">${esc(ts("onb.max.dontKnow"))}</button></div>
          ${d.runUnknown ? `<p class="onb-help">${esc(ts("onb.max.run.dontKnow"))}</p>` : `<div class="onb-max-in">${input("runTime", d.runTime || "", { mode: "numeric", time: true, placeholder: "24:30" })}
            ${seg("runDist", d.runDist || 5000, [[5000, k5], [10000, k10]], ts("onb.max.run"))}</div><span class="onb-err" data-live="err-runTime">${Number.isNaN(sec) ? esc(ts("onb.time.bad")) : ""}</span>`}</div>`;
      })() : "";
      const sug = levelSuggestion(d, maxesForLevel(typed));
      const nudge = Object.keys(maxesForLevel(typed)).some(k => typed[k]) && sug.level !== d.level && d.nudgeKept !== `${sug.level}|${d.level}`
        ? `<div class="swap-notice warn onb-nudge" data-live="nudge"><div>${esc(ts("onb.max.nudge", { level: levelName(sug.level), difference: ts(`level.${sug.level}.how`, { min: 4, max: 12 }).replace(/\.$/, "") }))}</div>
            <div class="flex-gap" style="margin-top:8px"><button type="button" class="btn btn-ghost auto" data-nudge="switch:${sug.level}">${esc(ts("onb.max.nudge.switch", { level: levelName(sug.level) }))}</button>
            <button type="button" class="btn btn-ghost auto" data-nudge="keep:${sug.level}">${esc(ts("onb.max.nudge.keep", { current: levelName(d.level) }))}</button></div></div>`
        : `<div data-live="nudge"></div>`;
      return { title: ts(beginner ? "onb.max.beginner.title" : "onb.max.title"), sub: ts(beginner ? "onb.max.beginner.body" : "onb.max.explain"),
        html: (lifts.length ? `<button type="button" class="btn btn-ghost" id="onb-skip-all" style="margin-bottom:12px">${esc(ts("onb.max.skipAll"))}</button>` : `<p class="onb-help">${esc(ts("onb.max.none"))}</p>`)
          + rows + runRow + `<p class="onb-help">${esc(ts("onb.max.rir"))}</p>` + nudge,
        next: { label: beginner && !anyTyped ? ts("onb.max.skip") : ts("common.next") } };
    },
    validate: d => {
      for(const [id, m] of Object.entries(d.maxes || {})){
        if(!m || m.unknown) continue;
        if(m.mode === "set" && Number(m.setReps) > 10) return ts("onb.max.tooManyReps");
        const raw = m.mode === "set" ? m.setKg : m.kg;
        if(String(raw ?? "").trim() && !(parseDecimal(raw).value > 0)) return `${G.exerciseName(LIB(), id)}: ${ts("onb.max.bad")}`;
      }
      if(Number.isNaN(timeSec(d.runTime)) && !d.runUnknown) return ts("onb.time.bad");
      return null;
    },
    wire: (root, d, redraw) => {
      const skip = root.querySelector("#onb-skip-all");
      if(skip) skip.onclick = () => {
        for(const id of planMaxLifts(d)) d.maxes[id] = { ...(d.maxes[id] || {}), unknown: true };
        if(programKeyOf(d) === "hybrid" || programKeyOf(d) === "hyrox") d.runUnknown = true;
        go(+1);
      };
      root.querySelectorAll("[data-max-unknown]").forEach(b => { b.onclick = () => { const id = b.dataset.maxUnknown; const m = d.maxes[id] || {}; d.maxes[id] = { ...m, unknown: !m.unknown }; redraw(`[data-max-unknown="${id}"]`); }; });
      root.querySelectorAll("[data-max-mode]").forEach(b => { b.onclick = () => { const id = b.dataset.maxMode; const m = d.maxes[id] || {}; d.maxes[id] = { ...m, mode: m.mode === "set" ? "max" : "set" }; redraw(`[data-max-mode="${id}"]`); }; });
      const ru = root.querySelector("[data-run-unknown]");
      if(ru) ru.onclick = () => { d.runUnknown = !d.runUnknown; redraw("[data-run-unknown]"); };
      root.querySelectorAll("[data-max-in]").forEach(inp => {
        inp.oninput = () => {
          const [id, f] = inp.dataset.maxIn.split("|");
          d.maxes[id] = { ...(d.maxes[id] || {}), [f]: inp.value };
          saveDraft();
          const est = root.querySelector(`[data-est="${id}"]`);
          if(est) est.textContent = estText(d.maxes[id]);
          refreshLight();
        };
      });
      root.querySelectorAll("[data-nudge]").forEach(b => {
        b.onclick = () => {
          const [act, lv] = b.dataset.nudge.split(":");
          if(act === "keep"){ d.nudgeKept = `${lv}|${d.level}`; redraw(); return; }
          d.level = lv;
          STEPS.level.onPick(d);
          if(!d.days){ F.step = "days"; F.err = ts("onb.max.nudge.recheck", { level: levelName(lv), ...dayLimits(d) }); redraw(); return; }
          redraw();
        };
      });
    },
  },

  plan: {
    view: d => {
      const { key, settings, profile, state } = buildPlan(d, { tms: typedMaxes(d) });
      const prog = PROGRAMS()[key];
      const today = todayKey(), week = G.weekIdAt(today);
      const names = optsSetup("onb.gym.presets");
      const lines = [
        `${prog.name}${key === "hyrox" ? ` · ${divisionLabel(settings.hyrox.division)}` : ""}`,
        prog.course ? versionName(d) : levelName(settings.tier === settings.strengthTier || !settings.strengthTier ? settings.tier : settings.strengthTier),
        ts("onb.plan.days", { n: settings.daysPerWeek, days: fmtDays(settings.preferredWeekdays) }),
        prog.course ? ts("onb.plan.course", { n: prog.course.weeks }) : null,
        settings.tier !== "beginner" && !(key === "hyrox" && d.raceDate) ? ts("onb.plan.blocks", { n: settings.blockWeeks }) : null,
        key === "hyrox" && d.raceDate ? ts("onb.plan.race", { date: fmtDate(d.raceDate) }) : null,
        key === "hybrid" ? ts(profile.runGoal.assumed ? "onb.plan.runGoal.assumed" : "onb.plan.runGoal", { goal: goalText(profile.runGoal) }) : null,
        names[GYM_PRESET_ORDER.indexOf(d.preset || "full")] + (d.gearAdjusted ? ` (${ts("onb.gym.adjusted", { n: checkedCount(d.gear || []) })})` : ""),
      ].filter(Boolean);
      const startDay = DAY3[G.weekdayOf(today)];
      const days = [0, 1, 2, 3, 4, 5, 6].map(i => {
        const date = G.addDays(week, i);
        let txt;
        try{
          const day = G.sessionsForDate(state, profile, null, [], date);
          txt = day.rest ? ts("onb.plan.rest") : day.sessions.map(x => x.label).join(" + ");
          if(!day.rest && date < today) txt = ts("onb.plan.notDue", { weekday: startDay });
        }catch{ txt = ts("onb.plan.rest"); }
        return `<div class="onb-weekrow ${date === today ? "today" : ""}"><span class="d">${DAY3[i]}${date === today ? ` · ${esc(ts("onb.plan.today"))}` : ""}</span><span>${esc(txt)}</span></div>`;
      }).join("");
      return { title: ts("onb.plan.title"),
        html: `<div class="card onb-summary">${lines.map(l => `<div class="small">${esc(l)}</div>`).join("")}</div>
          <div class="lbl" style="margin:14px 0 6px">${esc(ts("onb.plan.week"))}</div><div class="card onb-week">${days}</div>
          ${state.events.some(e => e.type === "setWeek" && e.source === "start") ? `<p class="onb-help">${esc(ts("onb.plan.course.midWeek"))}</p>` : ""}`,
        next: { label: ts("onb.plan.start") },
        below: `<button type="button" class="linkbtn onb-link" id="onb-change">${esc(ts("onb.plan.change"))}</button>` };
    },
    wire: root => { root.querySelector("#onb-change").onclick = () => { F.step = "program"; saveDraft(); render(); }; },
    onNext: () => { finishFresh(); return false; },
  },
};

function dayLimits(d){
  const c = dayCounts(d);
  const ns = c.options.map(o => o.n);
  return { min: Math.min(...ns), max: Math.max(...ns) };
}
function raceWeeks(date){
  const ms = Date.parse(`${G.weekIdAt(date)}T12:00:00`) - Date.parse(`${G.weekIdAt(todayKey())}T12:00:00`);
  return Math.max(0, Math.round(ms / (7 * 864e5)));
}
const DIVISION_WORDS = { womenOpen: "Women's Open", menOpen: "Men's Open", womenPro: "Women's Pro", menPro: "Men's Pro", doublesWomen: "Women's Doubles",
  doublesMen: "Men's Doubles", doublesMixed: "Mixed Doubles", doublesWomenPro: "Women's Pro Doubles", doublesMenPro: "Men's Pro Doubles",
  relayWomen: "Women's Relay", relayMen: "Men's Relay", relayMixed: "Mixed Relay" };
export const divisionLabel = id => DIVISION_WORDS[id] || id;
const goalText = g => g ? `${g.distanceM === 21097.5 ? "Half marathon" : `${g.distanceM / 1000}k`}` : "";

function estText(m){
  if(!m || m.mode !== "set") return "";
  const kg = parseDecimal(m.setKg), reps = Number(m.setReps);
  if(reps > 10) return ts("onb.max.tooManyReps");
  if(!(kg.value > 0) || !(reps >= 1)) return "";
  return ts("onb.max.estimate", { kg: Math.round(G.e1rm(kg.value, reps) * 2) / 2 });
}

function maxRow(id, m){
  const name = G.exerciseName(LIB(), id);
  const unknown = !!m.unknown;
  return `<div class="onb-max ${unknown ? "unknown" : ""}">
    <div class="onb-max-h"><span class="nm">${esc(name)}</span>
      <button type="button" class="fchip ${unknown ? "on" : ""}" data-max-unknown="${esc(id)}" aria-pressed="${unknown}">${esc(ts("onb.max.dontKnow"))}</button></div>
    ${unknown ? `<p class="onb-help">${esc(ts("onb.max.dontKnow.help", { lift: name }))}</p>` : m.mode === "set"
      ? `<div class="onb-max-in"><input class="inp" inputmode="decimal" data-max-in="${esc(id)}|setKg" value="${esc(m.setKg ?? "")}" placeholder="${esc(ts("onb.max.set.kg"))}" aria-label="${esc(name)} kg"/>
          <span class="x">×</span><input class="inp" inputmode="numeric" data-max-in="${esc(id)}|setReps" value="${esc(m.setReps ?? "")}" placeholder="${esc(ts("onb.max.set.reps"))}" aria-label="${esc(name)} reps"/></div>
        <div class="xsmall accent" data-est="${esc(id)}">${esc(estText(m))}</div>`
      : `<div class="onb-max-in"><input class="inp" inputmode="decimal" data-max-in="${esc(id)}|kg" value="${esc(m.kg ?? "")}" placeholder="kg" aria-label="${esc(name)} max in kg"/></div>`}
    ${unknown ? "" : `<button type="button" class="linkbtn" data-max-mode="${esc(id)}">${esc(ts(m.mode === "set" ? "onb.max.useMax" : "onb.max.useSet"))}</button>`}
  </div>`;
}

// ---------- Step order ----------

export function steps(){
  if(F.mode === "check") return upgradeSteps(F.d);
  const d = F.d;
  if(isCourse(d)) return ["welcome", "program", "about", "days", "which", "gym", "plan"];
  return ["welcome", "program", "about", "level", "days", "which", ...(d.level && d.level !== "beginner" ? ["block"] : []), "gym", "maxes", "plan"];
}
const stepDef = id => STEPS[id] || UPGRADE_STEPS[id];

// ---------- Drawing ----------

let ROOT = null;
function view(){ return stepDef(F.step).view(F.d, F); }

function draw(root, focusSel){
  ROOT = root;
  const list = steps();
  if(!list.includes(F.step)) F.step = list[0];
  const S = stepDef(F.step);
  const v = view();
  const counted = list.filter(s => s !== "welcome" && s !== "done");
  const n = counted.indexOf(F.step) + 1;
  const err = F.err; F.err = null;
  root.innerHTML = `<div class="onb" role="main">
    ${v.noBar ? `<div class="onb-hero" aria-hidden="true"></div>` : `<div class="obar"><button type="button" class="iconbtn onb-back" aria-label="${esc(ts("common.back"))}">
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg></button>
      <span class="step">${n > 0 ? esc(ts("onb.step", { n, total: counted.length })) : ""}</span><span style="width:44px"></span></div>
      <div class="progress" aria-hidden="true"><i style="width:${n > 0 ? Math.round(n / counted.length * 100) : 100}%"></i></div>`}
    <h1 class="h-xl">${esc(v.title)}</h1>
    ${v.sub ? `<p class="onb-sub">${esc(v.sub)}</p>` : ""}
    <div class="onb-body">${v.html}</div>
    <div class="onb-footer">
      <div class="onb-err onb-step-err" role="alert">${esc(err || "")}</div>
      ${v.above || ""}
      ${v.noNext ? "" : `<button type="button" class="btn btn-primary onb-next" ${v.next && v.next.disabled ? "disabled" : ""}>${esc((v.next && v.next.label) || ts("common.next"))}</button>`}
      ${v.below || ""}
    </div>
  </div>`;
  wire(root, S);
  if(focusSel){ const el = root.querySelector(focusSel); if(el) el.focus({ preventScroll: true }); }
}

// Re-read the view and patch the Next button and live regions in place, so
// typing never loses focus.
function refreshLight({ errors = true } = {}){
  if(!ROOT || !F) return;
  const v = view();
  const btn = ROOT.querySelector(".onb-next");
  if(btn){ btn.disabled = !!(v.next && v.next.disabled); btn.textContent = (v.next && v.next.label) || ts("common.next"); }
  const tmp = document.createElement("div");
  tmp.innerHTML = v.html;
  tmp.querySelectorAll("[data-live]").forEach(n => {
    if(!errors && n.dataset.live.startsWith("err-")) return;
    const cur = ROOT.querySelector(`[data-live="${n.dataset.live}"]`);
    if(cur) cur.outerHTML = n.outerHTML;
  });
  const live = ROOT.querySelectorAll("[data-nudge]");
  if(live.length) wire(ROOT, stepDef(F.step), true);
}

function go(delta){
  const list = steps();
  const i = list.indexOf(F.step);
  const S = stepDef(F.step);
  if(delta > 0){
    const e = S.validate && S.validate(F.d, F);
    if(e){ F.err = e; draw(ROOT); return; }
    if(S.onLeave) S.onLeave(F.d, F);
    if(S.onNext && S.onNext(F.d, F) === false) return;
  }
  const next = steps()[steps().indexOf(F.step) + delta];
  if(!next){
    if(delta < 0){ backOut(); return; }
    return;
  }
  F.step = next;
  saveDraft();
  draw(ROOT);
  window.scrollTo(0, 0);
}

// Back from the first step: the welcome screen, or the upgrade screen.
function backOut(){
  if(F.mode === "check"){ F = null; render(); return; }
  F.step = "welcome"; draw(ROOT);
}

function wire(root, S, partial = false){
  const d = F.d;
  const redraw = sel => { saveDraft(); draw(root, sel); };
  if(!partial){
    const back = root.querySelector(".onb-back");
    if(back) back.onclick = () => go(-1);
    const next = root.querySelector(".onb-next");
    if(next) next.onclick = () => go(+1);
    root.querySelectorAll("[data-pick]").forEach(el => {
      const pick = () => {
        const [f, ...rest] = el.dataset.pick.split(":");
        const raw = rest.join(":");
        d[f] = /^-?\d+(\.\d+)?$/.test(raw) ? Number(raw) : raw;
        if(S.onPick) S.onPick(d, f, F);
        redraw(`[data-pick="${el.dataset.pick}"]`);
      };
      el.onclick = pick;
      el.onkeydown = e => { if(e.key === "Enter" || e.key === " "){ e.preventDefault(); pick(); } };
    });
    root.querySelectorAll("input[data-field]").forEach(inp => {
      inp.oninput = () => { if(inp.classList.contains("timefield")) maskTimeInput(inp); d[inp.dataset.field] = inp.value; saveDraft(); refreshLight({ errors: false }); };
      // No redraw here: a tap on Next right after typing must still land.
      inp.onchange = () => { d[inp.dataset.field] = inp.value; saveDraft(); refreshLight(); };
    });
  }
  if(S.wire) S.wire(root, d, redraw, F);
}

// ---------- Finishing ----------

function finishFresh(){
  const d = F.d;
  const tms = typedMaxes(d);
  const { key, settings, profile, state } = buildPlan(d, { tms });
  const at = now().toISOString();
  const nextProfile = { ...profile, bodyweightAt: at, trainingHistory: d.history || null, gymPreset: d.preset || "full",
    programs: { ...(STATE.logs.length ? (STATE.profile.programs || {}) : {}), [key]: settings }, activeProgram: key };
  const states = STATE.logs.length ? { ...STATE.programStates, [key]: state } : { [key]: state };
  persistProgramStates(states);
  persistProfile(nextProfile);
  const runSec = timeSec(d.runTime);
  if(!d.runUnknown && runSec > 0){
    const km = (Number(d.runDist) || 5000) / 1000;
    const card = { slotId: `${key}:setup:timeTrial`, exercise: "run", name: `Recent ${km}k`, kind: "run", programKey: key, isTest: true,
      testProtocol: "timeTrial", planDate: todayKey(), weekId: G.weekIdAt(todayKey()), role: "test" };
    const p = LB.logRun({ logs: STATE.logs, journal: STATE.journal }, card, km, runSec, ts("onb.max.run"), { now: now(), day: todayDay(), date: todayKey() });
    if(p) persistLogs(p.logs);
  }
  persistMeta({ ...STATE.meta, setupPending: false, setupAt: at });
  clearDraft();
  F = null;
  invalidate();
  STATE.tab = "today";
  STATE.selectedDay = todayDay(); STATE.weekOffset = 0;
  render();
  window.scrollTo(0, 0);
}

// ---------- Entry points ----------

// Open the short flow from the upgrade screen or Today's "Finish setting up" card.
export function startCheck(){
  const saved = loadDraft("check");
  F = saved ? { mode: "check", step: saved.step, d: saved.d } : { mode: "check", step: null, d: checkDraft() };
  if(!F.step) F.step = steps()[0];
  render();
  window.scrollTo(0, 0);
}

function startFresh(){
  const saved = loadDraft("fresh");
  F = saved ? { mode: "fresh", step: saved.step, d: saved.d } : { mode: "fresh", step: "welcome", d: {} };
}

// main.js: draw setup instead of the tabs while it's pending. true = drawn.
export function setupScreen(root){
  const meta = STATE.meta || {};
  if(!meta.setupPending){ F = null; return false; }
  if(F){ draw(root); return true; }
  if(meta.origin === "new"){ startFresh(); draw(root); return true; }
  if(meta.origin === "upgrade" && !meta.setupDeferred && !introShown){
    renderUpgradeIntro(root, { onCheck: startCheck, onLater: () => { introShown = true; persistMeta({ ...STATE.meta, setupDeferred: true }); render(); } });
    return true;
  }
  return false;
}

// Called by the upgrade flow when it finishes or the user backs out.
export function endFlow(){ F = null; clearDraft(); introShown = true; }
export function flowState(){ return F; }
export { go as flowGo, saveDraft as flowSave, draw as flowDraw };

