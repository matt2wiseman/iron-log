// Today tab: the selected day's plan from the program engine
// (sessionsForDate), one section per session (AM / PM where the day has two
// bouts), plan banners, day notes, the WOD and Copy workout / Copy plan.

import * as G from "../gen/index.js";
import { STATE, now, render, renderMain, activeState, activeProgram, engineProfile, dayPlan, weekPlan, position,
         dateFor, todayKey, runGoal, book, ctx, apply, setTicksFor, toggleSetTick, unlockSetTick, setSetTicks, clearSetTicks, persistMeta, settingsFor, maxes, skipTest, changePlan } from "../state.js";
import { DAY_ORDER } from "../engine/dates.js";
import { parseTime, fmtPace, RUN_PACE_LIMITS } from "../engine/paces.js";
import { buildDayCopyText, dayHasLogged } from "../engine/copytext.js";
import * as LB from "../engine/logbook.js";
import { ACCENT, GOOD, ICONS, esc, fmtDate, iconSpan, section } from "./html.js";
import { CARDS, cardFor, partCard, loggedFor, isLoggable, tickStatus } from "./cards.js";
import { wodUi, wodEditor, savedWodCard, attachWodHandlers } from "./wod.js";
import { wireNumFields, wireTimeFields, rawSetRows, showFormErrors, copyToClipboard } from "./components.js";
import { readSets, parseDecimal } from "../engine/inputs.js";
import { renderDayNotes, attachDayNotes } from "./day-notes.js";
import { t } from "./strings.js";
import { openSheet } from "./sheet.js";
import { openSwapSheet } from "./swap-sheet.js";
import { startCheck } from "./onboarding.js";
import { phaseOf, finishedCard, attachFinishedCard } from "./course.js";
import { openProgramSheet } from "./program-plan.js";
import { ts } from "./strings-setup.js";

const isOpen = key => STATE.open[key] !== false;
const sec = (key, title, subtitle, bodyHtml) => section(key, title, subtitle, bodyHtml, isOpen(key));
const SHORT = d => d.slice(0, 3);

// Every loggable card of a day, and how many are logged.
function dayCards(day){
  return day.sessions.flatMap(x => x.parts.filter(isLoggable).map(p => cardFor(day, x, p)));
}
function dayProgress(day){
  const cards = dayCards(day);
  return { total: cards.length, done: cards.filter(c => loggedFor(c)).length };
}

const sessionTitle = day => [...new Set(day.sessions.map(x => x.label))].join(" + ");
// "Week 3 of 6" for programs on one shared block; per-lift programs show it on each card.
function weekText(day){
  const pos = position(day.date);
  if(!pos || pos.staggered || day.weekIndex == null || G.isLinear(settingsFor())) return "";
  return `Week ${day.weekIndex + 1} of ${day.blockWeeks}`;
}

// The days this week that hold test parts: "Wed: Back Squat, Bench Press".
function testPlan(week, onlyLifts = null){
  return week.map(d => {
    const names = d.sessions.flatMap(x => x.parts.filter(p => p.isTest && (!onlyLifts || onlyLifts.includes(p.lift))).map(p => p.name));
    return names.length ? `${SHORT(DAY_ORDER[d.weekday])}: ${[...new Set(names)].join(", ")}` : null;
  }).filter(Boolean).join(" · ");
}

// Beginners see check-in words in the same banners (ux §6.4: no tests), and a
// race block's taper leads to the race, not a test week.
const CHECKIN = { "today.test": "today.checkin", "today.test.overdue": "today.checkin.overdue", "today.test.lifts": "today.checkin.lifts",
  "today.test.liftsOverdue": "today.checkin.liftsOverdue", "today.notTested": "today.notCheckedIn", "today.test.skip": "today.checkin.skip",
  "today.test.open": "today.checkin.open", "today.test.liftsOpen": "today.checkin.liftsOpen", "card.stillToDo.open": "card.stillToDo.openCheckin",
  "today.test.skipped": "today.checkin.skipped", "today.test.liftsSkipped": "today.checkin.liftsSkipped" };
