// Settings tab (docs/spec/ux.md §7): your plan, profile, goals, gym, data,
// units and about. Facts about you live here; anything that changes how the
// week is built stays in Program.
//
// The top of this screen is reserved for a future Account group (sign-in and
// sync). The spec says it isn't shown until it exists, so nothing renders here.

import * as G from "../gen/index.js";
import { STATE, now, render, renderMain, activeProgram, activeKey, activeState, settingsFor, persistProfile, persistProgramStates,
         runGoal, changePlan, todayKey } from "../state.js";
import { BODYWEIGHT_MIN, BODYWEIGHT_MAX } from "../store.js";
import { parseDecimal } from "../engine/inputs.js";
import { fmtTime, parseTime, formatTimeDigits, assumedRunGoal, RUN_PACE_LIMITS } from "../engine/paces.js";
import { ICONS, esc, relTime, fmtDate, pageHead } from "./html.js";
import { t, opts } from "./strings.js";
import { snackbar, openSheet } from "./sheet.js";
import { ts, optsSetup } from "./strings-setup.js";
import { isFullGym } from "./onboarding-gym.js";
import { syncGymSwaps } from "../gym.js";
import { divisionLabel, hyroxGoalSec } from "./onboarding.js";
import { GEAR_GROUPS, GYM_PRESET_ITEMS, GYM_PRESET_ORDER, profileEquipment, itemChecked, checkedCount, toggleItem } from "./gear.js";
import { renderDataGroup, attachDataGroup } from "./data-card.js";

export const APP_VERSION = "2.2";
const STALE_BODYWEIGHT_DAYS = 56;   // 8 weeks

const SEX_VALUES = ["female", "male", null];
const HISTORY_VALUES = ["lt1", "1to3", "3plus", "compete"];
export const GOAL_DISTANCES = [5000, 10000, 21097.5];
export const goalDistanceLabel = m => opts("set.runGoal.dist")[GOAL_DISTANCES.indexOf(m)] || "10k";
export function goalText(g = runGoal()){ return `${goalDistanceLabel(g.distanceM)} in ${fmtTime(g.timeSec)}`; }

const presetName = key => {
  const full = opts("onb.gym.presets")[GYM_PRESET_ORDER.indexOf(key)] || opts("onb.gym.presets")[0];
  return full.replace(/\s*\(.*\)$/, "");
};

// Local editor state: the run goal being typed and any field error.
let goalDraft = null;      // { distanceM, text }
let fieldError = null;     // { key, text }
let gymAdjust = false;
let gymDraft = null;       // { preset, equipment } while the gym row is open

const profile = () => STATE.profile || {};
function updateProfile(patch){ persistProfile({ ...profile(), ...patch }); }

function chevron(open){ return `<span class="chev-s ${open ? "open" : ""}" aria-hidden="true">${ICONS.chevron}</span>`; }

// A tappable settings row that opens an inline editor below it.
function row(key, label, value, editorHtml, extraClass = ""){
  const open = STATE.settingsOpen === key;
  return `<div class="li-wrap ${open ? "open" : ""}" id="set-${key}">
    <button class="li li-btn" data-setrow="${key}" aria-expanded="${open}">
      <span class="k">${esc(label)}</span>
      <span class="v tab-num ${extraClass}">${value}${chevron(open)}</span>
    </button>
    ${open ? `<div class="li-edit">${editorHtml}</div>` : ""}
  </div>`;
}

function seg(name, values, labels, current){
  return `<div class="seg" role="radiogroup" style="grid-template-columns:repeat(${values.length > 3 ? 2 : values.length},1fr)">
    ${values.map((v, i) => `<button role="radio" aria-checked="${v === current}" class="${v === current ? "on" : ""}" data-seg="${name}" data-val="${v === null ? "" : esc(v)}">${esc(labels[i])}</button>`).join("")}
  </div>`;
}

function errorLine(key){
  return fieldError && fieldError.key === key ? `<div class="small warnc" role="alert" style="margin-top:8px">${esc(fieldError.text)}</div>` : "";
}

