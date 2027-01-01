// The upgrade screen and the "Check my plan (1 minute)" short flow
// (docs/spec/ux.md §2 "Existing users", §8.3). The old plan keeps running
// until the person confirms; every change goes through the engine
// (switchProgram, applyPlanChange via changePlan, setMax). Logs are never
// touched: "Don't know" on a carried-over default max only removes that
// migrated max, which no log stands behind.

import * as G from "../gen/index.js";
import { STATE, now, render, position, maxes, activeKey, settingsFor, persistProfile, persistProgramStates, persistMeta,
         switchProgram, changePlan, setMax, invalidate, todayDay } from "../state.js";
import { parseDecimal } from "../engine/inputs.js";
import { esc } from "./html.js";
import { ts } from "./strings-setup.js";
import { snackbar } from "./sheet.js";
import { LEVELS, levelName, programKeyOf, bodyweightOf, fmtDays, optCard, endFlow, flowGo, maxesForLevel, PROGRAMS, sexOf, divisionId } from "./onboarding.js";

// The old app's starting maxes (REVIEW.md, DEFAULT_ONE_RMS).
const OLD_DEFAULTS = { "back-squat": 120, "bench-press": 100, deadlift: 140, "strict-press": 60 };

// Week text for the screen: "Week 3 of 6", or null for per-lift blocks.
function weekPlace(){
  const pos = position();
  if(!pos || pos.staggered || pos.weekIndex == null || !pos.blockWeeks) return null;
  return { w: pos.weekIndex + 1, total: pos.blockWeeks };
}

export function renderUpgradeIntro(root, { onCheck, onLater }){
  const prs = (STATE.legacyPrs || []).length || G.personalRecords(STATE.logs).length;
  const wk = weekPlace();
  const kept = wk ? ts("upg.kept", { n: STATE.logs.length, m: prs, ...wk }) : ts("upg.kept.noWeek", { n: STATE.logs.length, m: prs });
  root.innerHTML = `<div class="onb onb-upgrade" role="main">
    <div class="onb-hero" aria-hidden="true"></div>
    <h1 class="h-xl">${esc(ts("upg.title"))}</h1>
    <p class="onb-lead">${esc(kept)}</p>
    <p class="onb-lead">${esc(ts("upg.new"))}</p>
    <div class="onb-footer">
      <button type="button" class="btn btn-primary" id="upg-go">${esc(ts("upg.go"))}</button>
      <button type="button" class="linkbtn onb-link" id="upg-later">${esc(ts("upg.later"))}</button>
    </div></div>`;
  root.querySelector("#upg-go").onclick = onCheck;
  root.querySelector("#upg-later").onclick = onLater;
}

// Carried-over maxes that are still the old defaults, with no logs behind
// them, plus the ones the upgrade already left out for that reason
// (meta.report.maxesDropped): those start as "Don't know".
const V1_KEYS = { squat: "back-squat", bench: "bench-press", deadlift: "deadlift", ohp: "strict-press" };
export function droppedDefaults(){
  const tms = maxes();
  return ((STATE.meta && STATE.meta.report && STATE.meta.report.maxesDropped) || [])
    .filter(x => x.reason === "untouched default" && V1_KEYS[x.key] && !tms[V1_KEYS[x.key]]).map(x => V1_KEYS[x.key]);
}
export function defaultMaxes(){
  const tms = maxes();
  const out = [...droppedDefaults()];
  for(const [id, kg] of Object.entries(OLD_DEFAULTS)){
    const m = tms[id];
    if(!m || m.kg !== kg || m.source !== "migration" || out.includes(id)) continue;
    if(STATE.logs.some(l => l.exercise === id)) continue;
    out.push(id);
  }
  return out;
}

const familyOf = key => key === "crossfitClass" ? "crossfit" : key;

// The answers the short flow starts from: what the plan is now.
export function checkDraft(){
  const key = activeKey(), s = settingsFor(key), p = STATE.profile || {};
  const tms = maxes();
  const known = {};
  for(const id of ["back-squat", "front-squat", "bench-press", "deadlift"]) if(tms[id] && !tms[id].estimate && !defaultMaxes().includes(id)) known[id] = tms[id].kg;
  return {
    bw: p.bodyweightKg ?? "", sex: p.sex || "", history: p.trainingHistory || "1to3",
    program: familyOf(key), cfMode: key === "crossfitClass" ? "class" : "full", origProgram: key,
    division: /pro/i.test(s.hyrox?.division || "") ? "pro" : /^doubles/.test(s.hyrox?.division || "") ? "doubles" : /^relay/.test(s.hyrox?.division || "") ? "relay" : "open",
    level: key === "hybrid" ? (s.strengthTier || s.tier) : s.tier, origLevel: key === "hybrid" ? (s.strengthTier || s.tier) : s.tier,
    days: s.daysPerWeek, weekdays: (s.preferredWeekdays || []).slice(), origDays: s.daysPerWeek, origWeekdays: (s.preferredWeekdays || []).slice(),
    knownMaxes: maxesForLevel(known), changeDays: false, defaults: {},
  };
}