function bannerWords(pos){
  const linear = G.isLinear(settingsFor()), race = !!(pos && /R/.test(pos.layout || ""));
  return (key, vars) => t(linear && CHECKIN[key] ? CHECKIN[key] : race && key === "today.taper" ? "today.taper.race" : key, vars);
}
const weekLabel = type => type === "X" && G.isLinear(settingsFor()) ? t("today.checkin.label") : G.WEEK_LABEL[type];

// At most one plan banner, in the ux §6.1 order: test week, deload, then
// taper/race. "Not tested this block" goes with the test banner.
function planBanner(day){
  const pos = position(day.date);
  const t = bannerWords(pos);
  const box = (cls, icon, color, html) => `<div class="card ${cls} plan-banner" style="display:flex;gap:8px;align-items:flex-start">
      ${iconSpan(icon, 15, color)}<div class="small lh">${html}</div></div>`;
  const lead = (text, color) => { const i = text.indexOf(". "); return i > 0 ? `<span style="font-weight:600;color:${color}">${esc(text.slice(0, i + 1))}</span>${esc(text.slice(i + 1))}` : esc(text); };
  const notTested = day.notTestedThisBlock && day.notTestedThisBlock.length
    ? `<div class="xsmall muted" style="margin-top:6px">${esc(t("today.notTested", { names: [...new Set(day.notTestedThisBlock.map(c => niceName(c)))].join(", ") }))}</div>` : "";
  // "Skip the test" on an overdue test week (audit M7).
  const skip = lifts => `<button class="btn btn-ghost skip-test" data-week="${esc(day.weekId)}"${lifts ? ` data-lifts="${esc(lifts.join(","))}"` : ""} style="margin-top:8px;width:auto;padding:6px 12px">${esc(t("today.test.skip"))}</button>`;
  if(pos && pos.staggered){
    const lifts = pos.testLifts || [];
    const open = (day.testOpenLifts || []).map(l => liftName(l));
    const openLine = open.length ? `<div class="xsmall muted" style="margin-top:6px">${esc(t("today.test.liftsOpen", { lifts: open.join(", ") }))}</div>` : "";
    if(lifts.length){
      const names = lifts.map(l => liftName(l));
      const late = lifts.filter(l => pos.perLift[l] && pos.perLift[l].overdue && !pos.perLift[l].testSkipped);
      const skippedNames = lifts.filter(l => pos.perLift[l] && pos.perLift[l].testSkipped).map(l => liftName(l));
      const skippedLine = skippedNames.length ? `<div class="xsmall muted" style="margin-top:6px">${esc(t("today.test.liftsSkipped", { lifts: skippedNames.join(", ") }))}</div>` : "";
      const plan = testPlan(weekPlan(day.weekId), lifts) || "Any day this week";
      return box("test", "trend", GOOD, lead(t("today.test.lifts", { lifts: names.join(", "), plan }), GOOD)
        + (late.length ? `<div class="xsmall accent" style="margin-top:6px">${esc(t("today.test.liftsOverdue", { lifts: late.map(l => liftName(l)).join(", ") }))}</div>${skip(late)}` : "") + skippedLine + openLine + notTested);
    }
    return open.length ? box("info", "refresh", "#7FA7D9", openLine.replace(' style="margin-top:6px"', "")) : "";
  }
  if(day.testOpen) return box("info", "refresh", "#7FA7D9", lead(t("today.test.open"), "#7FA7D9"));
  if(day.weekType === "X"){
    if(day.testSkipped) return box("info", "refresh", "#7FA7D9", lead(t("today.test.skipped"), "#7FA7D9"));
    if(day.overdue) return box("warn", "refresh", ACCENT, lead(t("today.test.overdue"), ACCENT) + skip(null) + notTested);
    const plan = testPlan(weekPlan(day.weekId)) || "Tests through the week";
    return box("test", "trend", GOOD, lead(t(day.courseWeek ? "today.test.course" : "today.test", { plan }), GOOD) + notTested);
  }
  if(day.weekType === "D") return box("info", "trend", "#7FA7D9", lead(t("today.deload"), "#7FA7D9"));
  if(day.weekType === "T") return box("info", "trend", "#7FA7D9", lead(t("today.taper"), "#7FA7D9"));
  // Race week until race day; after it (or with the date cleared) the post-race card speaks.
  if(day.weekType === "R") return day.daysToRace >= 0 ? box("test", "flame", GOOD, lead(t("today.race"), GOOD)) : "";
  const phase = day.courseWeek && !day.rest && phaseOf(day.courseWeek);
  if(phase) return box("info", "trend", "#7FA7D9", lead(`${phase.label}. ${phase.text}`, "#7FA7D9"));
  return "";
}
function liftName(lift){
  for(const d of weekPlan()) for(const x of d.sessions) for(const p of x.parts) if(p.lift === lift) return p.name;
  return lift;
}
function niceName(c){
  if(c.lift) return liftName(c.lift);
  const prog = activeProgram();
  const s = c.sessionKey && prog.sessions[c.sessionKey.replace(/~\d+$/, "")];
  return (s && s.label) || c.sessionKey || c.id;
}