// ---------- Groups ----------
function planGroup(){
  const prog = activeProgram();
  const s = settingsFor();
  return `<div class="grp-t">Your plan</div>
  <div class="list"><button type="button" class="li li-btn" id="plan-change">
    <span><span class="k">${esc(prog.name)}</span><span class="sub2">${esc(prog.course ? `${(G.courseVersion(prog, s) || {}).name} · ${s.daysPerWeek} days` : G.isLinear(s) ? `${s.daysPerWeek} days` : `${s.daysPerWeek} days · ${s.blockWeeks}-week blocks`)}</span></span>
    <span class="v">${esc(t("common.change"))}${chevron(false)}</span>
  </button></div>`;
}

function profileGroup(){
  const p = profile();
  const at = now();
  let bwValue = "-", bwClass = "";
  if(p.bodyweightKg != null){
    const days = p.bodyweightAt ? (at - new Date(p.bodyweightAt)) / 86400000 : 0;
    if(days > STALE_BODYWEIGHT_DAYS){ bwValue = esc(t("set.bw.stale", { kg: p.bodyweightKg })); bwClass = "warnc"; }
    else bwValue = esc(t("set.bw.row", { kg: p.bodyweightKg, relative: p.bodyweightAt ? relTime(p.bodyweightAt, at) : "-" }));
  }
  const bwEditor = `<div class="field-row">
      <input id="bw-input" class="inp tab-num" inputmode="decimal" autocomplete="off" aria-label="Bodyweight in kg"
        value="${esc(p.bodyweightKg ?? "")}" placeholder="kg"/>
      <span class="muted2">kg</span>
      <button class="btn btn-primary auto" id="bw-done">${esc(t("common.done"))}</button>
    </div>${errorLine("bodyweight")}`;
  const sexLabels = opts("onb.about.sex.opts");
  const sexValue = "sex" in p ? sexLabels[SEX_VALUES.indexOf(p.sex ?? null)] : "-";
  const histLabels = opts("onb.about.history.opts");
  const histValue = p.trainingHistory ? histLabels[HISTORY_VALUES.indexOf(p.trainingHistory)] : "-";
  return `<div class="grp-t">${esc(t("set.profile"))}</div>
  <div class="list">
    ${row("bodyweight", "Bodyweight", bwValue, bwEditor, bwClass)}
    ${row("sex", "Sex", esc(sexValue), seg("sex", SEX_VALUES, sexLabels, "sex" in p ? (p.sex ?? null) : undefined))}
    ${row("history", "Training history", esc(histValue), seg("history", HISTORY_VALUES, histLabels, p.trainingHistory))}
  </div>`;
}

function goalsGroup(){
  const g = runGoal();
  // Intro to Lifting never uses a run pace, so don't ask for one.
  if(activeProgram()?.course && g.isDefault) return "";
  const draft = goalDraft || { distanceM: g.distanceM, text: g.isDefault ? "" : fmtTime(g.timeSec) };
  const sec = parseTime(draft.text);
  const distLabels = opts("set.runGoal.dist").slice(0, GOAL_DISTANCES.length);
  const editor = `${seg("goaldist", GOAL_DISTANCES, distLabels, draft.distanceM)}
    <div class="field-row" style="margin-top:10px">
      <input id="goal-time" class="inp tab-num" type="text" inputmode="numeric" autocomplete="off" aria-label="Target time"
        value="${esc(draft.text)}" placeholder="45:00"/>
      <span class="muted2 tab-num" id="goal-pace">${esc(sec ? t("set.runGoal.pace", { pace: fmtTime(sec / (draft.distanceM / 1000)) }) : "")}</span>
      <button class="btn btn-primary auto" id="goal-done">${esc(t("common.done"))}</button>
    </div>
    ${errorLine("runGoal")}
    <div class="xs muted2 lh" style="margin-top:8px">${esc(t("set.runGoal.help"))}</div>`;
  return `<div class="grp-t">${esc(t("set.goals"))}</div>
  <div class="list">${row("runGoal", t("set.runGoal"), esc(g.isDefault ? t("set.runGoal.assumed", { goal: goalText(g) }) : goalText(g)), editor)}${activeKey() === "hyrox" ? raceRows() : ""}</div>`;
}

