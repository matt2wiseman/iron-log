// Today tab: the selected day's sessions, accessories, runs and WOD.

import { STATE, now, render, renderMain, activeProgram, cyclePos, daySessions, dayAccs, dayCond, paces,
         book, ctx, apply, setTicksFor, toggleSetTick, clearSetTicks } from "../state.js";
import { DAY_ORDER, KIND_LABEL, dayConfig } from "../engine/data.js";
import { isThisTrainingWeek } from "../engine/dates.js";
import { testLabel } from "../engine/sessions.js";
import { parseTime, fmtPace } from "../engine/paces.js";
import { buildDayCopyText, dayHasLogged } from "../engine/copytext.js";
import { recommendedWeight } from "../engine/loads.js";
import * as LB from "../engine/logbook.js";
import { ACCENT, GOOD, ICONS, esc, iconSpan, section } from "./html.js";
import { CARDS, strengthCard, accessoryCard, runCard, skillCard, conditioningCard, lastEntryFor } from "./cards.js";
import { wodUi, wodEditor, savedWodCard, attachWodHandlers } from "./wod.js";
import { wireNumFields, rawSetRows, showFormErrors, copyToClipboard } from "./components.js";
import { readSets, parseDecimal } from "../engine/inputs.js";
import { renderDayNotes, attachDayNotes } from "./day-notes.js";
import { t } from "./strings.js";
import { openSheet } from "./sheet.js";

const sec = (key, title, subtitle, bodyHtml) => section(key, title, subtitle, bodyHtml, STATE.open[key]);

function dayKindLabel(cfg, sessions, syncedPos){
  if(sessions.some(s => s.role === "test")) return "Test day";
  if(syncedPos && syncedPos.testWeek) return "Light week";
  return KIND_LABEL[cfg.kind] || "Strength day";
}

export function renderToday(){
  CARDS.clear();
  const day = STATE.selectedDay;
  const prog = activeProgram();
  const cfg = dayConfig(prog, day);
  const sessions = daySessions(day);
  const lifts = sessions.filter(s => s.type !== "run");
  const runs = sessions.filter(s => s.type === "run");
  const cond = dayCond(day);
  const strengthEx = [ ...lifts, ...dayAccs(day), ...(cond ? [cond] : []) ];
  const syncedPos = prog.syncedTesting ? cyclePos(prog, null) : null;
  const isTestDay = sessions.some(s => s.role === "test");
  const hasWork = sessions.length || strengthEx.length;

  let subtitle;
  if(!hasWork){
    subtitle = esc(cfg.focus || "Rest");
  } else if(sessions.length === 1 && !prog.syncedTesting){
    const p = sessions[0];
    subtitle = `${esc(p.name)} - Week ${p.weekInBlock}/${p.totalWeeks} - ${esc(p.blockLabel)}`;
  } else {
    const wk = syncedPos ? syncedPos : (sessions[0] || {});
    subtitle = `${dayKindLabel(cfg, sessions, syncedPos)}${cfg.label && !isTestDay ? ` - ${esc(cfg.label)}` : ""}`
             + (wk.weekInBlock ? ` - Week ${wk.weekInBlock}/${wk.totalWeeks}` : "");
  }

  let html = `<div class="pill-row">${DAY_ORDER.map(d=>
    `<button class="pill ${d===day?'active':''}" data-day="${esc(d)}">${d.slice(0,3)}</button>`
  ).join('')}</div>`;

  html += `<div style="margin-bottom:16px">
    <div class="disp" style="font-size:24px;text-transform:uppercase;font-weight:600">${day}</div>
    <div class="small accent">${subtitle}${(sessions.length || syncedPos) && hasWork ? ` <button class="linkbtn" id="change-week-link" style="padding:0 0 0 4px;font-size:11px">change week</button>` : ''}</div></div>`;

  // Synced test week: say plainly what's happening and when the tests are.
  if(syncedPos && syncedPos.testWeek){
    const plan = Object.entries(prog.testDays||{}).map(([d, ks]) => `${d}: ${ks.map(k => testLabel(prog, k)).join(", ")}`).join(" &middot; ");
    html += `<div class="card test" style="display:flex;gap:8px;align-items:flex-start">
      ${iconSpan('trend',15,GOOD)}
      <div class="small"><span class="good" style="font-weight:600">${syncedPos.complete ? "Test week overdue." : "Test week."}</span>
      Everything else is light. ${plan}.
      The next cycle starts the week after you test.</div></div>`;
  } else {
    const overdue = sessions.find(s => s.complete);
    if(overdue){
      html += `<div class="card warn" style="display:flex;gap:8px;align-items:flex-start">
        ${iconSpan('refresh',15,ACCENT)}
        <div class="small"><span class="accent" style="font-weight:600">Test week overdue.</span>
        Log the ${overdue.testType==="repMax" ? `${overdue.testReps||5}RM` : "1RM"} whenever you get to it -
        ${esc(overdue.name)} then restarts at week 1 off your new max.</div></div>`;
    }
  }

  // Day note: program-specific, except in a test week where the banner says it.
  if(!isTestDay && !(syncedPos && syncedPos.testWeek)){
    const note = cfg.note || (cfg.kind === "light" ? "Short session - room for a CrossFit workout after. Log it in the WOD section below." : "");
    if(note) html += `<div class="xsmall muted" style="margin:-6px 0 12px;line-height:1.45">${esc(note)}</div>`;
  }

  // Warm-up and rehab notes for this weekday, above the work.
  html += renderDayNotes(day, "today", !!hasWork);

  const loggedIds = new Set(STATE.logs.filter(l=>isThisTrainingWeek(l.date, now())).map(l=>l.exerciseId));

  // ----- Strength section -----
  if(strengthEx.length || !runs.length){
    const doneCount = strengthEx.filter(e=>loggedIds.has(e.id)).length;
    const title = lifts.length ? "Strength & Accessories" : (strengthEx.length ? "Core & Accessories" : "Strength & Accessories");
    html += sec("strength", title,
      strengthEx.length ? `${doneCount}/${strengthEx.length} logged this week` : (cfg.kind === "open" ? "Open day" : "Rest day"),
      strengthEx.length === 0
        ? `<div class="card small muted" style="text-align:center">${cfg.kind === "open" ? "Nothing programmed - your call today." : "Rest day. Recover, hydrate, sleep."}</div>`
        : strengthEx.map(ex =>
            ex.type==="strength" ? strengthCard(ex)
            : ex.type==="skill" ? skillCard(ex)
            : ex.type==="conditioning" ? conditioningCard(ex)
            : accessoryCard(ex)
          ).join('')
    );
  }

  // ----- Run section -----
  if(runs.length){
    const runDone = runs.filter(r => loggedIds.has(r.id)).length;
    html += sec("run", "Run", `${runDone}/${runs.length} logged this week`, runs.map(runCard).join(''));
  }

  // ----- WOD section -----
  const saved = STATE.dayWods[day];
  const wodSub = saved ? esc(saved.title) : "None added";
  html += sec("wod", "WOD", wodSub,
    (saved && !wodUi(day).editing) ? savedWodCard(day, saved) : wodEditor(day, saved));

  // ----- Copy workout / Copy plan (always available): plain text for any app -----
  const label = dayHasLogged(day, STATE.logs, STATE.dayWods[day], now()) ? t("copy.workout") : t("copy.plan");
  html += `<div style="margin-top:24px;display:flex;flex-direction:column;align-items:center;gap:6px">
    <button class="btn-copy-sm" id="copy-workout-btn">
      ${ICONS.copy}<span id="copy-workout-label">${esc(label)}</span></button>
  </div>`;

  return html;
}