// "Finish setting up" after "Not now, I'm training" on the upgrade screen
// (ux §2): Continue opens the short flow; the X hides the card.
function setupCard(){
  const m = STATE.meta || {};
  if(!m.setupPending || m.setupCardDismissed) return "";
  return `<div class="card sub setup-card" style="display:flex;justify-content:space-between;align-items:center;gap:6px">
    <div class="small lh">${esc(ts("upg.card"))}</div>
    <div style="display:flex;align-items:center;flex:0 0 auto">
      <button class="btn btn-ghost" id="setup-continue" style="flex:0 0 auto;width:auto;padding:8px 14px">${esc(ts("upg.card.action"))}</button>
      <button class="iconbtn" id="setup-dismiss" aria-label="${esc(ts("upg.card.dismiss"))}">${ICONS.x}</button></div></div>`;
}

// After a Hyrox race (ux 7.3): the day after, Today says so and Got it clears the
// date. The engine already ignores a race date that has passed, so the plan is
// normal training either way; nothing is written until the user taps.
function raceAfterCard(){
  const rd = (settingsFor().hyrox || {}).raceDate;
  if(!rd || rd >= todayKey()) return "";
  return `<div class="card sub race-after" style="display:flex;justify-content:space-between;align-items:center;gap:8px">
    <div class="small lh">${esc(ts("race.after", { date: fmtDate(`${rd}T12:00:00`) }))}</div>
    <button class="btn btn-ghost" id="race-after-ok" style="flex:0 0 auto;width:auto;padding:8px 14px">${esc(ts("race.after.ok"))}</button></div>`;
}