// ---------- Hyrox race (ux §7.3): date, division, goal time ----------
const DIV_TYPES = ["open", "pro", "doubles", "relay"];
const divType = id => /^doubles/.test(id) ? "doubles" : /^relay/.test(id) ? "relay" : /Pro$/.test(id) ? "pro" : "open";
const divCat = id => /Mixed/.test(id) ? "mixed" : /^(women|doublesWomen|relayWomen)/.test(id) ? "women" : "men";
function divisionOf(type, cat){
  const C = cat[0].toUpperCase() + cat.slice(1);
  if(type === "pro") return cat === "women" ? "womenPro" : "menPro";
  if(type === "doubles") return `doubles${C}`;
  if(type === "relay") return `relay${C}`;
  return cat === "women" ? "womenOpen" : "menOpen";
}

// Date keys ("2027-02-20") read at local noon so no time zone shifts the day.
const fmtDay = k => fmtDate(`${k}T12:00:00`);

// Weeks to the race and the Monday the taper starts, from the engine's
// race block for that date.
function raceInfo(date){
  const r = G.applyPlanChange(activeState(), STATE.profile, { type: "raceDate", date }, { now: now(), logs: STATE.logs });
  const settings = r.profile.programs[activeKey()];
  const raceWeek = G.weekIdAt(date), from = G.weekIdAt(todayKey());
  const n = Math.max(0, Math.round((Date.parse(`${raceWeek}T12:00:00`) - Date.parse(`${from}T12:00:00`)) / (7 * 864e5)));
  let taper = null;
  for(let w = from; w <= raceWeek && !taper; w = G.addDays(w, 7)){
    const pos = G.positionAt(r.state, STATE.logs, w, { settings });
    if(pos && (pos.weekType === "T" || pos.weekType === "R")) taper = w;
  }
  return { n, taper: taper || raceWeek };
}
function racePreview(date){
  if(!date) return ts("set.race.none");
  if(date < todayKey()) return ts("race.after", { date: fmtDay(date) });
  try{ const { n, taper } = raceInfo(date); return ts("set.race.preview", { n, date: fmtDay(taper) }); }
  catch{ return ts("set.race.none"); }
}

function raceRows(){
  const h = settingsFor().hyrox || {};
  const dateEditor = `<div class="field-row">
      <input id="race-date" class="inp" type="date" min="${esc(todayKey())}" value="${esc(h.raceDate || "")}" aria-label="${esc(ts("set.race.date"))}"/>
      <button class="btn btn-ghost auto" id="race-clear" ${h.raceDate ? "" : "disabled"}>${esc(ts("set.race.clear"))}</button>
    </div>
    <div class="xs muted2 lh" id="race-preview" style="margin-top:8px">${esc(racePreview(h.raceDate))}</div>${errorLine("race")}`;
  const div = h.division || "menOpen";
  const type = divType(div), cat = divCat(div);
  const typeLabels = optsSetup("onb.hyrox.division.opts"), catLabels = optsSetup("onb.hyrox.category.opts");
  const cats = ["women", "men", ...(type === "doubles" || type === "relay" ? ["mixed"] : [])];
  const divEditor = `${seg("divtype", DIV_TYPES, typeLabels, type)}
    <div style="margin-top:8px">${seg("divcat", cats, cats.map(c => catLabels[["women", "men", "mixed"].indexOf(c)]), cat)}</div>`;
  const goalEditor = `<div class="field-row">
      <input id="race-goal" class="inp tab-num" type="text" inputmode="numeric" autocomplete="off" aria-label="${esc(ts("set.race.goal"))}"
        value="${esc(h.goalSec ? fmtTime(h.goalSec) : "")}" placeholder="1:25:00"/>
      <button class="btn btn-primary auto" id="race-goal-done">${esc(t("common.done"))}</button>
    </div>${errorLine("raceGoal")}<div class="xs muted2 lh" style="margin-top:8px">${esc(ts("onb.hyrox.goal.help"))}</div>`;
  return row("raceDate", ts("set.race.date"), esc(h.raceDate ? fmtDay(h.raceDate) : ts("set.race.none")), dateEditor)
    + row("division", ts("set.race.division"), esc(divisionLabel(div)), divEditor)
    + row("raceGoal", ts("set.race.goal"), esc(h.goalSec ? fmtTime(h.goalSec) : "-"), goalEditor);
}

