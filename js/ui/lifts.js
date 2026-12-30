// Lifts tab: every exercise in the plan or the logs, in collapsible groups -
// main lifts (training maxes), accessories and skills (last and best sets),
// cardio and conditioning (running paces and goal, last results) - then PR
// history. All derived from logs and program events (js/gen trainingMaxes,
// personalRecords, paces). Typing a max in records a tmSet event, so it
// stays derivable: a later test or training updates it, deleting that log
// brings it back.

import * as G from "../gen/index.js";
import { libId } from "../gen/migrate.js";
import { STATE, renderMain, maxes, weekPlan, currentPaces, runGoal, setMax } from "../state.js";
import { fmtTime, fmtPace } from "../engine/paces.js";
import { ACCENT, GOOD, esc, fmtDate, iconSpan, section } from "./html.js";
import { exerciseSummary, otherNamed, setText } from "../engine/history.js";
import { wireNumFields } from "./components.js";
import { checkOneRM } from "../engine/inputs.js";
import { t } from "./strings.js";
import { goalDistanceLabel, openSettingsRow } from "./settings.js";
import { pacesSource, addedLoadLine } from "./cards.js";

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
const liftErrorLine = k => liftError && liftError.exercise === k ? `<div class="xsmall accent" role="alert" style="margin-top:4px">${esc(liftError.message)}</div>` : '';

// Where a max comes from, in words.
function sourceLine(m){
  if(!m) return t("lifts.none");
  if(m.estimate) return t("lifts.src.estimate");
  if(m.source === "test") return t("lifts.src.tested", { date: fmtDate(m.updatedAt) });
  if(m.source === "training") return t("lifts.src.sets");
  if(m.source === "migration") return t("lifts.src.carried");
  return t("lifts.src.user", { date: fmtDate(m.updatedAt) });
}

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
  return `<div>
    <div class="card running-card">
      <div class="goal-line" style="margin-top:0">
        <span class="small tab-num">${esc(t(g.isDefault ? "lifts.goal.assumed" : "lifts.goal", { distance: goalDistanceLabel(g.distanceM), time: fmtTime(g.timeSec) }))} <span class="xsmall muted">(${esc(fmtPace(g.timeSec / (g.distanceM / 1000)))})</span></span>
        <button class="linkbtn" id="run-goal-edit">${esc(t("common.edit"))}</button>
      </div>
      ${p ? `<div class="lbl" style="margin-top:10px">${esc(t("lifts.paces"))}</div>
        <div class="small tab-num lh" style="margin-top:2px">Easy ${esc(p.text.E)}<br>Threshold ${esc(p.text.T)}<br>Interval ${esc(p.text.I)}</div>
        <div class="xsmall muted" style="margin-top:6px">${esc(pacesSource(p, g))}${p.estimated ? " Estimated: that time is outside the range the pace tables are built for." : ""}</div>`
        : `<div class="xsmall accent" style="margin-top:10px">${esc(t("card.paces.none"))}</div>`}
    </div>
  </div>`;
}