export function renderToday(){
  CARDS.clear();
  const dayName = STATE.selectedDay;
  const day = dayPlan(dayName);
  const week = weekPlan();
  const goal = runGoal();

  let html = `<div class="pill-row day-pills">${DAY_ORDER.map((d, i) => {
    const dp = week[i];
    const pr = dp.rest ? null : dayProgress(dp);
    const done = pr && pr.total && pr.done === pr.total;
    return `<button class="pill ${d===dayName?'active':''} ${dp.rest ? '' : 'train'}" data-day="${esc(d)}" aria-label="${esc(d)}${dp.rest ? ', rest' : ''}${done ? ', all logged' : ''}">${SHORT(d)}${done ? `<span class="pill-done" aria-hidden="true">${ICONS.check}</span>` : ''}</button>`;
  }).join('')}</div>`;

  const title = day.rest ? "Rest" : sessionTitle(day);
  const wk = weekText(day);
  const sub = [title, wk].filter(Boolean).join(" · ");
  html += `<div style="margin-bottom:16px">
    <div class="disp" style="font-size:24px;text-transform:uppercase;font-weight:600">${esc(dayName)}</div>
    <div class="small accent day-context">${esc(sub)}${day.rest ? '' : ` <button class="linkbtn" id="change-week-link" style="padding:0 0 0 4px;font-size:11px">${esc(t("today.changeWeek"))}</button>`}</div></div>`;

  // The tests are done: the results card takes the test-week banner's place.
  const finished = finishedCard({ dismissable: true });
  html += raceAfterCard() + finished + (finished && day.weekType === "X" ? "" : planBanner(day) || setupCard());

  // Warm-up and rehab notes for this weekday, above the work.
  html += renderDayNotes(dayName, "today", !day.rest);

  if(day.rest){
    const next = nextSession(day);
    html += `<div class="card small muted" style="text-align:center">${esc(t("rest.body"))}${next ? `<div class="xsmall" style="margin-top:6px">${esc(t("rest.next", next))}</div>` : ''}</div>`;
  } else {
    const bouts = new Set(day.sessions.map(x => x.boutVisit));
    day.sessions.forEach(x => {
      const cards = x.parts.map(p => cardFor(day, x, p));
      const loggable = cards.filter(c => c.kind !== "note");
      const done = loggable.filter(c => loggedFor(c)).length;
      const bout = bouts.size > 1 ? `${x.boutVisit === 1 ? t("today.am") : t("today.pm")} · ` : "";
      const key = `s:${x.entryKey}`;
      // A session moved for a test (audit M3).
      const moved = x.movedFrom != null ? `<div class="xsmall muted" style="margin:0 0 6px">${esc(t("today.movedFrom", { weekday: DAY_ORDER[x.movedFrom] }))}</div>` : "";
      html += sec(key, esc(bout + x.label), esc(loggable.length ? t("today.logged", { done, total: loggable.length }) : ""),
        moved + cards.map(c => partCard(c, goal)).join(''));
    });
  }

  // ----- Tests postponed earlier this week (ux §4.4) -----
  const todo = stillToDoCards(day);
  if(todo.length){
    const done = todo.filter(c => loggedFor(c)).length;
    html += sec("s:stillToDo", esc(t("card.stillToDo")), esc(t("today.logged", { done, total: todo.length })),
      todo.map(c => `<div class="xsmall muted still-from" style="margin:0 0 6px">${esc(c.open ? bannerWords(null)("card.stillToDo.open") : t("card.stillToDo.from", { weekday: DAY_ORDER[G.weekdayOf(c.fromDate)] }))}</div>${partCard(c, goal)}`).join(''));
  }

  // ----- WOD section -----
  const date = day.date;
  const saved = STATE.dayWods[date];
  const wodOpen = STATE.open.wod === true || (STATE.open.wod !== false && !!saved);
  html += section("wod", "WOD", saved ? esc(saved.title) : "None added",
    (saved && !wodUi(date).editing) ? savedWodCard(date, saved) : wodEditor(date, saved), wodOpen);

  // ----- Copy workout / Copy plan (always available): plain text for any app -----
  const label = dayHasLogged(dayName, STATE.logs, saved, now(), date) ? t("copy.workout") : t("copy.plan");
  html += `<div style="margin-top:24px;display:flex;flex-direction:column;align-items:center;gap:6px">
    <button class="btn-copy-sm" id="copy-workout-btn">
      ${ICONS.copy}<span id="copy-workout-label">${esc(label)}</span></button>
  </div>`;
  return html;
}

// Test cards postponed on an earlier day this week, shown on this day.
function stillToDoCards(day){
  let list = [];
  try{ list = G.stillToDo(activeState(), engineProfile(), null, STATE.logs, day.date); }catch{ list = []; }
  return list.map(item => {
    const from = dayPlan(item.fromDate);
    const card = cardFor({ ...from, date: day.date, weekId: day.weekId }, { sessionKey: item.sessionKey }, item.part);
    return { ...card, stillToDo: true, fromDate: item.fromDate, ...(item.open ? { open: true } : {}) };
  });
}