// A race date change goes through the engine, after a preview (ux §3.5).
function confirmRaceDate(date){
  const cur = (settingsFor().hyrox || {}).raceDate || null;
  if((date || null) === cur){ renderMain(); return; }
  let lines = [];
  try{
    lines = G.previewPlanChange(activeState(), STATE.profile, { type: "raceDate", date }, { now: now(), logs: STATE.logs }).lines
      .map(l => date ? l.split(date).join(fmtDay(date)) : l);
  }catch{ lines = []; }
  let head = "";   // clearing: the engine's own line says it
  if(date){
    try{ const { n, taper } = raceInfo(date); head = ts("set.race.confirm", { date: fmtDay(date), n, sentence: ts("set.race.taper", { date: fmtDay(taper) }) }); }
    catch{ head = ""; }
  }
  openSheet({ title: ts("set.race.title"),
    body: `${head ? `<p class="small lh" style="margin:0 0 8px">${esc(head)}</p>` : ""}${lines.map(l => `<p class="xs muted2 lh" style="margin:0 0 4px">${esc(l)}</p>`).join("")}`,
    onClose: () => renderMain(),
    actions: [{ label: t("common.cancel"), kind: "ghost" },
              { label: ts(date ? "set.race.change" : "set.race.clearIt"), kind: "primary", onClick: () => {
                changePlan({ type: "raceDate", date: date || null });
                STATE.settingsOpen = null; snackbar(ts("set.plan.updated"));
              } }] });
}

function confirmDivision(next){
  const s = settingsFor(), cur = (s.hyrox || {}).division;
  if(next === cur) return;
  const name = divisionLabel(next);
  openSheet({ title: ts("set.division.title", { division: name }), body: `<p class="small lh" style="margin:0">${esc(ts("set.division.body", { division: name }))}</p>`,
    onClose: () => renderMain(),
    actions: [{ label: t("common.cancel"), kind: "ghost" },
              { label: ts("common.change"), kind: "primary", onClick: () => {
                const women = divCat(next) === "women";
                const mixed = divCat(next) === "mixed";
                persistProfile({ ...STATE.profile, programs: { ...STATE.profile.programs, hyrox: { ...s, ...(mixed ? {} : { loadSet: women ? "women" : "men" }), hyrox: { ...(s.hyrox || {}), division: next } } } });
                STATE.settingsOpen = null; snackbar(ts("set.plan.updated"));
              } }] });
}

function gymGroup(){
  const p = profile();
  const open = STATE.settingsOpen === "gym";
  if(open && !gymDraft) gymDraft = { preset: p.gymPreset || "full", equipment: [...profileEquipment(p)] };
  const equipment = open ? gymDraft.equipment : profileEquipment(p);
  const preset = open ? gymDraft.preset : (p.gymPreset || "full");
  const n = checkedCount(equipment);
  const names = opts("onb.gym.presets");
  const saved = profileEquipment(p);
  // Done is for a list changed by hand (or a preset whose swaps weren't confirmed).
  const unsaved = gymAdjust || preset !== (p.gymPreset || "full");
  const editor = `<div class="preset-grid" role="radiogroup" aria-label="${esc(t("set.gym"))}">
      ${GYM_PRESET_ORDER.map((k, i) => `<button class="opt ${k === preset ? "on" : ""}" role="radio" aria-checked="${k === preset}" data-preset="${k}">
        <span class="radio" aria-hidden="true"></span><span>${esc(names[i])}</span></button>`).join("")}
    </div>
    <button class="linkbtn" id="gym-adjust" aria-expanded="${gymAdjust}">${esc(t("onb.gym.adjust"))}</button>
    ${gymAdjust ? GEAR_GROUPS.map(g => `<fieldset class="gear-grp"><legend class="lbl">${esc(g.title)}</legend>
      ${g.items.map(it => `<label class="check-row"><input type="checkbox" data-gear="${esc(it.id)}" ${itemChecked(it, equipment) ? "checked" : ""}/><span>${esc(it.label)}</span></label>`).join("")}
    </fieldset>`).join("") : ""}
    ${unsaved ? `<button class="btn btn-primary" id="gym-done" style="margin-top:10px">${esc(t("common.done"))}</button>` : ""}`;
  return `<div class="grp-t">${esc(t("set.gym"))}</div>
  <div class="list">${row("gym", ts("set.equipment"), esc(t("set.gym.row", { preset: presetName(p.gymPreset || "full"), n: checkedCount(saved) })), editor)}</div>`;
}