// Ticks update the row in place rather than re-rendering the whole tab, so a
// weight being typed in another row isn't wiped out mid-session.
function wireSetTicks(){
  document.querySelectorAll('[data-card] .settick').forEach(box=>{
    box.onchange = () => {
      const card = box.closest('[data-card]');
      if(!card) return;
      const exId = card.dataset.card;
      const rowCount = card.querySelectorAll('.setrow[data-set]').length;
      const idx = parseInt(box.dataset.tickidx,10);
      const on = toggleSetTick(exId, idx, rowCount);
      box.checked = on;
      const row = card.querySelector('.setrow[data-set="'+idx+'"]');
      if(row) row.classList.toggle('ticked', on);
      const prog = card.querySelector('.tick-progress');
      if(prog){
        const done = setTicksFor(exId, rowCount).filter(Boolean).length;
        const all = done === rowCount;
        prog.textContent = done ? done+'/'+rowCount+' sets ticked'+(all?' - ready to log':'') : '';
        prog.style.color = all ? GOOD : '#8B8F96';
      }
    };
  });
}

// Keep what's typed into a card so a re-render doesn't wipe it.
function saveDraft(card){
  const id = card.dataset.card, type = card.dataset.extype;
  const val = sel => { const el = card.querySelector(sel); return el ? el.value : undefined; };
  if(type === "strength" || type === "accessory") STATE.drafts[id] = { rows: rawSetRows(card) };
  else if(type === "run") STATE.drafts[id] = { km: val('.f-km'), time: val('.f-time'), notes: val('.f-notes') };
  else STATE.drafts[id] = { result: val('.result-input') };
}
const clearDraft = id => { delete STATE.drafts[id]; };