function maxCard(exercise, m, est){
  const editing = STATE.editingLift === exercise;
  if(!m && est && !editing) return `<div class="card max-card">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:4px">
      <div class="xsmall muted" style="text-transform:uppercase;line-height:1.2">${esc(nameOf(exercise))}</div>
      <button class="edit-lift-btn iconhit" data-lift="${esc(exercise)}" aria-label="Edit ${esc(nameOf(exercise))} max">${iconSpan('pencil',13,'#8B8F96')}</button>
    </div>
    <div class="small muted" style="margin-top:6px">${esc(t("lifts.none"))}</div>
    <div class="xsmall accent" style="margin-top:2px">${esc(est.from ? t("lifts.src.ratio", { kg: est.kg, original: nameOf(est.from) }) : t("lifts.src.estimate"))}</div>
    ${liftErrorLine(exercise)}
  </div>`;
  return `<div class="card max-card">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:4px">
      <div class="xsmall muted" style="text-transform:uppercase;line-height:1.2">${esc(nameOf(exercise))}</div>
      <button class="edit-lift-btn iconhit" data-lift="${esc(exercise)}" aria-label="Edit ${esc(nameOf(exercise))} max">${iconSpan('pencil',13,'#8B8F96')}</button>
    </div>
    ${editing
      ? `<input inputmode="decimal" class="lift-edit-input tab-num numfield" data-lift="${esc(exercise)}" value="${esc(m ? m.kg : '')}" style="margin-top:4px;font-size:18px;font-weight:600;color:${ACCENT}"/>`
      : m ? `<div class="disp tab-num ${m.estimate ? '' : 'accent'}" style="font-size:24px;font-weight:600;margin-top:2px;${m.estimate ? 'color:#C7CAD1' : ''}">${esc(m.kg)} <span class="small muted">kg</span></div>`
          : `<div class="small muted" style="margin-top:6px">${esc(t("lifts.none"))}</div>`}
    <div class="xsmall ${m && m.estimate ? 'accent' : 'muted'}" style="margin-top:2px">${esc(m ? sourceLine(m) : "")}</div>
    ${m && addedLoad(exercise) ? addedLoadLine(m) : ''}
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

// One exercise with its last log and best set.
function exRow(item, sum){
  const added = item.exercise && addedLoad(item.exercise);
  const best = sum && sum.best ? setText(sum.best, { added }) : "";
  return `<div class="card ex-row">
    <div class="small ex-name">${esc(item.name)}</div>
    ${item.plan ? `<div class="xsmall muted ex-plan">${esc(item.plan)}</div>` : ''}
    ${sum ? `<div class="xsmall tab-num ex-last">${esc(t("lifts.last", { date: fmtDate(sum.last.date), text: sum.lastText }))}</div>`
          : `<div class="xsmall muted ex-last">${esc(t("lifts.never"))}</div>`}
    ${best ? `<div class="xsmall tab-num good ex-best">${esc(t("lifts.best", { text: best }))}</div>` : ''}
  </div>`;
}

const SET_LOGS = ["strength", "accessory"];
const isOpen = (key, dflt) => STATE.open[key] == null ? dflt : STATE.open[key] !== false;
const countLine = (n, m, other = "") => n && m ? t(`lifts.sec.countOther${other}`, { n, m }) : n ? t("lifts.sec.count", { n }) : m ? t(`lifts.sec.onlyOther${other}`, { m }) : t("lifts.sec.none");
const subhead = text => `<div class="xsmall muted ex-sub">${esc(text)}</div>`;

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

function setGroup(plan, others){
  const rows = list => list.map(it => exRow(it, exerciseSummary(STATE.logs, { exercise: it.exercise, types: SET_LOGS }))).join('');
  return rows(plan) + (others.length ? subhead(t("lifts.doneBefore")) + rows(others) : '');
}
function namedGroup(plan, others, types){
  const rows = list => list.map(it => exRow(it, exerciseSummary(STATE.logs, { name: it.name, types }))).join('');
  return rows(plan) + (others.length ? subhead(t("lifts.doneBefore")) + rows(others) : '');
}

export function renderLifts(){
  const tms = maxes();
  const inPlan = planLifts();
  const parts = planParts();
  const other = Object.keys(tms).filter(k => !inPlan.includes(k)).sort((a, b) => nameOf(a).localeCompare(nameOf(b)));

  // ----- Main lifts: maxes, then bodyweight lifts in the plan -----
  const grid = (title, list) => list.length ? `<div class="max-group">${title ? subhead(title) : ''}
    <div class="grid2">${list.map(k => maxCard(k, tms[k], (inPlan.estimates || {})[k])).join('')}</div></div>` : '';
  const estNote = Object.values(tms).some(m => m.estimate) || inPlan.some(k => !tms[k] && inPlan.estimates[k]) ? `<p class="xsmall muted" style="margin:0 0 8px">${esc(t("lifts.estimates"))}</p>` : '';
  const bwLifts = parts.bwLift.filter(it => it.exercise && !tms[it.exercise]);
  const mainOther = otherSetExercises(["strength"], [...inPlan, ...other, ...bwLifts.map(it => it.exercise), ...parts.accessory.map(it => it.exercise)]);
  const mainBody = `<p class="xsmall muted" style="margin:0 0 8px">${esc(t("lifts.help"))}</p>${estNote}`
    + grid(inPlan.length && other.length ? t("lifts.inPlan") : "", inPlan) + grid(t("lifts.other"), other)
    + (bwLifts.length || mainOther.length ? setGroup(bwLifts, mainOther) : '');
  let html = section("lifts:main", esc(t("lifts.sec.main")), esc(countLine(inPlan.length + bwLifts.length, other.length + mainOther.length, "Main")), mainBody, isOpen("lifts:main", true));

  // ----- Accessories -----
  const accPlan = parts.accessory.filter(it => it.exercise);
  const accOther = otherSetExercises(["accessory"], [...accPlan.map(it => it.exercise), ...inPlan, ...other, ...bwLifts.map(it => it.exercise)]);
  html += section("lifts:acc", esc(t("lifts.sec.acc")), esc(countLine(accPlan.length, accOther.length)),
    accPlan.length || accOther.length ? setGroup(accPlan, accOther) : `<div class="xsmall muted">${esc(t("lifts.empty.acc"))}</div>`, isOpen("lifts:acc", false));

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
      : running ? '' : `<div class="xsmall muted">${esc(t("lifts.empty.cardio"))}</div>`), isOpen("lifts:cardio", false));

  // PR history: records from the logs, then the old app's list.
  const prs = G.personalRecords(STATE.logs).slice().reverse();
  const legacy = (STATE.legacyPrs || []).slice().sort((a, b) => (a.date < b.date ? 1 : -1));
  html += `<div class="pr-history" style="margin-top:20px"><div class="disp" style="font-size:17px;font-weight:600;text-transform:uppercase;display:flex;align-items:center;gap:6px;margin-bottom:8px">
    ${iconSpan('trend',16,GOOD)} ${esc(t("prs.title"))}</div>`;
  if(!prs.length && !legacy.length){
    html += `<div class="card small muted">${esc(t("prs.empty"))}</div>`;
  } else {
    prs.slice(0, 15).forEach(pr => {
      const log = STATE.logs.find(l => l.id === pr.logId);
      const recs = pr.records.map(r => r.kind === "e1rm" ? `est. 1RM ${r.value} kg` : `${r.reps}-rep best ${r.value} kg`).join(" · ");
      html += `<div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:12px">
        <div style="min-width:0"><div class="small" style="font-weight:500">${esc(nameOf(pr.exercise))}</div><div class="xsmall muted">${esc(fmtDate(pr.date))}${log && log.isTest ? " · test" : ""}</div></div>
        <div class="xsmall tab-num good" style="text-align:right">${esc(recs)}</div></div>`;
    });
    if(legacy.length){
      html += `<div class="xsmall muted" style="text-transform:uppercase;margin:14px 0 8px">Before the upgrade</div>`;
      legacy.slice(0, 15).forEach(pr => {
        html += `<div class="card" style="display:flex;justify-content:space-between;align-items:center;padding:12px">
          <div><div class="small" style="font-weight:500">${esc(legacyName(pr))}${pr.estimated ? ` <span class="xsmall muted">est</span>` : ''}</div><div class="xsmall muted">${esc(fmtDate(pr.date))}</div></div>
          <div style="text-align:right"><div class="disp tab-num good" style="font-weight:600">est. ${esc(pr.estOneRM ?? "-")} kg</div>
          ${pr.weight != null && pr.reps != null ? `<div class="xsmall muted tab-num">${esc(pr.weight)}kg x ${esc(pr.reps)}</div>` : ''}</div></div>`;
      });
    }
  }
  return html + `</div>`;
}

export function attachLiftsHandlers(){
  wireNumFields();
  document.querySelectorAll('[data-section^="lifts:"]').forEach(h => {
    h.onclick = () => { const k = h.dataset.section; STATE.open[k] = !h.parentElement.querySelector('.section-body'); renderMain(); };
  });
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