function unitsGroup(){
  return `<div class="grp-t">${esc(t("set.units"))}</div>
  <div class="list"><div class="li">
    <div><div class="k">${esc(t("set.units.row").split(" · ")[0])}</div><div class="sub2">${esc(t("set.units.help"))}</div></div>
    <span class="v">kg</span>
  </div></div>`;
}

function aboutGroup(){
  return `<div class="grp-t">About</div>
  <div class="list"><div class="li">
    <div><div class="k">Iron Log ${esc(APP_VERSION)}</div><div class="sub2">${esc(t("set.about"))}</div></div>
  </div></div>`;
}

export function renderSettings(){
  return `${pageHead(t("tab.settings"))}
    ${planGroup()}
    ${profileGroup()}
    ${goalsGroup()}
    ${gymGroup()}
    <div class="grp-t">${esc(t("set.data"))}</div>
    ${renderDataGroup()}
    ${unitsGroup()}
    ${aboutGroup()}
    <p class="xs muted2 lh" style="margin:12px 4px 0">${esc(t("set.data.where"))}</p>`;
}

// ---------- Handlers ----------
function openRow(key){
  STATE.settingsOpen = STATE.settingsOpen === key ? null : key;
  fieldError = null;
  goalDraft = null;
  if(key === "gym"){ gymAdjust = false; gymDraft = null; }
  renderMain();
  const el = document.getElementById(`set-${key}`);
  if(el && STATE.settingsOpen){
    el.scrollIntoView({ block: "nearest" });
    const input = el.querySelector("input.inp");
    if(input) input.focus({ preventScroll: true });
  }
}
function closeRows(){ STATE.settingsOpen = null; fieldError = null; goalDraft = null; renderMain(); }

function saveBodyweight(){
  const input = document.getElementById("bw-input");
  if(!input) return true;
  const raw = input.value.trim();
  if(raw === ""){
    if(profile().bodyweightKg != null) updateProfile({ bodyweightKg: null, bodyweightAt: null });
    return true;
  }
  const p = parseDecimal(raw);
  if(!p.valid || p.value < BODYWEIGHT_MIN || p.value > BODYWEIGHT_MAX){
    fieldError = { key: "bodyweight", text: t("input.bodyweight.range") };
    return false;
  }
  const kg = Math.round(p.value * 10) / 10;
  if(kg !== profile().bodyweightKg || !profile().bodyweightAt) updateProfile({ bodyweightKg: kg, bodyweightAt: now().toISOString() });
  else updateProfile({ bodyweightAt: now().toISOString() });   // "Still 82 kg?" -> confirmed
  return true;
}


function saveGoal(){
  const input = document.getElementById("goal-time");
  const draft = goalDraft || { distanceM: runGoal().distanceM, text: input ? input.value : "" };
  const text = (input ? input.value : draft.text).trim();
  const stored = profile().runGoal || null;
  const prev = stored && !stored.assumed ? stored : null;
  if(text === "" && !prev){
    // No time given: another distance still counts (an assumed time for it).
    const s = settingsFor();
    if(draft.distanceM !== runGoal().distanceM) updateProfile({ runGoal: assumedRunGoal(draft.distanceM, s.runTier || s.tier) });
    return true;
  }
  if(text === ""){
    // Clearing the field goes back to the default goal, with Undo.
    if(prev){
      updateProfile({ runGoal: null });
      snackbar(t("lifts.goal", { distance: goalDistanceLabel(runGoal().distanceM), time: fmtTime(runGoal().timeSec) }), {
        label: t("common.undo"), onClick: () => { updateProfile({ runGoal: prev }); renderMain(); snackbar(t("common.undone")); } });
    }
    return true;
  }
  const sec = parseTime(text);
  const pace = sec ? sec / (draft.distanceM / 1000) : 0;
  // A pace outside 2:30-20:00 per km is almost certainly a typo.
  if(!sec || pace < RUN_PACE_LIMITS.min || pace > RUN_PACE_LIMITS.max){ fieldError = { key: "runGoal", text: t("input.time.format") }; return false; }
  if(!prev || prev.distanceM !== draft.distanceM || prev.timeSec !== sec){
    // Hybrid's run doses follow the goal: a dated plan change through the engine.
    if(activeKey() === "hybrid") changePlan({ type: "runGoal", distanceM: draft.distanceM, timeSec: sec });
    else updateProfile({ runGoal: { distanceM: draft.distanceM, timeSec: sec } });
  }
  return true;
}

