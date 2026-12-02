// Exercise cards on the Today tab: strength, accessory, run, skill and
// conditioning. Each returns an HTML string; handlers live in today.js.
// Every rendered exercise is kept in CARDS by id, so handlers look it up
// instead of parsing JSON out of an attribute.

import { STATE, now, paces, setTicksFor } from "../state.js";
import { recommendedWeight } from "../engine/loads.js";
import { isThisTrainingWeek } from "../engine/dates.js";
import { logLine } from "../engine/copytext.js";
import { fmtTime, fillPaces, paceText, PACE_NAMES } from "../engine/paces.js";
import { ACCENT, GOOD, esc, fmtDate, iconSpan, numInput } from "./html.js";
import { roleChip, prescriptionLine, rirLine, blockBadge } from "./prescription.js";

export const CARDS = new Map();
const register = ex => { CARDS.set(ex.id, ex); };

// Values typed into a card but not yet logged survive re-renders (logging
// another card, switching day, opening a section) until this card is logged
// or the calendar day changes. See saveDraft in today.js.
const draftFor = id => (STATE.drafts && STATE.drafts[id]) || {};

// Small progress line so a part-finished lift is obvious at a glance. Always
// rendered (blank at zero) so the tick handler has an element to update.
export function tickProgress(exId, count){
  const done = setTicksFor(exId, count).filter(Boolean).length;
  const all = done === count && count > 0;
  return `<div class="xsmall tick-progress" style="margin-top:10px;color:${all?GOOD:'#8B8F96'}">${done?`${done}/${count} sets ticked${all?' - ready to log':''}`:''}</div>`;
}

export function setRows(ex, prefill, showWeight){
  const ticks = setTicksFor(ex.id, ex.sets);
  const unitLbl = ex.repUnit === "m" ? "Metres" : ex.repUnit === "s" ? "Seconds" : "Reps";
  let rows = `<div class="setrow head"><div></div><div></div>
    <div class="lbl">${unitLbl}${ex.perSide ? " /side" : ""}</div>${showWeight?`<div class="lbl">Weight kg</div>`:`<div class="lbl">&nbsp;</div>`}</div>`;
  for(let i=0;i<ex.sets;i++){
    const p = prefill[i] || {};
    rows += `<div class="setrow ${ticks[i]?'ticked':''}" data-set="${i}">
      <input type="checkbox" class="settick" data-tickidx="${i}" ${ticks[i]?'checked':''} aria-label="Set ${i+1} done"/>
      <div class="setno">${i+1}</div>
      ${numInput('f-reps', p.reps ?? ex.reps, '')}
      ${showWeight ? numInput('f-weight', p.weight ?? '', '-') : `<div class="xsmall muted" style="text-align:center">bodyweight</div>`}
    </div>`;
  }
  return rows;
}

// "Last time" matches on the MOVEMENT, so switching program keeps showing what
// you last did on that lift. "Logged this week" and edit/delete stay keyed to
// the exercise id, so they only ever act on this program's own entry.
// "Last time" prefers this exact session (so a light day compares with the
// last light day, not Monday's heavy sets), then falls back to the same
// MOVEMENT anywhere - which is what carries history across programs.
export function lastEntryFor(ex){
  const id = typeof ex === "string" ? ex : ex.id;
  const mv = typeof ex === "string" ? null : ex.movement;
  const byDate = (a,b)=> new Date(b.date) - new Date(a.date);
  const same = STATE.logs.filter(l => l.exerciseId === id).sort(byDate)[0];
  if(same || !mv) return same;
  return STATE.logs.filter(l => l.movement === mv && !l.isTest).sort(byDate)[0];
}
export function loggedThisWeek(exId){
  return STATE.logs.find(l=>l.exerciseId===exId && isThisTrainingWeek(l.date, now()));
}

