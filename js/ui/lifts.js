// Lifts tab: every exercise in the plan or the logs, in collapsible groups -
// main lifts (training maxes), accessories and skills (last and best sets),
// cardio and conditioning (running paces and goal, last results) - then PR
// records. Tapping an exercise opens its history and chart (history-sheet.js). All derived from
// logs and program events (js/gen trainingMaxes, personalRecords, paces). Typing a max in records a tmSet event, so it
// stays derivable: a later test or training updates it, deleting that log
// brings it back.

import * as G from "../gen/index.js";
import { libId } from "../gen/migrate.js";
import { STATE, renderMain, maxes, weekPlan, currentPaces, runGoal, setMax } from "../state.js";
import { fmtTime, fmtPace } from "../engine/paces.js";
import { ICONS, chev, esc, fmtDate, pageHead, pretty, section } from "./html.js";
import { exerciseSummary, otherNamed } from "../engine/history.js";
import { wireNumFields } from "./components.js";
import { checkOneRM } from "../engine/inputs.js";
import { t } from "./strings.js";
import { goalDistanceLabel, openSettingsRow } from "./settings.js";
import { pacesSource, paceTable, addedLoadLine } from "./cards.js";
import { wireEntryRows } from "./entry-sheet.js";
import { openHistory, sourceLine } from "./history-sheet.js";

const LIB = () => G.defaultData().library;
const nameOf = id => G.exerciseName(LIB(), id);

const addedLoad = id => { const e = LIB().byId[id]; return !!(e && e.bodyweight && e.addedLoad); };

// An old PR's lift ("frontSquat", or an accessory's name) in today's words.
function legacyName(pr){
  const id = libId(pr.lift) || libId(pr.label);
  return id ? nameOf(id) : (pr.label || pr.lift || "Untitled");
}

// The last rejected max, shown under that lift until the next edit.
let liftError = null;

function updateMax(exercise, value){
  const r = checkOneRM(value);
  if(r.error){ liftError = { exercise, message: `Not saved: ${r.error}.` }; return; }
  liftError = null;
  const cur = maxes()[exercise];
  if(!(r.value > 0)) return;    // a max can be corrected, not removed
  if(!cur || r.value !== cur.kg) setMax(exercise, r.value);
}
const liftErrorLine = k => liftError && liftError.exercise === k ? `<div class="small accent max-err" role="alert">${esc(liftError.message)}</div>` : '';

// Exercises the current week's plan loads from a max, in plan order, and
// the estimate the plan uses for any of them with no max of its own
// (release QA: these showed "No max yet" while Today prescribed a weight).
function planLifts(){
  const seen = new Set(), out = [], est = {};
  for(const d of weekPlan()) for(const x of d.sessions) for(const p of x.parts){
    if(p.kind !== "lift" || !p.exercise || p.prescription?.loadMode === "bodyweight") continue;
    if(p.prescription?.estimateKg > 0 && !est[p.exercise]) est[p.exercise] = { kg: p.prescription.estimateKg, from: p.prescription.estimateFrom };
    if(seen.has(p.exercise)) continue;
    seen.add(p.exercise); out.push(p.exercise);
  }
  out.estimates = est;
  return out;
}

const hasRunning = () => weekPlan().some(d => d.sessions.some(x => x.parts.some(p => p.kind === "run" && !(p.prescription || {}).noPace)))
  || !!STATE.profile.runGoal || !!G.latestTimeTrial(STATE.logs);

function renderRunning(){
  if(!hasRunning()) return '';
  const p = currentPaces();
  const g = runGoal();
  return `<div class="card running-card">
      <div class="goal-line">
        <span class="tab-num">${esc(t(g.isDefault ? "lifts.goal.assumed" : "lifts.goal", { distance: goalDistanceLabel(g.distanceM), time: fmtTime(g.timeSec) }))} <span class="small muted">${esc(fmtPace(g.timeSec / (g.distanceM / 1000)))}</span></span>
        <button type="button" class="linkbtn link-accent" id="run-goal-edit">${esc(t("common.edit"))}</button>
      </div>
      ${p ? `${paceTable(p)}<div class="xsmall muted">${esc(pacesSource(p, g))}${p.estimated ? " Estimated: that time is outside the range the pace tables are built for." : ""}</div>`
        : `<div class="small accent" style="margin-top:10px">${esc(t("card.paces.none"))}</div>`}
    </div>`;
}