export function attachTodayHandlers(){
  wireNumFields();
  wireSetTicks();
  document.querySelectorAll('[data-card]').forEach(card => {
    card.addEventListener('input', e => {
      if(e.target.classList) e.target.classList.remove('invalid');
      if(e.target.matches && e.target.matches('input:not(.settick)')) saveDraft(card);
    });
  });
  const cw = document.getElementById('change-week-link');
  if(cw) cw.onclick = () => { STATE.tab = "program"; render(); };

  document.querySelectorAll('[data-day]').forEach(b=>{
    b.onclick = () => { STATE.selectedDay = b.dataset.day; STATE.notesEditing = null; renderMain(); };
  });
  attachDayNotes();
  document.querySelectorAll('[data-section]').forEach(h=>{
    h.onclick = () => { const k=h.dataset.section; STATE.open[k]=!STATE.open[k]; renderMain(); };
  });

  // Set-based cards: log, update, or delete
  document.querySelectorAll('[data-card][data-extype="strength"], [data-card][data-extype="accessory"]').forEach(card=>{
    const ex = CARDS.get(card.dataset.card);
    if(!ex) return;
    const isStrength = card.dataset.extype==="strength";
    const logId = card.dataset.logid;

    // Log records only the ticked rows when some (not all) are ticked.
    const logBtn = card.querySelector('.log-sets-btn');
    if(logBtn) logBtn.onclick = () => {
      const rows = rawSetRows(card);
      const r = readSets(rows, { repUnit: ex.repUnit, ticks: setTicksFor(ex.id, rows.length) });
      if(r.errors.length) return showFormErrors(card, r.errors);
      const ok = apply(isStrength ? LB.logStrength(book(), ex, r.sets, ctx()) : LB.logAccessory(book(), ex, r.sets, ctx()));
      if(ok){ clearDraft(ex.id); clearSetTicks(ex.id); renderMain(); }
    };

    const updBtn = card.querySelector('.update-sets-btn');
    if(updBtn && logId) updBtn.onclick = () => {
      const r = readSets(rawSetRows(card), { repUnit: ex.repUnit });
      if(r.errors.length) return showFormErrors(card, r.errors);
      if(apply(LB.updateSetLog(book(), logId, { ...ex, type: card.dataset.extype }, r.sets, ctx()))){ clearDraft(ex.id); renderMain(); }
    };

    const delBtn = card.querySelector('.delete-log-btn');
    if(delBtn && logId) delBtn.onclick = () => {
      if(confirm(`Delete this ${ex.name} entry?`)){ apply(LB.deleteLog(book(), logId, ctx())); clearDraft(ex.id); renderMain(); }
    };
  });

  // Text-result cards: log, update, or delete
  document.querySelectorAll('[data-card][data-extype="skill"], [data-card][data-extype="conditioning"]').forEach(card=>{
    const ex = CARDS.get(card.dataset.card);
    if(!ex) return;
    const input = card.querySelector('.result-input');
    const logId = card.dataset.logid;

    const empty = () => {
      if(input.value.trim()) return false;
      showFormErrors(card, [{ message: "Enter a result first." }], input);
      return true;
    };
    const logBtn = card.querySelector('.log-text-btn');
    if(logBtn) logBtn.onclick = () => {
      if(empty()) return;
      if(card.dataset.extype==="skill") apply(LB.logSkill(book(), ex, input.value.trim(), ctx()));
      else apply(LB.logConditioning(book(), ex, input.value.trim(), ctx()));
      clearDraft(ex.id); renderMain();
    };

    const updBtn = card.querySelector('.update-text-btn');
    if(updBtn && logId) updBtn.onclick = () => {
      if(empty()) return;
      if(apply(LB.updateTextLog(book(), logId, input.value, ctx()))){ clearDraft(ex.id); renderMain(); }
    };

    const delBtn = card.querySelector('.delete-log-btn');
    if(delBtn && logId) delBtn.onclick = () => {
      if(confirm(`Delete this ${ex.name} entry?`)){ apply(LB.deleteLog(book(), logId, ctx())); clearDraft(ex.id); renderMain(); }
    };
  });

  document.querySelectorAll('[data-card][data-extype="run"]').forEach(card=>{
    const ex = CARDS.get(card.dataset.card);
    if(!ex) return;
    const logId = card.dataset.logid;
    const err = card.querySelector('.run-error');
    const read = () => {
      const kmIn = parseDecimal(card.querySelector('.f-km').value);
      const km = kmIn.valid ? kmIn.value : NaN;
      const sec = parseTime(card.querySelector('.f-time').value);
      const notes = card.querySelector('.f-notes').value.trim();
      if(!(km > 0)){ err.textContent = "Enter the distance in km."; return null; }
      if(!sec){ err.textContent = "Enter the time as mm:ss (or h:mm:ss)."; return null; }
      // Anything outside 2:30-15:00 per km is almost certainly a typo (e.g. "4230" for 42:30).
      const pace = sec / km;
      if(pace < 150 || pace > 900){ err.textContent = `That works out to ${fmtPace(pace)} - check the time is mm:ss, e.g. 42:30.`; return null; }
      return { km, sec, notes };
    };
    const logBtn = card.querySelector('.log-run-btn');
    if(logBtn) logBtn.onclick = () => { const v = read(); if(v && apply(LB.logRun(book(), ex, v.km, v.sec, v.notes, ctx()))){ clearDraft(ex.id); renderMain(); } };
    const updBtn = card.querySelector('.update-run-btn');
    if(updBtn && logId) updBtn.onclick = () => { const v = read(); if(v && apply(LB.updateRunLog(book(), logId, v.km, v.sec, v.notes, ctx()))){ clearDraft(ex.id); renderMain(); } };
    const delBtn = card.querySelector('.delete-log-btn');
    if(delBtn && logId) delBtn.onclick = () => { if(confirm(`Delete this ${ex.isTest ? "time trial" : "run"}?`)){ apply(LB.deleteLog(book(), logId, ctx())); clearDraft(ex.id); renderMain(); } };
  });

  attachWodHandlers();

  const copyBtn = document.getElementById('copy-workout-btn');
  if(copyBtn){
    const labelEl = document.getElementById('copy-workout-label');
    copyBtn.onclick = async () => {
      const text = dayCopyText(STATE.selectedDay);
      if(await copyToClipboard(text)){
        // Show "Copied" briefly, then put the label back - no re-render, so
        // nothing typed into the cards is lost.
        const before = labelEl.textContent;
        copyBtn.classList.add('copied');
        copyBtn.querySelector('svg').outerHTML = ICONS.check;
        labelEl.textContent = t("copy.done");
        clearTimeout(copyBtn._t);
        copyBtn._t = setTimeout(() => {
          copyBtn.classList.remove('copied');
          copyBtn.querySelector('svg').outerHTML = ICONS.copy;
          labelEl.textContent = before;
        }, 1600);
      } else {
        openSheet({ title: labelEl.textContent,
          body: `<p class="small lh" style="margin:0 0 10px">${esc(t("copy.fail"))}</p><textarea class="sheet-text" readonly>${esc(text)}</textarea>`,
          actions: [{ label: t("common.done"), kind: "ghost" }] });
      }
    };
  }
}

