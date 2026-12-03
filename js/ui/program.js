// Program tab: the week layout, cycle-week controls and program picker.

import { STATE, now, renderMain, activeProgram, blockWeekCount, slotsFor, cyclePos, daySessions, dayAccs, dayCond,
         paces, saveSettings, seedActiveProgram, refreshSlotAlignment, persistSlotState } from "../state.js";
import { DAY_ORDER, PROGRAMS, KIND_LABEL, MIN_BLOCK_WEEKS, MAX_BLOCK_WEEKS, DEFAULT_BLOCK_WEEKS,
         dayConfig, programLiftKeys, liftBlock, firstDayOf } from "../engine/data.js";
import { setCycleWeek, respaceSlots, testWeekClashes } from "../engine/cycle.js";
import { fillPaces } from "../engine/paces.js";
import { ACCENT, esc } from "./html.js";
import { roleChip } from "./prescription.js";
import { renderDayNotes, attachDayNotes } from "./day-notes.js";

export function renderProgram(){
  const prog = activeProgram();
  const total = blockWeekCount();
  const intro = prog.syncedTesting
    ? `Every lift runs one shared ${total}-week cycle. Each lift has heavy, medium and light days - only the heavy day is meant to be hard. The final week is a light week with all maxes tested together, then the cycle restarts off your new numbers. Weeks roll over Sunday 11pm.`
    : `Each training day runs one focus lift on its own ${total}-week block. After the final test the same lift restarts at week 1 off your new max, staggered so no two lifts test in the same week. Weeks roll over Sunday 11pm.`;
  let html = `<div class="disp" style="font-size:24px;text-transform:uppercase;font-weight:600;margin-bottom:4px">${esc(prog.name)}</div>
  <p class="xsmall muted" style="margin-bottom:12px;line-height:1.45">${intro}</p>`;

  html += renderWeekControl(prog);

  DAY_ORDER.forEach(day=>{
    const cfg = dayConfig(prog, day);
    const sessions = daySessions(day);
    const accs = dayAccs(day);
    const cond = dayCond(day);
    const rest = !sessions.length && !accs.length && !cond;
    const tag = sessions.some(x=>x.role==="test") ? 'Test day'
              : cfg.label ? `${KIND_LABEL[cfg.kind] || ''}${KIND_LABEL[cfg.kind] ? ' - ' : ''}${esc(cfg.label)}`
              : !sessions.length && !accs.length ? esc(cfg.focus || 'Rest')
              : cfg.kind === "light" ? 'Light + CrossFit'
              : prog.syncedTesting ? 'Strength'
              : `Week ${sessions[0].weekInBlock}/${sessions[0].totalWeeks}`;
    html += `<div class="card">
      <div style="display:flex;justify-content:space-between;align-items:baseline">
        <div class="disp" style="font-size:15px;font-weight:600;text-transform:uppercase">${day}</div>
        <div class="xsmall accent">${tag}</div>
      </div>`;
    sessions.forEach(p=>{
      const detail = p.type === "run" ? esc(p.isTest ? "10km all-out" : fillPaces(p.prescription, paces()).replace(/^10 min easy, (then )?/, "").replace(/, (then )?10 min easy$/, ""))
        : p.type === "skill" ? esc(p.prescription)
        : p.isTest ? (p.loadMode === "progression" ? "Max added weight" : p.testType === "repMax" ? `${p.testReps}RM test` : "1RM test")
        : p.loadMode === "progression" ? `${p.sets}x${p.reps}, load from last session`
        : `${p.sets}x${p.reps} @ ${Math.round(p.pct*100)}%`;
      html += `<div class="card sub" style="margin-top:8px;display:flex;justify-content:space-between;align-items:center;gap:8px">
        <div>
          <div class="small" style="font-weight:500">${esc(p.isTest && p.type === "run" ? "10k Time Trial" : p.name)}${roleChip(p.role)}</div>
          ${prog.syncedTesting ? '' : `<div class="xsmall muted" style="margin-top:2px">${esc(p.blockLabel)}</div>`}
        </div>
        <div class="xsmall muted tab-num" style="text-align:right">${detail}</div>
      </div>`;
    });
    if(accs.length || cond){
      html += `<div style="margin-top:8px">`;
      accs.forEach(ex=>{
        html += `<div class="small" style="display:flex;justify-content:space-between;color:#d6d3d1;padding:2px 0">
          <span>${esc(ex.name)}</span><span class="muted tab-num">${ex.sets}x${ex.reps}${ex.repUnit||''}</span></div>`;
      });
      if(cond){
        html += `<div class="small" style="display:flex;justify-content:space-between;color:#d6d3d1;padding:2px 0">
          <span>${esc(cond.name)}</span><span class="muted tab-num">For time</span></div>`;
      }
      html += `</div>`;
    }
    if(cfg.note && !sessions.some(x=>x.role==="test")) html += `<div class="xsmall muted" style="margin-top:6px;line-height:1.4">${esc(cfg.note)}</div>`;
    else if(rest) html += `<div class="small muted" style="font-style:italic;margin-top:6px">Rest</div>`;
    html += renderDayNotes(day, "program", !rest);
    html += `</div>`;
  });

  html += renderProgramPicker();
  return html;
}

