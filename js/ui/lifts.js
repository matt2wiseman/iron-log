// Lifts tab: running paces, current maxes, accessory estimates and PRs.

import { STATE, renderMain, activeProgram, paces, saveSettings, persistOneRMs, runGoal, goal10kSec } from "../state.js";
import { BLOCKS, LIFT_LABELS, LIFT_GROUPS } from "../engine/data.js";
import { accessoryMaxKeys, accessoryLabel } from "../engine/loads.js";
import { fmtTime, fmtPace, paceText, parseTime } from "../engine/paces.js";
import { ACCENT, GOOD, esc, fmtDate, iconSpan } from "./html.js";
import { wireNumFields } from "./components.js";
import { checkOneRM } from "../engine/inputs.js";
import { t } from "./strings.js";
import { goalDistanceLabel, openSettingsRow } from "./settings.js";

// The last rejected max, shown under that lift until the next edit.
let liftError = null;

function update1RM(lift, value){
  const r = checkOneRM(value);
  if(r.error){ liftError = { lift, message: `Not saved: ${r.error}.` }; return; }
  liftError = null;
  if(r.value !== (STATE.oneRMs[lift] || 0)) persistOneRMs({ ...STATE.oneRMs, [lift]: r.value });
}
const liftErrorLine = k => liftError && liftError.lift === k ? `<div class="xsmall accent" role="alert" style="margin-top:4px">${esc(liftError.message)}</div>` : '';

function renderRunning(){
  const prog = activeProgram();
  const hasRuns = Object.values(prog.lifts || {}).some(l => (BLOCKS[l.block]||{}).type === "run");
  if(!hasRuns && !STATE.run10k) return '';
  const p = paces();
  // The pace code still works from a 10k; a 5k or half goal is converted.
  const goal = goal10kSec();
  const g = runGoal();
  return `<div style="margin-bottom:20px">
    <div class="xsmall muted" style="text-transform:uppercase;margin-bottom:8px">Running</div>
    <div class="card">
      <div class="grid2">
        <div><div class="lbl">Current 10k</div>
          <input type="text" inputmode="numeric" id="run10k-input" class="tab-num" value="${esc(STATE.run10k ? fmtTime(STATE.run10k) : '')}" placeholder="e.g. 49:30" style="font-size:18px;font-weight:600;color:${ACCENT}"/></div>
        <div><div class="lbl">Goal</div><div class="disp tab-num" style="font-size:22px;font-weight:600;margin-top:4px">${fmtTime(g.timeSec)}</div>
          <div class="xsmall muted">${fmtPace(g.timeSec/(g.distanceM/1000))}</div></div>
      </div>
      <div class="goal-line">
        <span class="small tab-num">${esc(t("lifts.goal", { distance: goalDistanceLabel(g.distanceM), time: fmtTime(g.timeSec) }))}</span>
        <button class="linkbtn" id="run-goal-edit">${esc(t("common.edit"))}</button>
      </div>
      ${p ? `<div class="xsmall muted" style="margin-top:10px;line-height:1.6">Training paces: Easy ${paceText("E",p)} &middot; Tempo ${paceText("T",p)} &middot; Interval ${paceText("I",p)}${STATE.run10k > goal ? `<br>${fmtTime(STATE.run10k - goal)} to go${g.distanceM !== 10000 ? " (as a 10k)" : ""}.` : `<br>Goal reached.`}</div>`
          : `<div class="xsmall accent" style="margin-top:10px">Enter a recent 10k time (a 5k time x 2.1 works as an estimate) to set your paces.</div>`}
      <div class="xsmall muted" style="margin-top:6px">Updates automatically when you log a 10k time trial.</div>
      <div class="xsmall accent" id="run10k-error" style="margin-top:4px"></div>
    </div>
  </div>`;
}