// ---------- Copy text ----------
// "Lower A", "Long Barbell Cycling", "Front Squat + Bench Press", or "Rest".
function dayTitle(cfg, sessions, strengthEx){
  if(cfg.label) return cfg.label;
  if(!sessions.length && !strengthEx.length) return cfg.focus || "Rest";
  if(cfg.focus) return cfg.focus;
  return sessions.map(s => s.type === "run" && s.isTest ? "10k Time Trial" : s.name).join(" + ");
}

// "Hybrid Athlete - Week 4 of 6", with "(test week)" in a test week.
function dayContext(prog, sessions){
  const pos = prog.syncedTesting ? cyclePos(prog, null) : (sessions.length === 1 ? sessions[0] : null);
  if(!pos || !pos.weekInBlock) return prog.name;
  const test = prog.syncedTesting ? pos.testWeek : sessions.some(s => s.isTest);
  return `${prog.name} - Week ${pos.weekInBlock} of ${pos.totalWeeks}${test ? " (test week)" : ""}`;
}

export function dayCopyText(day){
  const prog = activeProgram();
  const cfg = dayConfig(prog, day);
  const sessions = daySessions(day);
  const lifts = sessions.filter(s => s.type !== "run");
  const runs = sessions.filter(s => s.type === "run");
  const cond = dayCond(day);
  const strengthEx = [ ...lifts, ...dayAccs(day), ...(cond ? [cond] : []) ];
  // Planned work in the order Today shows it, with the weight the cards suggest.
  const plan = [...strengthEx, ...runs].map(ex => {
    if(ex.type === "strength") return { ...ex, kg: recommendedWeight(ex, STATE.oneRMs, STATE.logs) };
    if(ex.type === "accessory" && !ex.bodyweight){
      const last = lastEntryFor(ex);
      const w = last && last.setDetails && last.setDetails[0] ? last.setDetails[0].weight : null;
      return { ...ex, kg: w };
    }
    return ex;
  });
  const rest = !sessions.length && !strengthEx.length && cfg.kind !== "open";
  return buildDayCopyText(day, STATE.logs, STATE.journal, STATE.dayWods[day], {
    now: now(), plan, paces: paces(),
    title: dayTitle(cfg, sessions, strengthEx),
    context: dayContext(prog, sessions),
    notes: STATE.dayNotes[day] || "",
    notesHeader: t("notes.copyHeader"),
    emptyText: rest ? t("rest.body") : "",
  });
}