export function strengthCard(ex){
  register(ex);
  const rec = recommendedWeight(ex, STATE.oneRMs, STATE.logs);
  const already = loggedThisWeek(ex.id);
  const last = already ? null : lastEntryFor(ex);
  // When already logged, the rows show what was actually recorded so it can
  // be corrected in place; otherwise they show the prescription.
  const draft = draftFor(ex.id);
  const base = already && already.setDetails && already.setDetails.length
    ? already.setDetails
    : Array.from({length:ex.sets}, () => ({ reps: ex.reps, weight: rec ? rec : '' }));
  const prefill = draft.rows || base;
  const rowCount = draft.rows ? draft.rows.length : already ? base.length : ex.sets;
  return `<div class="card ${ex.isTest?'test':''}" data-card="${esc(ex.id)}" data-extype="strength"
      ${already?`data-logid="${esc(already.id)}"`:''}>
    <div style="display:flex;justify-content:space-between;align-items:flex-start">
      <div>
        <div class="disp" style="font-size:16px;font-weight:600">${esc(ex.name)}${roleChip(ex.role)}</div>
        <div class="xsmall muted" style="margin-top:2px">${esc(prescriptionLine(ex, rec))}</div>
        ${ex.style ? `<div class="xsmall" style="margin-top:4px;color:#d6d3d1">${esc(ex.style)}</div>` : ''}
        ${rirLine(ex)}
        ${blockBadge(ex)}
      </div>
      <span style="display:${already?'inline-flex':'none'}">${iconSpan('check',18,GOOD)}</span>
    </div>
    ${last ? `<div class="card sub" style="margin-top:10px"><div class="lbl">Last time</div>
      <div class="small" style="color:#d6d3d1;margin-top:2px">${esc(logLine(last))}</div></div>`:''}
    ${already ? `<div class="xsmall good" style="margin-top:10px">Logged ${fmtDate(already.date)}${already.editedAt?' (edited)':''} - adjust below to correct it</div>`:tickProgress(ex.id, rowCount)}
    <div style="margin-top:12px">${setRows({...ex, sets:rowCount}, prefill, true)}</div>
    <div class="xsmall accent form-error" role="alert"></div>
    ${already
      ? `<div class="flex-gap">
           <button class="btn btn-primary update-sets-btn" style="flex:1">Update</button>
           <button class="btn btn-ghost delete-log-btn" style="flex:0 0 46px;padding:10px 0">${iconSpan('trash',14,'#8B8F96')}</button>
         </div>`
      : `<button class="btn btn-primary log-sets-btn">${ex.isTest ? 'Log Test' : 'Log Sets'}</button>`}
  </div>`;
}

export function accessoryCard(ex){
  register(ex);
  const already = loggedThisWeek(ex.id);
  const last = already ? null : lastEntryFor(ex);
  // Programmed accessories declare bodyweight explicitly. Guessing from the
  // name is only for pasted WODs - it mislabelled "Chest-supported Row".
  const showWeight = !ex.bodyweight;
  const lastSets = last && last.setDetails ? last.setDetails : [];
  const draft = draftFor(ex.id);
  const base = already && already.setDetails && already.setDetails.length
    ? already.setDetails
    : Array.from({length:ex.sets}, (_,i) => ({
        reps: lastSets[i]?.reps ?? ex.reps,
        weight: lastSets[i]?.weight ?? (lastSets[0]?.weight ?? ''),
      }));
  const prefill = draft.rows || base;
  const rowCount = draft.rows ? draft.rows.length : already ? base.length : ex.sets;
  const unit = ex.repUnit || "";
  return `<div class="card" data-card="${esc(ex.id)}" data-extype="accessory"
      ${already?`data-logid="${esc(already.id)}"`:''}>
    <div style="display:flex;justify-content:space-between;align-items:flex-start">
      <div>
        <div class="disp" style="font-size:16px;font-weight:600">${esc(ex.name)}</div>
        <div class="xsmall muted" style="margin-top:2px">Suggested ${ex.sets} x ${ex.reps}${unit === "s" ? " sec" : unit}${ex.perSide ? " each side" : ""}</div>
        <div class="small muted" style="margin-top:2px">${esc(ex.detail)}</div>
      </div>
      <span style="display:${already?'inline-flex':'none'}">${iconSpan('check',18,GOOD)}</span>
    </div>
    ${last ? `<div class="card sub" style="margin-top:10px"><div class="lbl">Last time</div>
      <div class="small" style="color:#d6d3d1;margin-top:2px">${esc(logLine(last))}</div></div>`:''}
    ${already ? `<div class="xsmall good" style="margin-top:10px">Logged ${fmtDate(already.date)}${already.editedAt?' (edited)':''} - adjust below to correct it</div>`:tickProgress(ex.id, rowCount)}
    <div style="margin-top:12px">${setRows({...ex, sets:rowCount}, prefill, showWeight)}</div>
    <div class="xsmall accent form-error" role="alert"></div>
    ${already
      ? `<div class="flex-gap">
           <button class="btn btn-primary update-sets-btn" style="flex:1">Update</button>
           <button class="btn btn-ghost delete-log-btn" style="flex:0 0 46px;padding:10px 0">${iconSpan('trash',14,'#8B8F96')}</button>
         </div>`
      : `<button class="btn btn-primary log-sets-btn">Log Sets</button>`}
  </div>`;
}

