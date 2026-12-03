// Program tab: this week's layout from the program engine (read-only), the
// block position with "change week", the program picker and block length.
//
// TODO(part B): the day editor (move/swap days, §3.3), exercise swaps (§3.4,
// §4), level and days-per-week changes with previewPlanChange (§3.5), and
// the onboarding / upgrade screens (meta.setupPending) belong here.

import * as G from "../gen/index.js";
import { STATE, renderMain, activeKey, activeProgram, settingsFor, weekPlan, position, thisWeekId,
         switchProgram, setWeek, changePlan } from "../state.js";
import { DAY_ORDER } from "../engine/dates.js";
import { PROGRAM_KEYS, programDef } from "../programs.js";
import { ACCENT, esc } from "./html.js";
import { roleChip, cardRole } from "./prescription.js";
import { renderDayNotes, attachDayNotes } from "./day-notes.js";

const TIER_LABEL = { beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced", elite: "Elite" };
const MIN_BLOCK = 4, MAX_BLOCK = 12;

export function renderProgram(){
  const prog = activeProgram();
  const s = settingsFor();
  const pos = position();
  let html = `<div class="disp" style="font-size:24px;text-transform:uppercase;font-weight:600;margin-bottom:4px">${esc(prog.name)}</div>
  <p class="xsmall muted" style="margin-bottom:12px;line-height:1.45">${esc(TIER_LABEL[s.tier] || s.tier)} · ${esc(s.daysPerWeek)} days a week · ${esc(prog.blurb || "")} Weeks roll over Sunday 11pm.</p>`;

  html += renderWeekControl(pos);

  weekPlan().forEach((day, i) => {
    const name = DAY_ORDER[i];
    const tag = day.rest ? "Rest" : day.sessions.map(x => x.label).join(" + ");
    const isToday = day.date === G.planDateKey(new Date());
    html += `<div class="card program-day" ${isToday ? `style="border:1px solid #3A3D44"` : ''}>
      <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px">
        <div class="disp" style="font-size:15px;font-weight:600;text-transform:uppercase">${esc(name)}</div>
        <div class="xsmall accent" style="text-align:right">${esc(tag)}</div>
      </div>`;
    const bouts = new Set(day.sessions.map(x => x.boutVisit));
    day.sessions.forEach(x => {
      if(day.sessions.length > 1) html += `<div class="xsmall muted" style="margin-top:8px;text-transform:uppercase">${bouts.size > 1 ? (x.boutVisit === 1 ? "AM · " : "PM · ") : ""}${esc(x.label)}</div>`;
      x.parts.forEach(p => {
        const rx = p.prescription || {};
        if(p.kind === "note"){ html += `<div class="xsmall muted" style="margin-top:4px">${esc(rx.text || "")}</div>`; return; }
        html += `<div class="card sub" style="margin-top:6px;display:flex;justify-content:space-between;align-items:center;gap:8px">
          <div class="small" style="font-weight:500;min-width:0">${esc(p.name)}${roleChip(cardRole(p))}</div>
          <div class="xsmall muted tab-num" style="text-align:right;max-width:55%">${esc(rx.text || "")}</div>
        </div>`;
      });
    });
    if(day.rest) html += `<div class="small muted" style="font-style:italic;margin-top:6px">Rest</div>`;
    html += renderDayNotes(name, "program", !day.rest);
    html += `</div>`;
  });

  html += renderProgramPicker();
  return html;
}

function weekPills(lift, current, total, layout){
  let h = `<div class="pill-row" style="margin:6px -16px 0;padding-bottom:2px">`;
  for(let n = 1; n <= total; n++){
    const type = layout && layout[n - 1];
    const label = type === "X" ? `${n} test` : type === "D" ? `${n} deload` : `${n}`;
    h += `<button class="pill ${n === current ? 'active' : ''}" data-setweek="${n}" data-lift="${esc(lift || "")}" style="padding:5px 11px">${label}</button>`;
  }
  return h + `</div>`;
}

function renderWeekControl(pos){
  if(!pos) return '';
  if(!pos.staggered){
    const w = pos.weekIndex + 1, total = pos.blockWeeks;
    const label = G.WEEK_LABEL[pos.weekType] && pos.weekType !== "W" ? ` · ${G.WEEK_LABEL[pos.weekType].toLowerCase()}` : "";
    const testIn = pos.layout ? pos.layout.indexOf("X") - pos.weekIndex : -1;
    return `<div class="card sub" id="week-control" style="margin-bottom:12px;scroll-margin-top:12px">
      <div class="small" style="font-weight:500">Week ${w} of ${total}${label}${pos.overdue ? ' · test overdue' : ''}</div>
      <div class="xsmall muted" style="margin-top:3px">${pos.weekType === "X" ? 'Maxes this week.' : testIn > 0 ? `Test week in ${testIn} week${testIn === 1 ? '' : 's'}.` : ''}
        Missed a week? Tap the week you want to be on.</div>
      ${weekPills(null, w, total, pos.layout)}
    </div>`;
  }
  let h = `<div class="card sub" id="week-control" style="margin-bottom:12px;scroll-margin-top:12px">
    <div class="small" style="font-weight:500">Block weeks</div>
    <div class="xsmall muted" style="margin-top:3px">Each lift runs its own block. Missed a week? Tap the week each lift should be on.</div>`;
  const names = liftNames();
  Object.entries(pos.perLift || {}).forEach(([lift, lp]) => {
    h += `<div style="margin-top:10px"><div class="xsmall" style="color:#d6d3d1">${esc(names[lift] || lift)} - week ${lp.weekIndex + 1}/${lp.blockWeeks}${lp.overdue ? ' · test overdue' : lp.weekType === "X" ? ' · test' : ''}</div>
      ${weekPills(lift, lp.weekIndex + 1, lp.blockWeeks, lp.layout)}</div>`;
  });
  if((pos.testLifts || []).length > 1){
    h += `<div class="xsmall accent" style="margin-top:10px">Heads up: ${esc(pos.testLifts.map(l => names[l] || l).join(" and "))} test this week.</div>`;
  }
  return h + `</div>`;
}

function liftNames(){
  const out = {};
  for(const d of weekPlan()) for(const x of d.sessions) for(const p of x.parts) if(p.lift && !out[p.lift]) out[p.lift] = p.name;
  return out;
}

function renderProgramPicker(){
  const key = activeKey();
  const total = settingsFor().blockWeeks;
  let html = `<div id="plan-settings" style="margin-top:28px;border-top:1px solid #26292E;padding-top:20px;scroll-margin-top:12px">
    <div class="disp" style="font-size:17px;text-transform:uppercase;font-weight:600;margin-bottom:4px">Choose a Program</div>
    <p class="xsmall muted" style="margin-bottom:12px">Switching keeps every max and all logged history. Each program remembers where its blocks were up to.</p>`;
  PROGRAM_KEYS.forEach(k => {
    const p = programDef(k);
    const active = k === key;
    const s = settingsFor(k);
    html += `<div class="card" data-progpick="${esc(k)}" role="button" tabindex="0" style="cursor:pointer;${active ? `border:1px solid ${ACCENT}` : ''}">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
        <div style="flex:1;min-width:0">
          <div class="disp" style="font-size:15px;font-weight:600">${esc(p.name)}</div>
          <div class="xsmall muted" style="margin-top:3px">${esc(p.blurb || "")}</div>
          ${s.tier ? `<div class="xsmall muted" style="margin-top:5px">${esc(TIER_LABEL[s.tier] || s.tier)} · ${esc(s.daysPerWeek)} days a week</div>` : ''}
        </div>
        ${active ? `<span class="chip" style="background:${ACCENT};color:#121316">Active</span>` : ''}
      </div>
    </div>`;
  });
  html += `<div style="margin-top:18px">
    <div class="disp" style="font-size:15px;text-transform:uppercase;font-weight:600;margin-bottom:4px">Retest Every</div>
    <p class="xsmall muted" style="margin-bottom:10px">How long each block runs before its test week. Changes apply from next Monday; the prescriptions rescale to fit.</p>
    <div class="pill-row" style="margin-bottom:6px">`;
  for(let n = MIN_BLOCK; n <= MAX_BLOCK; n++) html += `<button class="pill ${n === total ? 'active' : ''}" data-weeks="${n}">${n} wk</button>`;
  html += `</div></div>`;
  return html + `</div>`;
}

export function attachProgramHandlers(){
  attachDayNotes();
  document.querySelectorAll('[data-progpick]').forEach(c => {
    const go = () => { if(switchProgram(c.dataset.progpick)) renderMain(); };
    c.onclick = go;
    c.onkeydown = e => { if(e.key === "Enter" || e.key === " "){ e.preventDefault(); go(); } };
  });
  document.querySelectorAll('[data-weeks]').forEach(b => {
    b.onclick = () => {
      const n = parseInt(b.dataset.weeks, 10);
      if(n === settingsFor().blockWeeks) return;
      changePlan({ type: "blockLength", weeks: n });
      renderMain();
    };
  });
  document.querySelectorAll('[data-setweek]').forEach(b => {
    b.onclick = () => {
      const w = parseInt(b.dataset.setweek, 10);
      const lift = b.dataset.lift || null;
      const name = lift ? (liftNames()[lift] || "this lift") : "the whole block";
      if(confirm(`Move ${name} to week ${w}? This week (from ${thisWeekId()}) becomes week ${w}.`)){
        setWeek(w - 1, lift);
        renderMain();
      }
    };
  });
}