function renderProgramPicker(){
  const prog = activeProgram();
  const total = blockWeekCount();
  let html = `<div id="plan-settings" style="margin-top:28px;border-top:1px solid #26292E;padding-top:20px;scroll-margin-top:12px">
    <div class="disp" style="font-size:17px;text-transform:uppercase;font-weight:600;margin-bottom:4px">Choose a Program</div>
    <p class="xsmall muted" style="margin-bottom:12px">Switching keeps every 1RM and all logged history - only the weekly layout changes. Each program remembers where its blocks were up to.</p>`;

  Object.values(PROGRAMS).forEach(p=>{
    const active = p.key === prog.key;
    const trainDays = DAY_ORDER.filter(d=>{
      const c = p.days[d];
      return c && ((c.sessions||[]).length || (c.accessories||[]).length || c.conditioning);
    }).length;
    html += `<div class="card" data-progpick="${esc(p.key)}" style="cursor:pointer;${active?`border:1px solid ${ACCENT}`:''}">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
        <div style="flex:1">
          <div class="disp" style="font-size:15px;font-weight:600">${esc(p.name)}</div>
          <div class="xsmall muted" style="margin-top:3px">${esc(p.blurb)}</div>
          <div class="xsmall muted" style="margin-top:5px">${trainDays} training days/week</div>
        </div>
        ${active ? `<span class="chip" style="background:${ACCENT};color:#121316">Active</span>` : ''}
      </div>
    </div>`;
  });

  html += `<div style="margin-top:18px">
    <div class="disp" style="font-size:15px;text-transform:uppercase;font-weight:600;margin-bottom:4px">Retest Every</div>
    <p class="xsmall muted" style="margin-bottom:10px">How long each block runs before its test week. The prescriptions rescale to fit - shorter blocks ramp faster, longer ones spend more time accumulating volume.</p>
    <div class="pill-row" style="margin-bottom:6px">`;
  for(let n=MIN_BLOCK_WEEKS; n<=MAX_BLOCK_WEEKS; n++){
    html += `<button class="pill ${n===total?'active':''}" data-weeks="${n}">${n} wk</button>`;
  }
  html += `</div></div>`;

  return html + `</div>`;
}

function switchProgram(key){
  if(!PROGRAMS[key] || key === STATE.programKey) return;
  STATE.programKey = key;
  saveSettings();
  // Seed any day this program hasn't run before; days it has run keep their
  // place, so switching back resumes mid-block rather than restarting.
  seedActiveProgram();
  refreshSlotAlignment();
  renderMain();
}