export function upgradeSteps(d){
  const days = d.changeDays || !d.days ? ["upgDays", "days", "which"] : ["upgDays"];
  return ["about", "upgProgram", "level", ...days, ...(defaultMaxes().length ? ["defaults"] : []), "done"];
}

export const UPGRADE_STEPS = {
  upgProgram: {
    view: d => {
      const key = programKeyOf(d);
      if(d.origProgram !== "crossfitClass")
        return { title: ts("upg.program.title"), html: `<p class="onb-lead">${esc(ts("upg.program.kept", { program: PROGRAMS()[d.origProgram].name }))}</p>`, next: { label: ts("common.next") } };
      const pick = (program, cfMode, label) => optCard({ on: d.program === program && (program !== "crossfit" || d.cfMode === cfMode), pick: `upgPick:${program}|${cfMode}`, name: label });
      return { title: ts("upg.program.title"),
        html: `<p class="onb-lead">${esc(ts("upg.crossfitMap"))}</p>
          ${pick("crossfit", "class", ts("upg.crossfitMap.keep"))}${pick("crossfit", "full", ts("upg.crossfitMap.full"))}${pick("hyrox", "", ts("upg.crossfitMap.hyrox"))}
          ${key !== d.origProgram ? `<p class="onb-help">${esc(ts("upg.crossfitMap.switched", { program: PROGRAMS()[key].name }))}</p>` : ""}`,
        next: { label: ts("common.next") } };
    },
    onPick: (d, f) => {
      if(f !== "upgPick") return;
      const [program, cfMode] = String(d.upgPick).split("|");
      d.program = program; if(cfMode) d.cfMode = cfMode;
      delete d.upgPick;
      // Another program: its own day counts apply.
      const c = G.validDayCounts(programKeyOf(d), d.level);
      if(!c.options.some(o => o.n === d.days)){ d.days = null; d.weekdays = null; }
    },
  },

  upgDays: {
    view: d => {
      const c = G.validDayCounts(programKeyOf(d), d.level);
      const valid = d.origDays && c.options.some(o => o.n === d.origDays);
      if(!valid){
        const ns = c.options.map(o => o.n);
        return { title: ts("upg.days.title"), html: `<p class="onb-lead">${esc(ts("upg.level.daysInvalid", { level: levelName(d.level), min: Math.min(...ns), max: Math.max(...ns) }))}</p>`,
          next: { label: ts("upg.days.change") } };
      }
      return { title: ts("upg.days.title"), html: `<p class="onb-lead">${esc(ts("upg.days", { n: d.origDays, days: fmtDays(d.origWeekdays) }))}</p>`,
        next: { label: ts("upg.days.keep") },
        below: d.changeDays ? "" : `<button type="button" class="btn btn-ghost" id="upg-days-change" style="margin-top:8px">${esc(ts("upg.days.change"))}</button>` };
    },
    onNext: d => {
      const c = G.validDayCounts(programKeyOf(d), d.level);
      if(!(d.origDays && c.options.some(o => o.n === d.origDays))){ d.changeDays = true; if(!c.options.some(o => o.n === d.days)) d.days = null; }
      else if(!d.changeDays){ d.days = d.origDays; d.weekdays = d.origWeekdays.slice(); }
    },
    wire: (root, d) => {
      const b = root.querySelector("#upg-days-change");
      if(b) b.onclick = () => { d.changeDays = true; flowGo(+1); };
    },
  },

  defaults: {
    view: d => {
      const ids = defaultMaxes();
      for(const id of droppedDefaults()) if(!d.defaults[id]) d.defaults[id] = { unknown: true };
      return { title: ts("upg.defaults.title"), sub: ts("upg.defaults"),
        html: ids.map(id => {
          const m = d.defaults[id] || {};
          const name = G.exerciseName(G.defaultData().library, id);
          return `<div class="onb-max ${m.unknown ? "unknown" : ""}"><div class="onb-max-h"><span class="nm">${esc(name)}</span>
              <button type="button" class="fchip ${m.unknown ? "on" : ""}" data-def-unknown="${esc(id)}" aria-pressed="${!!m.unknown}">${esc(ts("upg.defaults.unknown"))}</button></div>
            ${m.unknown ? `<p class="onb-help">${esc(ts("onb.max.dontKnow.help", { lift: name }))}</p>`
              : `<div class="onb-max-in"><input class="inp" inputmode="decimal" data-def-in="${esc(id)}" value="${esc(m.kg ?? OLD_DEFAULTS[id])}" aria-label="${esc(name)} max in kg"/></div>`}</div>`;
        }).join(""),
        next: { label: ts("common.next") } };
    },
    validate: d => {
      for(const [id, m] of Object.entries(d.defaults || {})){
        if(m.unknown || m.kg == null) continue;
        const p = parseDecimal(m.kg);
        if(!(p.valid && p.value > 0 && p.value <= 500)) return `${G.exerciseName(G.defaultData().library, id)}: ${ts("onb.max.bad")}`;
      }
      return null;
    },
    wire: (root, d, redraw) => {
      root.querySelectorAll("[data-def-unknown]").forEach(b => { b.onclick = () => { const id = b.dataset.defUnknown; d.defaults[id] = { ...(d.defaults[id] || {}), unknown: !(d.defaults[id] || {}).unknown }; redraw(`[data-def-unknown="${id}"]`); }; });
      root.querySelectorAll("[data-def-in]").forEach(inp => { inp.oninput = () => { const id = inp.dataset.defIn; d.defaults[id] = { ...(d.defaults[id] || {}), kg: inp.value }; }; });
    },
  },

  done: {
    view: () => {
      const wk = weekPlace();
      return { title: ts("upg.title"), html: `<p class="onb-lead">${esc(wk ? ts("upg.done", wk) : ts("upg.done.noWeek"))}</p>`,
        next: { label: ts("upg.done.go") } };
    },
    onNext: d => { finishCheck(d); return false; },
  },
};