export function runCard(ex){
  register(ex);
  const already = loggedThisWeek(ex.id);
  const last = already ? null : lastEntryFor(ex);
  const p = paces();
  const keys = Array.from(new Set((ex.prescription.match(/\{([ITEG])\}/g) || []).map(t => t[1])));
  const paceLine = keys.map(k => `${PACE_NAMES[k]} ${paceText(k, p)}`).join(" &middot; ");
  const draft = draftFor(ex.id);
  const kmVal = draft.km ?? (already ? already.km : (ex.isTest ? (ex.testKm || 10) : ""));
  const timeVal = draft.time ?? (already ? fmtTime(already.sec) : "");
  const notesVal = draft.notes ?? (already ? already.notes || '' : '');
  return `<div class="card ${ex.isTest?'test':''}" data-card="${esc(ex.id)}" data-extype="run"
      ${already?`data-logid="${esc(already.id)}"`:''}>
    <div style="display:flex;justify-content:space-between;align-items:flex-start">
      <div>
        <div class="disp" style="font-size:16px;font-weight:600">${esc(ex.isTest ? "10k Time Trial" : ex.name)}${roleChip(ex.isTest ? "test" : ex.role === "light" ? "light" : "run")}</div>
        <div class="small" style="margin-top:4px;color:#d6d3d1;line-height:1.45">${esc(fillPaces(ex.prescription, p))}</div>
        ${p ? (ex.isTest ? '' : `<div class="xsmall muted" style="margin-top:4px">${paceLine}</div>`)
            : `<div class="xsmall accent" style="margin-top:4px">Set your current 10k time in Lifts to get exact paces.</div>`}
        <div class="xsmall" style="text-transform:uppercase;letter-spacing:0.03em;color:#8B8F96;margin-top:4px">Week ${ex.weekInBlock}/${ex.totalWeeks} - ${esc(ex.blockLabel)}${ex.isTest?' - Test Day':''}</div>
      </div>
      <span style="display:${already?'inline-flex':'none'}">${iconSpan('check',18,GOOD)}</span>
    </div>
    ${last ? `<div class="card sub" style="margin-top:10px"><div class="lbl">Last time</div>
      <div class="small" style="color:#d6d3d1;margin-top:2px">${esc(last.result)}</div></div>`:''}
    ${already ? `<div class="xsmall good" style="margin-top:10px">Logged ${fmtDate(already.date)}${already.editedAt?' (edited)':''} - adjust below to correct it</div>`:''}
    <div class="grid2" style="margin-top:12px;gap:8px">
      <div><div class="lbl">Distance km</div>${numInput('f-km', kmVal, 'e.g. 8.2')}</div>
      <div><div class="lbl">Time (mm:ss)</div><input type="text" inputmode="numeric" class="f-time tab-num" value="${esc(timeVal)}" placeholder="e.g. 42:30"/></div>
    </div>
    <input type="text" class="f-notes" style="margin-top:8px" placeholder="Notes (optional) - splits, how it felt" value="${esc(notesVal)}"/>
    <div class="xsmall accent run-error" style="margin-top:6px"></div>
    ${already
      ? `<div class="flex-gap" style="margin-top:8px">
           <button class="btn btn-primary update-run-btn" style="flex:1">Update</button>
           <button class="btn btn-ghost delete-log-btn" style="flex:0 0 46px;padding:10px 0">${iconSpan('trash',14,'#8B8F96')}</button>
         </div>`
      : `<button class="btn btn-primary log-run-btn" style="margin-top:8px">${ex.isTest ? 'Log Time Trial' : 'Log Run'}</button>`}
  </div>`;
}