// The next training day after a rest day, within the next 7 days.
function nextSession(day){
  for(let i = 1; i <= 7; i++){
    const d = dayPlan(G.addDays(day.date, i));
    if(!d.rest) return { weekday: DAY_ORDER[d.weekday], session: sessionTitle(d) };
  }
  return null;
}

// How many of a set card's rows are in its log (null when it isn't logged).
const loggedOf = card => card.dataset.logged != null ? parseInt(card.dataset.logged, 10) : null;
const rowCountOf = card => card.querySelectorAll('.setrow[data-set]').length;

// Show one row's tick as the state has it, and the card's progress line.
function paintTick(card, idx){
  const key = card.dataset.card, n = rowCountOf(card), logged = loggedOf(card);
  const ticks = setTicksFor(key, n, logged);
  const row = card.querySelector('.setrow[data-set="'+idx+'"]');
  const box = row && row.querySelector('.settick');
  if(row){
    const v = ticks[idx];
    row.classList.toggle('ticked', !!v);
    row.classList.toggle('logged', v === "logged");
    row.classList.toggle('unlogged', logged != null && !v);
    box.checked = !!v;
    box.classList.toggle('logged', v === "logged");
    box.setAttribute('aria-label', `Set ${idx + 1} ${v === "logged" ? "logged" : "done"}`);
  }
  const prog = card.querySelector('.tick-progress');
  if(prog){
    const st = tickStatus(ticks, logged);
    prog.textContent = st.text;
    prog.style.color = st.color;
  }
}

// Ticks update the row in place rather than re-rendering the whole tab, so a
// weight being typed in another row isn't wiped out mid-session. On a logged
// card, tapping a logged (locked) tick unlocks and clears it.
function wireSetTicks(){
  document.querySelectorAll('[data-card] .settick').forEach(box=>{
    box.onchange = () => {
      const card = box.closest('[data-card]');
      if(!card) return;
      const idx = parseInt(box.dataset.tickidx,10);
      toggleSetTick(card.dataset.card, idx, rowCountOf(card), loggedOf(card));
      paintTick(card, idx);
    };
  });
}

// Keep what's typed into a card so a re-render doesn't wipe it.
function saveDraft(card){
  const key = card.dataset.card, type = card.dataset.extype;
  const val = sel => { const el = card.querySelector(sel); return el ? el.value : undefined; };
  if(type === "sets") STATE.drafts[key] = { rows: rawSetRows(card) };
  else if(type === "run") STATE.drafts[key] = { km: val('.f-km'), time: val('.f-time'), notes: val('.f-notes') };
  else STATE.drafts[key] = { result: val('.result-input') };
}
const clearDraft = key => { delete STATE.drafts[key]; };
// The logbook context for a card: its planned date and weekday.
const cardCtx = c => ({ ...ctx(), day: c.day, date: c.planDate });