export function renderLifts(){
  let html = `<div style="margin-bottom:16px">
    <div class="disp" style="font-size:24px;text-transform:uppercase;font-weight:600">Current 1RMs</div>
    <p class="xsmall muted" style="margin-top:4px">Tap the pencil to set or correct a max. Beating one on Today updates it automatically.</p></div>`;
  html = renderRunning() + html;
  LIFT_GROUPS.forEach(group=>{
    html += `<div style="margin-bottom:20px"><div class="xsmall muted" style="text-transform:uppercase;margin-bottom:8px">${group.title}</div><div class="grid2">`;
    group.lifts.forEach(k=>{
      const editing = STATE.editingLift === k;
      const v = STATE.oneRMs[k] || 0;
      html += `<div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <div class="xsmall muted" style="text-transform:uppercase">${LIFT_LABELS[k]}</div>
          <button class="edit-lift-btn" data-lift="${esc(k)}" style="background:none;border:none;cursor:pointer;padding:0">${iconSpan('pencil',13,'#8B8F96')}</button>
        </div>
        ${editing
          ? `<input inputmode="decimal" class="lift-edit-input tab-num numfield" data-lift="${esc(k)}" value="${esc(v)}" style="margin-top:4px;font-size:18px;font-weight:600;color:${ACCENT}"/>`
          : `<div class="disp tab-num accent" style="font-size:24px;font-weight:600;margin-top:2px">${esc(v)} <span class="small muted">kg</span></div>`}
        ${liftErrorLine(k)}
      </div>`;
    });
    html += `</div></div>`;
  });
  const accKeys = accessoryMaxKeys(STATE.oneRMs, STATE.prs);
  if(accKeys.length){
    html += `<div style="margin-bottom:20px">
      <div class="xsmall muted" style="text-transform:uppercase;margin-bottom:4px">Accessory Estimates</div>
      <p class="xsmall muted" style="margin-bottom:8px;line-height:1.4">Calculated from your logged sets, not tested directly. Estimates from high-rep work are rough - treat them as a progress signal, not a true max. These never drive prescribed loads.</p>
      <div class="grid2">`;
    accKeys.forEach(k=>{
      const editing = STATE.editingLift === k;
      const v = STATE.oneRMs[k] || 0;
      html += `<div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:4px">
          <div class="xsmall muted" style="text-transform:uppercase;line-height:1.2">${esc(accessoryLabel(k, STATE.prs, STATE.logs))}</div>
          <button class="edit-lift-btn" data-lift="${esc(k)}" style="background:none;border:none;cursor:pointer;padding:0">${iconSpan('pencil',13,'#8B8F96')}</button>
        </div>
        ${editing
          ? `<input inputmode="decimal" class="lift-edit-input tab-num numfield" data-lift="${esc(k)}" value="${esc(v)}" style="margin-top:4px;font-size:18px;font-weight:600;color:${ACCENT}"/>`
          : `<div class="disp tab-num" style="font-size:22px;font-weight:600;margin-top:2px;color:#C7CAD1">${esc(v)} <span class="small muted">kg</span></div>`}
        ${liftErrorLine(k)}
      </div>`;
    });
    html += `</div></div>`;
  }

  html += `<div><div class="disp" style="font-size:17px;font-weight:600;text-transform:uppercase;display:flex;align-items:center;gap:6px;margin-bottom:8px">
    ${iconSpan('trend',16,GOOD)} PR History</div>`;
  if(!STATE.prs.length){
    html += `<div class="card small muted">No PRs yet - beat a rep target on Today to set one.</div>`;
  } else {
    STATE.prs.slice(0,15).forEach(pr=>{
      html += `<div class="card" style="display:flex;justify-content:space-between;align-items:center;padding:12px">
        <div><div class="small" style="font-weight:500">${esc(LIFT_LABELS[pr.lift] || accessoryLabel(pr.lift, STATE.prs, STATE.logs))}${pr.estimated?` <span class="xsmall muted">est</span>`:''}</div><div class="xsmall muted">${fmtDate(pr.date)}</div></div>
        <div style="text-align:right"><div class="disp tab-num good" style="font-weight:600">est. ${esc(pr.estOneRM ?? "-")} kg</div>
        ${pr.weight != null && pr.reps != null ? `<div class="xsmall muted tab-num">${esc(pr.weight)}kg x ${esc(pr.reps)}</div>` : ''}</div></div>`;
    });
  }
  return html + `</div>`;
}

export function attachLiftsHandlers(){
  wireNumFields();
  const ge = document.getElementById('run-goal-edit');
  if(ge) ge.onclick = () => openSettingsRow('runGoal');
  const r = document.getElementById('run10k-input');
  if(r){
    const commit = () => {
      const v = r.value.trim();
      if(!v){
        // Clearing the field clears the 10k, after a check; cancelling puts it back.
        if(STATE.run10k && confirm("Clear your current 10k time? Run paces are hidden until you enter a new one.")){
          STATE.run10k = null; saveSettings();
        }
        renderMain();
        return;
      }
      const sec = parseTime(v);
      // A 10k between 25 and 120 minutes is the only sane range to accept.
      if(!sec || sec < 25*60 || sec > 120*60){ document.getElementById('run10k-error').textContent = "Enter a 10k time like 49:30."; return; }
      STATE.run10k = sec; saveSettings(); renderMain();
    };
    r.onblur = commit;
    r.onkeydown = (e) => { if(e.key === 'Enter') r.blur(); };
  }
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
      if(open) update1RM(open.dataset.lift, open.value);
      STATE.editingLift = STATE.editingLift === btn.dataset.lift ? null : btn.dataset.lift;
      renderMain();
      document.querySelector('.lift-edit-input')?.focus();
    };
  });
  document.querySelectorAll('.lift-edit-input').forEach(input=>{
    const save = () => { update1RM(input.dataset.lift, input.value); STATE.editingLift=null; renderMain(); };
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