export function attachSettingsHandlers(){
  document.querySelectorAll("[data-setrow]").forEach(b => { b.onclick = () => openRow(b.dataset.setrow); });
  const plan = document.getElementById("plan-change");
  if(plan) plan.onclick = () => {
    STATE.tab = "program";
    render();
    const el = document.getElementById("plan-settings");
    if(el) el.scrollIntoView({ block: "start" });
  };

  // Bodyweight
  const bw = document.getElementById("bw-input");
  if(bw){
    const done = () => { if(saveBodyweight()) closeRows(); else renderMain(); };
    document.getElementById("bw-done").onclick = done;
    bw.onkeydown = e => { if(e.key === "Enter") done(); };
    bw.addEventListener("input", () => { bw.value = bw.value.replace(/,/g, ".").replace(/[^0-9.]/g, ""); });
  }

  // Segmented choices: sex, training history, goal distance
  document.querySelectorAll("[data-seg]").forEach(b => {
    b.onclick = () => {
      const v = b.dataset.val === "" ? null : b.dataset.val;
      if(b.dataset.seg === "sex"){ saveSex(v); closeRows(); }
      else if(b.dataset.seg === "divtype" || b.dataset.seg === "divcat"){
        const cur = (settingsFor().hyrox || {}).division || "menOpen";
        let type = divType(cur), cat = divCat(cur);
        if(b.dataset.seg === "divtype") type = v; else cat = v;
        if(cat === "mixed" && !(type === "doubles" || type === "relay")) cat = profile().sex === "female" ? "women" : "men";
        confirmDivision(divisionOf(type, cat));
      }
      else if(b.dataset.seg === "history"){ updateProfile({ trainingHistory: v }); closeRows(); }
      else if(b.dataset.seg === "goaldist"){
        const input = document.getElementById("goal-time");
        goalDraft = { distanceM: Number(v), text: input ? input.value : "" };
        fieldError = null;
        renderMain();
        document.getElementById("goal-time")?.focus({ preventScroll: true });
      }
    };
  });

  // Run goal
  const goal = document.getElementById("goal-time");
  if(goal){
    const paceEl = document.getElementById("goal-pace");
    goal.addEventListener("input", () => {
      const v = formatTimeDigits(goal.value);
      if(goal.value !== v) goal.value = v;
      const dist = (goalDraft && goalDraft.distanceM) || runGoal().distanceM;
      goalDraft = { distanceM: dist, text: v };
      const sec = parseTime(v);
      paceEl.textContent = sec ? t("set.runGoal.pace", { pace: fmtTime(sec / (dist / 1000)) }) : "";
    });
    const done = () => { if(saveGoal()) closeRows(); else renderMain(); };
    document.getElementById("goal-done").onclick = done;
    goal.onkeydown = e => { if(e.key === "Enter") done(); };
  }

  // Gym: a preset saves straight away (any automatic swaps are previewed
  // first); a list being adjusted by hand is a draft until Done.
  document.querySelectorAll("[data-preset]").forEach(b => {
    b.onclick = () => { gymDraft = { preset: b.dataset.preset, equipment: [...GYM_PRESET_ITEMS[b.dataset.preset]] }; if(gymAdjust) renderMain(); else saveGym(); };
  });
  const adj = document.getElementById("gym-adjust");
  if(adj) adj.onclick = () => { gymAdjust = !gymAdjust; renderMain(); };
  document.querySelectorAll("[data-gear]").forEach(box => {
    box.onchange = () => { if(gymDraft) gymDraft = { ...gymDraft, equipment: toggleItem(gymDraft.equipment, box.dataset.gear, box.checked) }; };
  });
  const gymDone = document.getElementById("gym-done");
  if(gymDone) gymDone.onclick = () => saveGym();

  // Hyrox race
  const rd = document.getElementById("race-date");
  if(rd) rd.onchange = () => {
    if(rd.value && rd.value < todayKey()){ fieldError = { key: "race", text: ts("onb.hyrox.race.past") }; renderMain(); return; }
    confirmRaceDate(rd.value || null);
  };
  const rc = document.getElementById("race-clear");
  if(rc) rc.onclick = () => confirmRaceDate(null);
  const rg = document.getElementById("race-goal");
  if(rg){
    rg.addEventListener("input", () => { const v = formatTimeDigits(rg.value); if(rg.value !== v) rg.value = v; });
    const done = () => {
      const raw = rg.value.trim();
      const sec = hyroxGoalSec(raw);
      if(Number.isNaN(sec)){ fieldError = { key: "raceGoal", text: ts("onb.hyrox.goal.bad") }; renderMain(); return; }
      const s = settingsFor();
      persistProfile({ ...STATE.profile, programs: { ...STATE.profile.programs, hyrox: { ...s, hyrox: { ...(s.hyrox || {}), goalSec: sec || null } } } });
      closeRows();
    };
    document.getElementById("race-goal-done").onclick = done;
    rg.onkeydown = e => { if(e.key === "Enter") done(); };
  }

  attachDataGroup();
}