export function attachTodayHandlers(){
  wireNumFields();
  wireTimeFields();
  wireSetTicks();
  document.querySelectorAll('[data-card]').forEach(card => {
    card.addEventListener('input', e => {
      if(e.target.classList) e.target.classList.remove('invalid');
      if(!(e.target.matches && e.target.matches('input:not(.settick)'))) return;
      saveDraft(card);
      // Changing a logged set's reps or weight unlocks its tick (ux: back to
      // the normal colour, so it can be ticked or unticked before Update).
      const row = e.target.closest('.setrow[data-set]');
      if(row && loggedOf(card) != null){
        const idx = parseInt(row.dataset.set, 10);
        if(unlockSetTick(card.dataset.card, idx, rowCountOf(card), loggedOf(card))) paintTick(card, idx);
      }
    });
  });
  const cw = document.getElementById('change-week-link');
  // The day bar is wider than a phone: keep the open day in sight.
  const bar = document.querySelector('.day-pills'), on = bar && bar.querySelector('.pill.active');
  if(on) bar.scrollLeft = on.offsetLeft - bar.offsetLeft - (bar.clientWidth - on.offsetWidth) / 2;
  if(cw) cw.onclick = () => { STATE.tab = "program"; render(); document.getElementById('week-control')?.scrollIntoView({ block: "start" }); };
  // Swap and the swap badge's Change link (ux §4.1).
  document.querySelectorAll('[data-swap-card]').forEach(b => {
    b.onclick = () => {
      const c = CARDS.get(b.dataset.swapCard);
      if(c) openSwapSheet({ exercise: c.exercise, slotId: c.slotId, planDate: c.planDate, origin: "today" });
    };
  });
  document.querySelectorAll('.skip-test').forEach(b => {
    b.onclick = () => { skipTest(b.dataset.week, b.dataset.lifts ? b.dataset.lifts.split(",") : null); render(); };
  });
  const setup = document.getElementById('setup-continue');
  if(setup) setup.onclick = () => startCheck();
  attachFinishedCard(openProgramSheet, renderMain);
  const raceOk = document.getElementById('race-after-ok');
  if(raceOk) raceOk.onclick = () => { changePlan({ type: "raceDate", date: null }); renderMain(); };
  const dismiss = document.getElementById('setup-dismiss');
  if(dismiss) dismiss.onclick = () => { persistMeta({ ...STATE.meta, setupCardDismissed: true }); renderMain(); };

  document.querySelectorAll('[data-day]').forEach(b=>{
    b.onclick = () => { STATE.selectedDay = b.dataset.day; STATE.notesEditing = null; renderMain(); };
  });
  attachDayNotes();
  document.querySelectorAll('[data-section]').forEach(h=>{
    h.onclick = () => {
      const k = h.dataset.section;
      const open = k === "wod" ? !!h.parentElement.querySelector('.section-body') : isOpen(k);
      STATE.open[k] = !open; renderMain();
    };
  });

  const confirmDelete = (c, what) => confirm(`Delete this ${what || c.name} entry?${!c.isTest ? "" : c.kind === "run"
    ? " Your paces and block position go back to what they were before this time trial."
    : " The max and block position go back to what they were before this test."}`);

  // After a log/update/delete re-renders the screen, keep keyboard and screen-reader
  // focus on the same card instead of dropping it to <body> (ux 9).
  const refocus = key => {
    const card = document.querySelector(`[data-card="${CSS.escape(key)}"]`);
    const t = card && (card.querySelector('.update-sets-btn, .update-text-btn, .update-run-btn, .log-sets-btn, .log-text-btn, .log-run-btn')
      || card.querySelector('button, input, [tabindex="0"]'));
    if(t) t.focus({ preventScroll: true });
  };

  // Set-based cards (lifts and accessories): log, update, or delete
  document.querySelectorAll('[data-card][data-extype="sets"]').forEach(el=>{
    const c = CARDS.get(el.dataset.card);
    if(!c) return;
    const logId = el.dataset.logid;
    const repUnit = c.repUnit === "m" || c.repUnit === "s" ? c.repUnit : undefined;
    // Added-load lifts (weighted pull-up) treat a blank as bodyweight only.
    const weightRequired = !(c.rx && c.rx.loadMode === "addedLoad");
    const logged = loggedOf(el);
    // Add a set (a copy of the last row) or remove the last one. Kept in the
    // card's draft and ticks until Log or Update; an added set comes ticked
    // on a logged card, or when other sets are ticked, so it's saved.
    const addBtn = el.querySelector('.add-set-btn');
    if(addBtn) addBtn.onclick = () => {
      const rows = rawSetRows(el);
      const ticks = setTicksFor(c.key, rows.length, logged);
      const last = rows[rows.length - 1] || {};
      STATE.drafts[c.key] = { rows: [...rows, { reps: last.reps, weight: last.weight }] };
      setSetTicks(c.key, [...ticks, logged != null || ticks.some(Boolean)]);
      renderMain();
      const card = document.querySelector(`[data-card="${CSS.escape(c.key)}"]`);
      card?.querySelector('.add-set-btn')?.focus({ preventScroll: true });
    };
    const removeBtn = el.querySelector('.remove-set-btn');
    if(removeBtn) removeBtn.onclick = () => {
      const rows = rawSetRows(el);
      STATE.drafts[c.key] = { rows: rows.slice(0, -1) };
      setSetTicks(c.key, setTicksFor(c.key, rows.length, logged).slice(0, -1));
      renderMain();
      refocus(c.key);
    };
    // Log records only the ticked rows when some (not all) are ticked.
    const logBtn = el.querySelector('.log-sets-btn');
    if(logBtn) logBtn.onclick = () => {
      const rows = rawSetRows(el);
      const r = readSets(rows, { repUnit, weightRequired, ticks: setTicksFor(c.key, rows.length) });
      if(r.errors.length) return showFormErrors(el, r.errors);
      const patch = LB.logSets(book(), c, r.sets, cardCtx(c));
      if(apply(patch)){ clearDraft(c.key); clearSetTicks(c.key); renderMain(); refocus(c.key); checkTestMax(c, patch.logs[0].id); }
    };
    // Update saves the ticked rows: the logged ones, any set ticked to add
    // it, minus any logged set unticked.
    const updBtn = el.querySelector('.update-sets-btn');
    if(updBtn && logId) updBtn.onclick = () => {
      const rows = rawSetRows(el);
      const r = readSets(rows, { repUnit, weightRequired, ticks: setTicksFor(c.key, rows.length, logged), onlyTicked: true });
      if(r.errors.length) return showFormErrors(el, r.errors);
      if(apply(LB.updateSetLog(book(), logId, c, r.sets, cardCtx(c)))){ clearDraft(c.key); clearSetTicks(c.key); renderMain(); refocus(c.key); checkTestMax(c, logId); }
    };
    const delBtn = el.querySelector('.delete-log-btn');
    if(delBtn && logId) delBtn.onclick = () => {
      if(confirmDelete(c)){ apply(LB.deleteLog(book(), logId)); clearDraft(c.key); clearSetTicks(c.key); renderMain(); refocus(c.key); }
    };
  });

  // Text-result cards (skills, conditioning): log, update, or delete
  document.querySelectorAll('[data-card][data-extype="result"]').forEach(el=>{
    const c = CARDS.get(el.dataset.card);
    if(!c) return;
    const input = el.querySelector('.result-input');
    const logId = el.dataset.logid;
    const empty = () => {
      if(input.value.trim()) return false;
      showFormErrors(el, [{ message: "Enter a result first." }], input);
      return true;
    };
    const logBtn = el.querySelector('.log-text-btn');
    if(logBtn) logBtn.onclick = () => {
      if(empty()) return;
      if(apply(LB.logResult(book(), c, input.value, cardCtx(c)))){ clearDraft(c.key); renderMain(); refocus(c.key); }
    };
    const updBtn = el.querySelector('.update-text-btn');
    if(updBtn && logId) updBtn.onclick = () => {
      if(empty()) return;
      if(apply(LB.updateTextLog(book(), logId, input.value, cardCtx(c)))){ clearDraft(c.key); renderMain(); refocus(c.key); }
    };
    const delBtn = el.querySelector('.delete-log-btn');
    if(delBtn && logId) delBtn.onclick = () => {
      if(confirmDelete(c)){ apply(LB.deleteLog(book(), logId)); clearDraft(c.key); renderMain(); refocus(c.key); }
    };
  });

  document.querySelectorAll('[data-card][data-extype="run"]').forEach(el=>{
    const c = CARDS.get(el.dataset.card);
    if(!c) return;
    const logId = el.dataset.logid;
    const err = el.querySelector('.run-error');
    const read = () => {
      const kmIn = parseDecimal(el.querySelector('.f-km').value);
      const km = kmIn.valid ? kmIn.value : NaN;
      const sec = parseTime(el.querySelector('.f-time').value);
      const notes = el.querySelector('.f-notes').value.trim();
      if(!(km > 0)){ err.textContent = "Enter the distance in km."; return null; }
      if(!sec){ err.textContent = "Enter the time as mm:ss (or h:mm:ss)."; return null; }
      // Anything outside 2:30-20:00 per km is almost certainly a typo (e.g. "4230" for 42:30).
      const pace = sec / km;
      if(pace < RUN_PACE_LIMITS.min || pace > RUN_PACE_LIMITS.max){ err.textContent = `That works out to ${fmtPace(pace)} - check the time is mm:ss, e.g. 42:30.`; return null; }
      return { km, sec, notes };
    };
    const logBtn = el.querySelector('.log-run-btn');
    if(logBtn) logBtn.onclick = () => { const v = read(); if(v && apply(LB.logRun(book(), c, v.km, v.sec, v.notes, cardCtx(c)))){ clearDraft(c.key); renderMain(); refocus(c.key); } };
    const updBtn = el.querySelector('.update-run-btn');
    if(updBtn && logId) updBtn.onclick = () => { const v = read(); if(v && apply(LB.updateRunLog(book(), logId, v.km, v.sec, v.notes, cardCtx(c)))){ clearDraft(c.key); renderMain(); refocus(c.key); } };
    const delBtn = el.querySelector('.delete-log-btn');
    if(delBtn && logId) delBtn.onclick = () => { if(confirmDelete(c, c.isTest ? "time trial" : "run")){ apply(LB.deleteLog(book(), logId)); clearDraft(c.key); renderMain(); refocus(c.key); } };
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

// The max check after a test is logged (audit S2): a result more than 15%
// from the current max waits for "Use it". The log is kept either way;
// "Fix it" goes back to the card to correct the numbers.
function checkTestMax(c, logId){
  if(!c.isTest || c.kind !== "lift" || !c.exercise) return;
  const p = (maxes()[c.exercise] || {}).pendingConfirm;
  if(!p || p.logId !== logId) return;
  const kg = n => `${Math.round(n * 10) / 10}`;
  openSheet({ title: t("today.maxCheck.title"),
    body: `<p class="small lh" style="margin:0">${esc(t(p.pct >= 0 ? "today.maxCheck.above" : "today.maxCheck.below", { pct: Math.abs(p.pct), tm: kg(p.from), kg: kg(p.kg) }))}</p>`,
    actions: [
      { label: t("today.maxCheck.fix"), kind: "ghost", onClick: () => {
        setTimeout(() => { const input = document.querySelector(`[data-card="${CSS.escape(c.key)}"] input`); if(input) input.focus(); }, 0);
      } },
      { label: t("today.maxCheck.use"), kind: "primary", onClick: () => { if(apply(LB.confirmTestMax(book(), logId))) renderMain(); } },
    ] });
}

// ---------- Copy text ----------
// Copy workout: what's logged for the day. Copy plan: the engine's planText
// for the day, plus the pasted WOD and journal notes.
export function dayCopyText(dayName){
  const date = dateFor(dayName);
  const day = dayPlan(dayName);
  const prog = activeProgram();
  const wk = weekText(day);
  const plan = G.planText(activeState(), engineProfile(), null, STATE.logs, date, { dayNotes: STATE.dayNotes });
  return buildDayCopyText(dayName, STATE.logs, STATE.journal, STATE.dayWods[date], {
    now: now(), date, plan,
    title: day.rest ? "Rest" : sessionTitle(day),
    context: `${prog.name}${wk ? ` - ${wk}` : ""}${day.weekType !== "W" && weekLabel(day.weekType) ? ` (${weekLabel(day.weekType)})` : ""}`,
    notes: STATE.dayNotes[dayName] || "",
    notesHeader: t("notes.copyHeader"),
  });
}