// What openHistory needs for each row, by index: filled as the tab renders.
let HIST = [];
const hist = h => { HIST.push(h); return HIST.length - 1; };
const SET_LOGS = ["strength", "accessory"];

// A main lift: its name and where the max comes from (tap for history), the
// max, and the pencil to correct it.
function maxRow(exercise, m, est){
  const editing = STATE.editingLift === exercise, name = nameOf(exercise), added = addedLoad(exercise);
  const source = m ? sourceLine(m) : est ? (est.from ? t("lifts.src.ratio", { kg: est.kg, original: nameOf(est.from) }) : t("lifts.src.estimate")) : t("lifts.none");
  const split = m && added ? addedLoadLine(m) : "";
  const i = hist({ exercise });
  return `<div class="max-row max-card" data-max="${esc(exercise)}">
    <button type="button" class="row" data-hist="${i}"><span><span class="row-n">${esc(name)}</span><span class="row-s">${esc(source)}${split ? `\n${esc(split)}` : ""}</span></span></button>
    ${editing ? `<input inputmode="decimal" class="lift-edit-input tab-num numfield" data-lift="${esc(exercise)}" value="${esc(m ? m.kg : '')}" aria-label="${esc(name)} max (kg)"/>`
      : m ? `<span class="max-kg tab-num ${m.estimate ? "est" : ""}">${esc(m.kg)} <small>kg</small></span>` : est ? `<span class="max-kg est tab-num">~${esc(est.kg)} <small>kg</small></span>` : `<span class="muted">-</span>`}
    <button type="button" class="edit-lift-btn iconhit" data-lift="${esc(exercise)}" aria-label="Edit ${esc(name)} max">${editing ? ICONS.check : ICONS.pencil}</button>
    ${liftErrorLine(exercise)}
  </div>`;
}

// Every part of this week's plan by kind, once each: set-based parts by
// exercise, runs, conditioning and skills by name (they have no library id).
function planParts(){
  const out = { lift: [], bwLift: [], accessory: [], skill: [], run: [], conditioning: [] };
  const seen = new Map();
  for(const d of weekPlan()) for(const x of d.sessions) for(const p of x.parts){
    if(p.kind === "note" || p.isTest && p.kind !== "run") continue;
    const kind = p.kind === "lift" && p.prescription?.loadMode === "bodyweight" ? "bwLift" : p.kind;
    if(!out[kind]) continue;
    const id = (kind === "lift" || kind === "bwLift" || kind === "accessory") && p.exercise ? `x:${p.exercise}` : `n:${kind}:${p.name}`;
    const text = p.prescription?.text || "";
    const had = seen.get(id);
    if(had){ had.texts.add(text); continue; }
    const item = { kind, exercise: kind === "accessory" || kind === "bwLift" ? p.exercise || null : null, name: p.name, texts: new Set([text]) };
    seen.set(id, item);
    out[kind].push(item);
  }
  // A name planned several times with different work ("Run" easy on Monday,
  // intervals on Tuesday) shows how many, not one day's prescription.
  for(const list of Object.values(out)) for(const it of list){
    const texts = [...it.texts].filter(Boolean);
    it.plan = texts.length > 1 ? t("lifts.plan.times", { n: texts.length }) : texts[0] ? t("lifts.plan", { text: texts[0] }) : "";
    delete it.texts;
  }
  return out;
}

// One exercise with its last log; tapping it shows the rest.
function exRow(item, sum, match){
  const i = hist({ ...match, title: item.name, plan: item.plan });
  return `<button type="button" class="row ex-row" data-hist="${i}"><span><span class="row-n ex-name">${esc(item.name)}</span>
    <span class="row-s tab-num ex-last">${esc(sum ? t("lifts.last", { date: fmtDate(sum.last.date), text: pretty(sum.lastText) }) : pretty(item.plan) || t("lifts.never"))}</span></span>${chev()}</button>`;
}

const isOpen = (key, dflt) => STATE.open[key] == null ? dflt : STATE.open[key] !== false;
const countLine = (n, m, other = "") => n && m ? t(`lifts.sec.countOther${other}`, { n, m }) : n ? t("lifts.sec.count", { n }) : m ? t(`lifts.sec.onlyOther${other}`, { m }) : t("lifts.sec.none");
const subhead = text => `<h3 class="ex-sub">${esc(text)}</h3>`;
const list = rows => rows.length ? `<div class="list">${rows.join('')}</div>` : '';