// Sex sets the load set (women's or men's standards) of every program. A
// Hyrox division keeps its own station loads; it's changed under Goals.
function saveSex(v){
  const programs = { ...(profile().programs || {}) };
  if(v === "female" || v === "male"){
    for(const [k, ps] of Object.entries(programs)) programs[k] = { ...ps, loadSet: v === "female" ? "women" : "men" };
  }
  updateProfile({ sex: v, programs });
}

// Save the gym. When the plan uses gear that's now missing, or gear is back
// that an automatic swap stood in for, preview the changes first (ux §7.4);
// they're normal swaps, badged and revertible.
function saveGym(){
  const d = gymDraft;
  if(!d){ closeRows(); return; }
  const equipment = isFullGym(d.equipment) ? null : d.equipment;
  const st = activeState(), key = activeKey(), before = profile();
  const nextProfile = { ...profile(), gymPreset: d.preset, equipment };
  let sync = { state: st, added: [], removed: [] };
  try{ sync = syncGymSwaps(st, nextProfile, { at: now().toISOString() }); }catch{ /* save the gym without swaps */ }
  // An exercise swapped back and then away again reads as one change.
  const list = [...sync.added, ...sync.removed.filter(x => !sync.added.some(a => a.key === x.key))];
  const commit = () => {
    persistProfile(nextProfile);
    if(sync.state !== st) persistProgramStates({ ...STATE.programStates, [activeKey()]: sync.state });
    gymDraft = null; gymAdjust = false;
    closeRows();
    snackbar(t("set.gym.saved", { preset: presetName(d.preset) }), { label: t("common.undo"), onClick: () => {
      persistProfile({ ...profile(), gymPreset: before.gymPreset, equipment: before.equipment });
      if(sync.state !== st) persistProgramStates({ ...STATE.programStates, [key]: st });
      renderMain();
    } });
  };
  if(!list.length){ commit(); return; }
  const lib = G.defaultData().library;
  const names = list.map(x => `${G.exerciseName(lib, x.from)} → ${G.exerciseName(lib, x.to)}`);
  openSheet({ title: ts("swap.gym.title"), body: `<p class="small lh" style="margin:0">${esc(ts(list.length === 1 ? "swap.gym.preview.one" : "swap.gym.preview", { n: list.length, list: names.join(", ") }))}</p>`,
    onClose: () => renderMain(),
    actions: [{ label: t("common.cancel"), kind: "ghost" }, { label: ts("swap.gym.confirm"), kind: "primary", onClick: commit }] });
}

// Open Settings on one row (used by "Edit" on the Lifts running card).
export function openSettingsRow(key){
  STATE.tab = "settings";
  STATE.settingsOpen = key;
  fieldError = null; goalDraft = null;
  render();
  const el = document.getElementById(`set-${key}`);
  if(el) el.scrollIntoView({ block: "center" });
}
