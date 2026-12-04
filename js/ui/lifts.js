// Lifts tab: running paces and goal, training maxes and PR history - all
// derived from logs and program events (js/gen trainingMaxes,
// personalRecords, paces). Typing a max in records a tmSet event, so it
// stays derivable: a later test or training updates it, deleting that log
// brings it back.

import * as G from "../gen/index.js";
import { libId } from "../gen/migrate.js";
import { STATE, renderMain, maxes, weekPlan, currentPaces, runGoal, setMax } from "../state.js";
import { fmtTime, fmtPace } from "../engine/paces.js";
import { ACCENT, GOOD, esc, fmtDate, iconSpan } from "./html.js";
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

const hasRunning = () => weekPlan().some(d => d.sessions.some(x => x.parts.some(p => p.kind === "run")))
  || !!STATE.profile.runGoal || !!G.latestTimeTrial(STATE.logs);

function renderRunning(){
  if(!hasRunning()) return '';
  const p = currentPaces();
  const g = runGoal();
  return `<div style="margin-bottom:20px">
    <div class="xsmall muted" style="text-transform:uppercase;margin-bottom:8px">Running</div>
    <div class="card running-card">
      <div class="goal-line" style="margin-top:0">
        <span class="small tab-num">${esc(t("lifts.goal", { distance: goalDistanceLabel(g.distanceM), time: fmtTime(g.timeSec) }))} <span class="xsmall muted">(${esc(fmtPace(g.timeSec / (g.distanceM / 1000)))})</span></span>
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
      <button class="edit-lift-btn" data-lift="${esc(exercise)}" aria-label="Edit ${esc(nameOf(exercise))} max" style="background:none;border:none;cursor:pointer;padding:0">${iconSpan('pencil',13,'#8B8F96')}</button>
    </div>
    <div class="small muted" style="margin-top:6px">${esc(t("lifts.none"))}</div>
    <div class="xsmall accent" style="margin-top:2px">${esc(est.from ? t("lifts.src.ratio", { kg: est.kg, original: nameOf(est.from) }) : t("lifts.src.estimate"))}</div>
    ${liftErrorLine(exercise)}
  </div>`;
  return `<div class="card max-card">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:4px">
      <div class="xsmall muted" style="text-transform:uppercase;line-height:1.2">${esc(nameOf(exercise))}</div>
      <button class="edit-lift-btn" data-lift="${esc(exercise)}" aria-label="Edit ${esc(nameOf(exercise))} max" style="background:none;border:none;cursor:pointer;padding:0">${iconSpan('pencil',13,'#8B8F96')}</button>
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

export function renderLifts(){
  const tms = maxes();
  const inPlan = planLifts();
  const other = Object.keys(tms).filter(k => !inPlan.includes(k)).sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
  let html = renderRunning();
  html += `<div style="margin-bottom:16px">
    <div class="disp" style="font-size:24px;text-transform:uppercase;font-weight:600">${esc(t("lifts.title"))}</div>
    <p class="xsmall muted" style="margin-top:4px">${esc(t("lifts.help"))}</p>
    ${Object.values(tms).some(m => m.estimate) || inPlan.some(k => !tms[k] && inPlan.estimates[k]) ? `<p class="xsmall muted" style="margin-top:4px">${esc(t("lifts.estimates"))}</p>` : ''}</div>`;
  const group = (title, list) => list.length ? `<div style="margin-bottom:20px"><div class="xsmall muted" style="text-transform:uppercase;margin-bottom:8px">${esc(title)}</div>
    <div class="grid2">${list.map(k => maxCard(k, tms[k], (inPlan.estimates || {})[k])).join('')}</div></div>` : '';
  html += group(t("lifts.inPlan"), inPlan) + group(t("lifts.other"), other);

  // PR history: records from the logs, then the old app's list.
  const prs = G.personalRecords(STATE.logs).slice().reverse();
  const legacy = (STATE.legacyPrs || []).slice().sort((a, b) => (a.date < b.date ? 1 : -1));
  html += `<div class="pr-history"><div class="disp" style="font-size:17px;font-weight:600;text-transform:uppercase;display:flex;align-items:center;gap:6px;margin-bottom:8px">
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