function setBlockWeeks(n){
  const v = Math.min(MAX_BLOCK_WEEKS, Math.max(MIN_BLOCK_WEEKS, parseInt(n,10)||DEFAULT_BLOCK_WEEKS));
  if(v === STATE.blockWeeks) return;
  STATE.blockWeeks = v;
  saveSettings();
  // Changing block length moves every test week, so re-space them.
  persistSlotState(respaceSlots(STATE.slotState, activeProgram(), blockWeekCount(), now()));
  renderMain();
}

function weekPills(slot, current, total){
  let h = `<div class="pill-row" style="margin:6px -16px 0;padding-bottom:2px">`;
  for(let n=1; n<=total; n++){
    h += `<button class="pill ${n===current?'active':''}" data-setweek="${n}" data-slot="${esc(slot)}"
      style="padding:5px 11px">${n===total ? `${n} test` : n}</button>`;
  }
  return h + `</div>`;
}

function renderWeekControl(prog){
  const total = blockWeekCount();
  if(prog.syncedTesting){
    const pos = cyclePos(prog, null);
    return `<div class="card sub" style="margin-bottom:12px">
      <div class="small" style="font-weight:500">Cycle week ${pos.weekInBlock} of ${pos.totalWeeks}${pos.testWeek ? ' - test week' : ''}</div>
      <div class="xsmall muted" style="margin-top:3px">${pos.testWeek ? 'Maxes this week.' : `Maxes in ${pos.totalWeeks - pos.weekInBlock} week${pos.totalWeeks - pos.weekInBlock === 1 ? '' : 's'}.`}
        Missed a week? Tap the week you want to be on - every lift moves together.</div>
      ${weekPills("__cycle", pos.weekInBlock, total)}
    </div>`;
  }
  let h = `<div class="card sub" style="margin-bottom:12px">
    <div class="small" style="font-weight:500">Cycle weeks</div>
    <div class="xsmall muted" style="margin-top:3px">Missed a week? Tap the week each lift should be on.</div>`;
  programLiftKeys(prog).sort((a,b)=> firstDayOf(prog,a) - firstDayOf(prog,b)).forEach(k=>{
    const b = liftBlock(prog, k);
    const pos = cyclePos(prog, k);
    h += `<div style="margin-top:10px"><div class="xsmall" style="color:#d6d3d1">${esc(b ? b.name : k)} - week ${pos.weekInBlock}/${pos.totalWeeks}</div>
      ${weekPills(k, pos.weekInBlock, total)}</div>`;
  });
  const clashes = testWeekClashes(prog, slotsFor(prog.key), total);
  if(clashes.length){
    const names = clashes.map(g => g.map(k => (liftBlock(prog,k)||{}).name || k).join(" and ")).join("; ");
    h += `<div class="xsmall accent" style="margin-top:10px">Heads up: ${esc(names)} now test in the same week.</div>`;
  }
  return h + `</div>`;
}

export function attachProgramHandlers(){
  attachDayNotes();
  document.querySelectorAll('[data-progpick]').forEach(c=>{
    c.onclick = () => switchProgram(c.dataset.progpick);
  });
  document.querySelectorAll('[data-weeks]').forEach(b=>{
    b.onclick = () => setBlockWeeks(b.dataset.weeks);
  });
  document.querySelectorAll('[data-setweek]').forEach(b=>{
    b.onclick = () => {
      const prog = activeProgram();
      const w = parseInt(b.dataset.setweek,10);
      const slot = b.dataset.slot;
      const name = prog.syncedTesting ? "the whole cycle" : ((liftBlock(prog, slot)||{}).name || "this lift");
      if(confirm(`Move ${name} to week ${w}? This week becomes week ${w}.`)){
        const next = setCycleWeek(STATE.slotState, STATE.logs, prog, slot, w, blockWeekCount(), now());
        if(next) persistSlotState(next);
        renderMain();
      }
    };
  });
}