export function skillCard(ex){
  register(ex);
  const already = loggedThisWeek(ex.id);
  const last = already ? null : lastEntryFor(ex);
  return `<div class="card ${ex.isTest?'test':''}" data-card="${esc(ex.id)}" data-extype="skill"
      ${already?`data-logid="${esc(already.id)}"`:''}>
    <div class="disp" style="font-size:16px;font-weight:600">${esc(ex.name)}</div>
    <div class="small muted" style="margin-top:4px">${esc(ex.prescription)}</div>
    ${blockBadge(ex)}
    ${last ? `<div class="card sub" style="margin-top:10px"><div class="lbl">Last logged</div>
      <div class="small" style="color:#d6d3d1;margin-top:2px">${esc(last.result)}</div></div>`:''}
    ${already ? `<div class="xsmall good" style="margin-top:10px">Logged ${fmtDate(already.date)}${already.editedAt?' (edited)':''}</div>`:''}
    <input type="text" class="result-input" style="margin-top:12px"
      value="${esc(draftFor(ex.id).result ?? (already ? already.result : ''))}" placeholder="${ex.isTest?'Max unbroken reps':'Reps / sets / notes'}"/>
    <div class="xsmall accent form-error" role="alert"></div>
    ${already
      ? `<div class="flex-gap" style="margin-top:12px">
           <button class="btn btn-primary update-text-btn" style="flex:1">Update</button>
           <button class="btn btn-ghost delete-log-btn" style="flex:0 0 46px;padding:10px 0">${iconSpan('trash',14,'#8B8F96')}</button>
         </div>`
      : `<button class="btn btn-primary log-text-btn" style="margin-top:12px">${ex.isTest?'Log Test Result':'Log Session'}</button>`}
  </div>`;
}

export function conditioningCard(ex){
  register(ex);
  const already = loggedThisWeek(ex.id);
  const last = already ? null : lastEntryFor(ex);
  return `<div class="card" data-card="${esc(ex.id)}" data-extype="conditioning"
      ${already?`data-logid="${esc(already.id)}"`:''}>
    <div class="disp" style="font-size:16px;font-weight:600">${esc(ex.name)}</div>
    <div class="small muted" style="margin-top:4px">${esc(ex.detail)}</div>
    ${ex.cap ? `<div class="xsmall accent" style="margin-top:4px">${esc(ex.cap)}</div>`:''}
    ${last ? `<div class="card sub" style="margin-top:10px"><div class="lbl">Last result</div>
      <div class="small" style="color:#d6d3d1;margin-top:2px">${esc(last.result)}</div></div>`:''}
    ${already ? `<div class="xsmall good" style="margin-top:10px">Logged ${fmtDate(already.date)}${already.editedAt?' (edited)':''}</div>`:''}
    <input type="text" class="result-input" style="margin-top:12px"
      value="${esc(draftFor(ex.id).result ?? (already ? already.result : ''))}" placeholder="Time, rounds, or notes"/>
    <div class="xsmall accent form-error" role="alert"></div>
    ${already
      ? `<div class="flex-gap" style="margin-top:12px">
           <button class="btn btn-primary update-text-btn" style="flex:1">Update</button>
           <button class="btn btn-ghost delete-log-btn" style="flex:0 0 46px;padding:10px 0">${iconSpan('trash',14,'#8B8F96')}</button>
         </div>`
      : `<button class="btn btn-primary log-text-btn" style="margin-top:12px">Log Result</button>`}
  </div>`;
}