// Set-based exercises the logs hold that the plan and the max grid don't.
function otherSetExercises(types, exclude){
  const seen = new Set(exclude), out = [];
  for(const l of STATE.logs.slice().sort((a, b) => (a.date < b.date ? 1 : -1))){
    if(!l || !types.includes(l.type) || !l.exercise || l.exercise === "run" || seen.has(l.exercise)) continue;
    seen.add(l.exercise);
    out.push({ exercise: l.exercise, name: LIB().byId[l.exercise] ? nameOf(l.exercise) : (l.exerciseName || nameOf(l.exercise)) });
  }
  return out;
}

function group(plan, others, matchOf){
  const rows = items => list(items.map(it => { const m = matchOf(it); return exRow(it, exerciseSummary(STATE.logs, m), m); }));
  return rows(plan) + (others.length ? subhead(t("lifts.doneBefore")) + rows(others) : '');
}
const setGroup = (plan, others) => group(plan, others, it => ({ exercise: it.exercise, types: SET_LOGS }));
const namedGroup = (plan, others, types) => group(plan, others, it => ({ name: it.name, types }));

export function renderLifts(){
  HIST = [];
  const tms = maxes();
  const inPlan = planLifts();
  const parts = planParts();
  const other = Object.keys(tms).filter(k => !inPlan.includes(k)).sort((a, b) => nameOf(a).localeCompare(nameOf(b)));

  // ----- Main lifts: maxes, then bodyweight lifts in the plan -----
  const grid = (title, keys) => keys.length ? `<div class="max-group">${title ? subhead(title) : ''}${list(keys.map(k => maxRow(k, tms[k], (inPlan.estimates || {})[k])))}</div>` : '';
  const estNote = Object.values(tms).some(m => m.estimate) || inPlan.some(k => !tms[k] && inPlan.estimates[k]) ? `<p class="xsmall muted" style="margin:12px 2px 0">${esc(t("lifts.estimates"))}</p>` : '';
  const bwLifts = parts.bwLift.filter(it => it.exercise && !tms[it.exercise]);
  const mainOther = otherSetExercises(["strength"], [...inPlan, ...other, ...bwLifts.map(it => it.exercise), ...parts.accessory.map(it => it.exercise)]);
  const mainBody = grid(inPlan.length && other.length ? t("lifts.inPlan") : "", inPlan) + grid(t("lifts.other"), other)
    + (bwLifts.length ? subhead(t("lifts.bodyweight")) : '') + (bwLifts.length || mainOther.length ? setGroup(bwLifts, mainOther) : '') + estNote;
  let html = pageHead(t("tab.lifts"), t("lifts.help")) + section("lifts:main", esc(t("lifts.sec.main")), esc(countLine(inPlan.length + bwLifts.length, other.length + mainOther.length, "Main")), mainBody, isOpen("lifts:main", true));

  // ----- Accessories -----
  const accPlan = parts.accessory.filter(it => it.exercise);
  const accOther = otherSetExercises(["accessory"], [...accPlan.map(it => it.exercise), ...inPlan, ...other, ...bwLifts.map(it => it.exercise)]);
  html += section("lifts:acc", esc(t("lifts.sec.acc")), esc(countLine(accPlan.length, accOther.length)),
    accPlan.length || accOther.length ? setGroup(accPlan, accOther) : `<div class="small muted">${esc(t("lifts.empty.acc"))}</div>`, isOpen("lifts:acc", false));

  // ----- Skills (only when the plan or the logs have any) -----
  const skillOther = otherNamed(STATE.logs, ["skill"], parts.skill.map(it => it.name)).map(name => ({ name }));
  if(parts.skill.length || skillOther.length)
    html += section("lifts:skills", esc(t("lifts.sec.skills")), esc(countLine(parts.skill.length, skillOther.length)),
      namedGroup(parts.skill, skillOther, ["skill"]), isOpen("lifts:skills", false));

  // ----- Cardio & conditioning: paces and goal, runs, then conditioning -----
  const cardioPlan = [...parts.run, ...parts.conditioning];
  const cardioTypes = ["run", "conditioning"];
  const cardioOther = otherNamed(STATE.logs, cardioTypes, cardioPlan.map(it => it.name)).map(name => ({ name }));
  const running = renderRunning();
  html += section("lifts:cardio", esc(t("lifts.sec.cardio")), esc(countLine(cardioPlan.length, cardioOther.length)),
    running + (cardioPlan.length || cardioOther.length ? namedGroup(cardioPlan, cardioOther, cardioTypes)
      : running ? '' : `<div class="small muted">${esc(t("lifts.empty.cardio"))}</div>`), isOpen("lifts:cardio", false));

  // PR history: records from the logs, then the old app's list.
  const prs = G.personalRecords(STATE.logs).slice().reverse();
  const legacy = (STATE.legacyPrs || []).slice().sort((a, b) => (a.date < b.date ? 1 : -1));
  const prRow = (name, sub, right, id) => `<${id ? `button type="button" data-entry="${esc(id)}"` : "div"} class="row pr-row ${id ? "" : "static"}"><span><span class="row-n">${esc(name)}</span><span class="row-s tab-num">${esc(right)}</span><span class="row-s">${esc(sub)}</span></span>${id ? chev() : ""}</${id ? "button" : "div"}>`;
  const recs = pr => pr.records.map(r => r.kind === "e1rm" ? `Est. 1-rep max ${r.value} kg` : `${r.reps}-rep best ${r.value} kg`).join(" \u00b7 ");
  const body = !prs.length && !legacy.length ? `<div class="small muted">${esc(t("prs.empty"))}</div>`
    : list(prs.slice(0, 15).map(pr => { const log = STATE.logs.find(l => l.id === pr.logId); return prRow(nameOf(pr.exercise), `${fmtDate(pr.date)}${log && log.isTest ? " \u00b7 test" : ""}`, recs(pr), log && log.id); }))
      + (legacy.length ? subhead("Before the upgrade") + list(legacy.slice(0, 15).map(pr => prRow(`${legacyName(pr)}${pr.estimated ? " (estimated)" : ""}`, fmtDate(pr.date),
          `Est. 1-rep max ${pr.estOneRM ?? "-"} kg${pr.weight != null && pr.reps != null ? ` \u00b7 ${pr.weight} kg \u00d7 ${pr.reps}` : ""}`))) : "");
  return html + section("lifts:prs", esc(t("prs.title")), esc(prs.length || legacy.length ? t("prs.count", { n: prs.length + legacy.length }) : t("lifts.sec.none")), body, isOpen("lifts:prs", false));
}