// Apply the short flow's answers through the engine.
export function finishCheck(d){
  const at = now().toISOString();
  const bw = bodyweightOf(d);
  persistProfile({ ...STATE.profile, ...(bw ? { bodyweightKg: bw, bodyweightAt: at } : {}), sex: sexOf(d), trainingHistory: d.history || null });
  const target = programKeyOf(d);
  if(target !== activeKey()){
    switchProgram(target);
    if(target === "hyrox"){
      const s = settingsFor("hyrox");
      persistProfile({ ...STATE.profile, programs: { ...STATE.profile.programs, hyrox: { ...s, hyrox: { ...(s.hyrox || {}), division: divisionId(d) } } } });
    }
  }
  invalidate();
  const s = settingsFor();
  const curLevel = target === "hybrid" ? (s.strengthTier || s.tier) : s.tier;
  if(d.level && LEVELS.includes(d.level) && d.level !== curLevel)
    changePlan(target === "hybrid" ? { type: "tier", strengthTier: d.level } : { type: "tier", tier: d.level });
  const s2 = settingsFor();
  const wd = (d.weekdays || []).slice().sort((a, b) => a - b);
  if(d.days && (d.days !== s2.daysPerWeek || wd.join() !== (s2.preferredWeekdays || []).slice().sort((a, b) => a - b).join()))
    changePlan({ type: "days", days: d.days, preferredWeekdays: wd });
  for(const [id, m] of Object.entries(d.defaults || {})){
    if(m.unknown){
      const drop = e => e.type === "tmSet" && e.exercise === id && e.source === "migration";
      const next = {};
      for(const [k, st] of Object.entries(STATE.programStates)) next[k] = { ...st, events: (st.events || []).filter(e => !drop(e)) };
      persistProgramStates(next);
    } else if(m.kg != null){
      const p = parseDecimal(m.kg);
      const kept = maxes()[id];
      if(p.valid && p.value > 0 && !(kept && kept.kg === p.value)) setMax(id, p.value);
    }
  }
  const meta = { ...STATE.meta, setupPending: false, setupAt: at };
  delete meta.setupDeferred; delete meta.setupCardDismissed;
  persistMeta(meta);
  endFlow();
  invalidate();
  STATE.tab = "today";
  STATE.selectedDay = todayDay(); STATE.weekOffset = 0;
  render();
  window.scrollTo(0, 0);
  snackbar(ts("set.plan.updated"));
}