export function attachLiftsHandlers(){
  wireNumFields();
  document.querySelectorAll('[data-section^="lifts:"]').forEach(h => {
    h.onclick = () => { const k = h.dataset.section; STATE.open[k] = !h.parentElement.querySelector('.section-body'); renderMain(); document.querySelector(`[data-section="${k}"]`)?.focus({ preventScroll: true }); };
  });
  document.querySelectorAll('[data-hist]').forEach(b => { b.onclick = () => openHistory(HIST[Number(b.dataset.hist)]); });
  wireEntryRows(document.getElementById('main-content'));
  const ge = document.getElementById('run-goal-edit');
  if(ge) ge.onclick = () => openSettingsRow('runGoal');
  // Tapping another lift's pencil while one is open must work first time.
  // The open field's blur would otherwise re-render the page between the
  // press and the click, so the click landed on a button that no longer
  // existed. Pressing a pencil keeps focus where it is (mousedown), and its
  // click saves the open value and switches. If a blur still happens during
  // the press, it leaves the work to the click, with a fallback in case the
  // press never becomes a click.
  let pencilAt = 0;
  document.querySelectorAll('.edit-lift-btn').forEach(btn=>{
    btn.addEventListener('pointerdown', () => { pencilAt = Date.now(); });
    btn.addEventListener('mousedown', e => e.preventDefault());
    btn.onclick = () => {
      pencilAt = 0;
      const open = document.querySelector('.lift-edit-input');
      if(open) updateMax(open.dataset.lift, open.value);
      STATE.editingLift = STATE.editingLift === btn.dataset.lift ? null : btn.dataset.lift;
      renderMain();
      document.querySelector('.lift-edit-input')?.focus();
    };
  });
  document.querySelectorAll('.lift-edit-input').forEach(input=>{
    const save = () => { updateMax(input.dataset.lift, input.value); STATE.editingLift=null; renderMain(); };
    input.onblur = () => {
      if(Date.now() - pencilAt < 1000){
        setTimeout(() => { if(pencilAt && STATE.editingLift === input.dataset.lift){ pencilAt = 0; save(); } }, 1000);
        return;
      }
      save();
    };
    input.onkeydown = (e) => { if(e.key==='Enter') input.blur(); };
  });
}

