// Today tab: one day of the plan from the program engine (sessionsForDate).
// The week bar moves a week at a time, the day strip picks the day, and each
// exercise is a row that opens in place to log (ux §6):
//   - the circle logs a row as planned, with Undo
//   - the first exercise still to log is open, and the next opens after a log
//   - last week can be looked at and filled in; coming weeks are a preview
// Below the work: the day's WOD and Copy workout / Copy plan.

import * as G from "../gen/index.js";
import { STATE, now, render, renderMain, activeState, activeProgram, engineProfile, dayPlan, weekPlan, position, thisWeekId, viewWeekId, selectedDate,
         todayKey, runGoal, book, ctx, apply, setTicksFor, toggleSetTick, unlockSetTick, setSetTicks, clearSetTicks, persistMeta, settingsFor, skipTest, changePlan } from "../state.js";
import { DAY_ORDER } from "../engine/dates.js";
import { parseTime, fmtPace, RUN_PACE_LIMITS } from "../engine/paces.js";
import { buildDayCopyText, dayHasLogged } from "../engine/copytext.js";
import * as LB from "../engine/logbook.js";
import { ICONS, chev, esc, fmtDate } from "./html.js";
import { CARDS, cardFor, partCard, loggedFor, isLoggable, tickStatus, logSetsLabel, quickLoggable, rawRows, setOptions } from "./cards.js";
import { renderWod, attachWodHandlers } from "./wod.js";
import { wireNumFields, wireTimeFields, rawSetRows, showFormErrors, copyToClipboard } from "./components.js";
import { readSets, parseDecimal } from "../engine/inputs.js";
import { renderDayNotes, attachDayNotes } from "./day-notes.js";
import { t } from "./strings.js";
import { openSheet, snackbar, hideSnackbar } from "./sheet.js";
import { openSwapSheet } from "./swap-sheet.js";
import { startCheck } from "./onboarding.js";
import { phaseOf, finishedCard, attachFinishedCard } from "./course.js";
import { openProgramSheet, openChangeWeek } from "./program-plan.js";
import { maxCheck } from "./entry-sheet.js";
import { openHistory } from "./history-sheet.js";
import { ts } from "./strings-setup.js";

const SHORT = d => d.slice(0, 3);
const WEEKS_AHEAD = 8;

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

// How far back the week arrows go: the week this program was started. Before
// that there's no plan of this program's to show.
function firstWeek(){
  const starts = ((activeState() || {}).events || []).filter(e => e.type === "start").map(e => e.weekId || G.weekIdAt(e.at)).sort();
  return starts.length && starts[0] < thisWeekId() ? starts[0] : thisWeekId();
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

// At most one plan message, in the ux §6.1 order: test week, deload, then
// taper/race. Its first sentence is the line you see; the rest opens under it.
// A test week starts open (it says which day holds which test), a deload or
// taper starts closed. "Not tested this block" goes with the test message.
function noteBox(cls, text, { extra = "", open = false, id } = {}){
  const i = text.indexOf(". ");
  const lead = i > 0 ? text.slice(0, i) : text.replace(/\.$/, ""), rest = i > 0 ? text.slice(i + 2) : "";
  const body = (rest ? `<p>${esc(rest)}</p>` : "") + extra;
  if(!body) return `<div class="note ${cls} plan-banner"><div class="note-h">${esc(lead)}</div></div>`;
  const on = STATE.open[id] ?? open;
  return `<details class="note ${cls} plan-banner" data-note="${esc(id)}" ${on ? "open" : ""}><summary>${esc(lead)}${chev()}</summary><div class="note-b">${body}</div></details>`;
}
const line = text => `<p>${esc(text)}</p>`;
function planBanner(day, viewOnly){
  const pos = position(day.date);
  const t = bannerWords(pos);
  const id = kind => `note:${day.weekId}:${kind}`;
  const notTested = day.notTestedThisBlock && day.notTestedThisBlock.length
    ? line(t("today.notTested", { names: [...new Set(day.notTestedThisBlock.map(c => niceName(c)))].join(", ") })) : "";
  // "Skip the test" on an overdue test week (audit M7).
  const skip = lifts => viewOnly ? "" : `<button type="button" class="btn btn-ghost auto skip-test" data-week="${esc(day.weekId)}"${lifts ? ` data-lifts="${esc(lifts.join(","))}"` : ""}>${esc(t("today.test.skip"))}</button>`;
  if(pos && pos.staggered){
    const lifts = pos.testLifts || [];
    const open = (day.testOpenLifts || []).map(l => liftName(l));
    const openText = open.length ? t("today.test.liftsOpen", { lifts: open.join(", ") }) : "";
    if(lifts.length){
      const late = lifts.filter(l => pos.perLift[l] && pos.perLift[l].overdue && !pos.perLift[l].testSkipped);
      const skipped = lifts.filter(l => pos.perLift[l] && pos.perLift[l].testSkipped).map(l => liftName(l));
      const plan = testPlan(weekPlan(day.weekId), lifts) || "Any day this week";
      return noteBox("test", t("today.test.lifts", { lifts: lifts.map(l => liftName(l)).join(", "), plan }), { id: id("test"), open: true,
        extra: (late.length ? line(t("today.test.liftsOverdue", { lifts: late.map(l => liftName(l)).join(", ") })) + skip(late) : "")
          + (skipped.length ? line(t("today.test.liftsSkipped", { lifts: skipped.join(", ") })) : "") + (openText ? line(openText) : "") + notTested });
    }
    return openText ? noteBox("", openText, { id: id("open"), open: true }) : "";
  }
  if(day.testOpen) return noteBox("", t("today.test.open"), { id: id("open"), open: true });
  if(day.weekType === "X"){
    if(day.testSkipped) return noteBox("", t("today.test.skipped"), { id: id("skipped") });
    if(day.overdue) return noteBox("warn", t("today.test.overdue"), { id: id("overdue"), open: true, extra: skip(null) + notTested });
    const plan = testPlan(weekPlan(day.weekId)) || "Tests through the week";
    return noteBox("test", t(day.courseWeek ? "today.test.course" : "today.test", { plan }), { id: id("test"), open: true, extra: notTested });
  }
  if(day.weekType === "D") return noteBox("", t("today.deload"), { id: id("deload") });
  if(day.weekType === "T") return noteBox("", t("today.taper"), { id: id("taper") });
  // Race week until race day; after it (or with the date cleared) the post-race card speaks.
  if(day.weekType === "R") return day.daysToRace >= 0 ? noteBox("test", t("today.race"), { id: id("race"), open: true }) : "";
  const phase = day.courseWeek && !day.rest && phaseOf(day.courseWeek);
  if(phase) return noteBox("", `${phase.label}. ${phase.text}`, { id: id("phase"), open: true });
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
  return `<div class="card setup-card flex-gap">
    <div class="small" style="flex:1">${esc(ts("upg.card"))}</div>
    <button class="btn btn-ghost auto" id="setup-continue">${esc(ts("upg.card.action"))}</button>
    <button class="iconbtn" id="setup-dismiss" aria-label="${esc(ts("upg.card.dismiss"))}">${ICONS.x}</button></div>`;
}

// After a Hyrox race (ux 7.3): the day after, Today says so and Got it clears the
// date. The engine already ignores a race date that has passed, so the plan is
// normal training either way; nothing is written until the user taps.
function raceAfterCard(){
  const rd = (settingsFor().hyrox || {}).raceDate;
  if(!rd || rd >= todayKey()) return "";
  return `<div class="card race-after flex-gap">
    <div class="small" style="flex:1">${esc(ts("race.after", { date: fmtDate(`${rd}T12:00:00`) }))}</div>
    <button class="btn btn-ghost auto" id="race-after-ok">${esc(ts("race.after.ok"))}</button></div>`;
}

// ---------- The screen ----------

const dayNum = key => Number(key.slice(8));
const longDate = key => new Date(`${key}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
const shortDate = key => new Date(`${key}T12:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" });

// The week: its place in the block (tap to change it) and the arrows.
function weekBar(day){
  const off = STATE.weekOffset || 0, pos = position(day.date);
  const type = day.weekType !== "W" && !(pos && pos.staggered) ? weekLabel(day.weekType) : "";
  const wk = weekText(day) || t("today.thisWeek");
  const range = `${shortDate(day.weekId)} - ${shortDate(G.addDays(day.weekId, 6))}`;
  const typeText = /week/i.test(type) || !type ? type : `${type} week`;
  const label = off
    ? `<div class="wk-label"><b>${esc(off === -1 ? t("today.lastWeek") : off === 1 ? t("today.nextWeek") : range)}</b><span>${esc([Math.abs(off) === 1 ? range : "", weekText(day), typeText].filter(Boolean).join(" \u00b7 "))}</span></div>`
    : `<button type="button" class="wk-label" id="change-week-link" aria-label="${esc(`${wk}. ${t("today.changeWeek")}`)}"><b>${esc(wk)}${ICONS.chevron}</b><span>${esc([activeProgram().name, typeText].filter(Boolean).join(" \u00b7 "))}</span></button>`;
  return `<div class="wk-bar">${label}<div class="wk-nav">
      ${off ? `<button type="button" class="btn btn-ghost auto" id="week-today">${esc(t("today.back"))}</button>` : ""}
      <button type="button" class="iconbtn prev" data-week-move="-1" aria-label="${esc(t("today.prevWeek"))}" ${viewWeekId() <= firstWeek() ? "disabled" : ""}>${ICONS.chevron}</button>
      <button type="button" class="iconbtn" data-week-move="1" aria-label="${esc(t("today.nextWeek"))}" ${off >= WEEKS_AHEAD ? "disabled" : ""}>${ICONS.chevron}</button></div></div>`;
}

// Seven days with their dates; a dot for planned work, a tick once it's all logged.
function dayStrip(week){
  return `<div class="days" role="group" aria-label="${esc(t("today.days"))}">${DAY_ORDER.map((d, i) => {
    const dp = week[i], pr = dp.rest ? null : dayProgress(dp);
    const done = pr && pr.total && pr.done === pr.total, isNow = dp.date === todayKey(), on = d === STATE.selectedDay;
    const state = dp.rest ? "rest" : done ? "all logged" : pr.done ? `${pr.done} of ${pr.total} logged` : sessionTitle(dp);
    return `<button type="button" class="day ${on ? "on" : ""} ${isNow ? "now" : ""} ${dp.rest ? "rest" : ""}" data-day="${esc(d)}" aria-pressed="${on}"
      aria-label="${esc(`${longDate(dp.date)}${isNow ? ", today" : ""}, ${state}`)}"><span class="dl">${SHORT(d)}</span><span class="dn">${dayNum(dp.date)}</span>
      <span class="ds" aria-hidden="true">${dp.rest ? "" : done ? ICONS.check : `<i class="${pr.done ? "part" : ""}"></i>`}</span></button>`;
  }).join("")}</div>`;
}

// Which row is open when none has been opened by hand: the one after the
// last you logged, else the first still to log. Only in this week.
const nextKeyFor = date => `next:${date}`;
function defaultOpen(cards, date){
  if(STATE.weekOffset) return null;
  const todo = cards.filter(c => isLoggable(c) && !loggedFor(c));
  const next = todo.find(c => c.key === STATE.openCards[nextKeyFor(date)]) || todo[0];
  return next ? next.key : null;
}

export function renderToday(){
  CARDS.clear();
  const date = selectedDate(), off = STATE.weekOffset || 0, preview = off > 0;
  const day = dayPlan(date), week = weekPlan(day.weekId), goal = runGoal();
  const bouts = new Set(day.sessions.map(x => x.boutVisit));
  const sessions = day.sessions.map(x => ({ x, cards: x.parts.map(p => cardFor(day, x, p)) }));
  const todo = off ? [] : stillToDoCards(day);
  const all = [...sessions.flatMap(s => s.cards), ...todo];
  const openKey = defaultOpen(all, date);
  const view = c => ({ open: STATE.openCards[c.key] ?? c.key === openKey, preview });
  const list = cards => `<div class="exs">${cards.map(c => partCard(c, goal, view(c))).join("")}</div>`;
  const pr = dayProgress(day);

  let html = weekBar(day) + dayStrip(week);
  html += `<div class="today-h"><h1>${esc(day.rest ? t("rest.title") : sessionTitle(day))}</h1>
    <p class="day-context"><span>${esc(longDate(date))}</span>${pr.total && !preview ? `<span class="${pr.done === pr.total ? "good" : ""}">${esc(pr.done === pr.total ? t("today.allLogged") : t("today.logged", { done: pr.done, total: pr.total }))}</span>` : ""}</p>
    ${pr.total && !preview ? `<div class="prog-line" aria-hidden="true"><i style="width:${Math.round(100 * pr.done / pr.total)}%"></i></div>` : ""}</div>`;

  // The tests are done: the results card takes the test-week message's place.
  const finished = off ? "" : finishedCard({ dismissable: true });
  html += (off ? "" : raceAfterCard()) + finished + (finished && day.weekType === "X" ? "" : planBanner(day, !!off) || (off ? "" : setupCard()));
  if(preview && !day.rest) html += `<p class="hint">${esc(t("today.preview"))}</p>`;

  // Warm-up and rehab notes for this weekday, above the work.
  html += renderDayNotes(STATE.selectedDay, "today", !day.rest);

  if(day.rest){
    const next = nextSession(day);
    html += `<div class="card rest-card">${esc(t("rest.body"))}${next ? `<div class="small" style="margin-top:4px">${esc(t("rest.next", next))}</div>` : ""}</div>`;
  } else {
    for(const { x, cards } of sessions){
      const loggable = cards.filter(isLoggable), done = loggable.filter(c => loggedFor(c)).length;
      const bout = bouts.size > 1 ? `${x.boutVisit === 1 ? t("today.am") : t("today.pm")} \u00b7 ` : "";
      if(sessions.length > 1) html += `<div class="ses-h"><h2>${esc(bout + x.label)}</h2>${loggable.length && !preview ? `<span>${esc(t("today.logged", { done, total: loggable.length }))}</span>` : ""}</div>`;
      // A session moved for a test (audit M3).
      if(x.movedFrom != null) html += `<p class="hint">${esc(t("today.movedFrom", { weekday: DAY_ORDER[x.movedFrom] }))}</p>`;
      html += list(cards);
    }
  }

  // ----- Tests postponed earlier this week (ux §4.4) -----
  if(todo.length){
    html += `<div class="ses-h"><h2>${esc(t("card.stillToDo"))}</h2><span>${esc(t("today.logged", { done: todo.filter(c => loggedFor(c)).length, total: todo.length }))}</span></div>`;
    html += `<div class="exs">${todo.map(c => `<div class="ex-from still-from">${esc(c.open ? bannerWords(null)("card.stillToDo.open") : t("card.stillToDo.from", { weekday: DAY_ORDER[G.weekdayOf(c.fromDate)] }))}</div>${partCard(c, goal, view(c))}`).join("")}</div>`;
  }

  // ----- The day's WOD, then Copy workout / Copy plan: plain text for any app -----
  const logged = dayHasLogged(STATE.selectedDay, STATE.logs, off ? null : STATE.dayWods[date], copyNow(date), date);
  html += `<div class="day-tools">${off ? "" : renderWod(date)}
    <button type="button" class="quiet" id="copy-workout-btn">${ICONS.copy}<span id="copy-workout-label">${esc(t(logged ? "copy.workout" : "copy.plan"))}</span></button></div>`;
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

// ---------- Logging ----------

// How many of a set card's rows are in its log (null when it isn't logged).
const loggedOf = card => card.dataset.logged != null ? parseInt(card.dataset.logged, 10) : null;
const rowCountOf = card => card.querySelectorAll('.setrow[data-set]').length;
const cardEl = key => document.querySelector(`[data-card="${CSS.escape(key)}"]`);

// Show one row's tick as the state has it, the card's progress line and what
// the Log button will save.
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
    prog.className = `tick-progress ${st.tone}`;
  }
  const log = card.querySelector('.log-sets-btn'), c = CARDS.get(key);
  if(log && c && !c.isTest) log.textContent = logSetsLabel(ticks);
  const circle = card.querySelector('.ex-c');
  if(circle && logged == null) circle.classList.toggle('part', ticks.some(Boolean));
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

// Typing a new weight in a set carries it down to the later sets that still
// hold the old one and aren't ticked, so a change is typed once. Only before
// the card is logged: a logged set changes only when it's edited itself.
function wireWeightCarry(card){
  if(loggedOf(card) != null) return;
  const inputs = [...card.querySelectorAll('.setrow[data-set] .f-weight')];
  inputs.forEach((inp, i) => {
    let follow = [];
    inp.addEventListener('focus', () => {
      follow = inputs.slice(i + 1).filter(el => el.value === inp.value && !el.closest('.setrow').classList.contains('ticked'));
    });
    inp.addEventListener('input', () => { follow.forEach(el => { el.value = inp.value; }); });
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

// The logbook context for a card: its planned day, and a fresh id. Work
// filled in for an earlier week is dated to the day it was planned (noon), so
// history, maxes and "last time" read it in the right order. Edits are
// stamped with the real time.
const editCtx = c => ({ ...ctx(), day: c.day, date: c.planDate });
function logCtx(c){
  const past = c.weekId && c.weekId < thisWeekId();
  return { ...editCtx(c), id: LB.uid(now()), ...(past ? { now: new Date(`${c.planDate}T12:00:00`) } : {}) };
}
// "This day, this week" for the copied text, when looking at another week.
const copyNow = date => G.weekIdAt(date) === thisWeekId() ? now() : new Date(`${date}T12:00:00`);

// A card was logged, changed or removed: close it, redraw, and keep the row
// in sight with the keyboard focus on it (ux 9).
function settle(key, { open = null } = {}){
  delete STATE.openCards[key];
  if(open != null) STATE.openCards[key] = open;
  clearDraft(key); clearSetTicks(key);
  renderMain();
  show(key);
}
function show(key){
  const el = cardEl(key);
  if(!el) return;
  el.querySelector('.ex-main')?.focus({ preventScroll: true });
  if(el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: "start" });
}
// After a log, the next exercise down that's still to do opens.
function openNextAfter(key){
  const keys = [...CARDS.keys()], from = keys.indexOf(key);
  const next = keys.slice(from + 1).find(k => !loggedFor(CARDS.get(k)));
  if(next) STATE.openCards[nextKeyFor(selectedDate())] = next;
}

// Save a new entry for a card, with Undo. Returns its id, or null.
function save(c, patch, { undo = true } = {}){
  const draft = STATE.drafts[c.key], ticks = STATE.setTicks[c.key], wasOpen = STATE.openCards[c.key];
  const before = new Set(STATE.logs.map(l => l.id));
  if(!apply(patch)) return null;
  const id = STATE.logs.find(l => !before.has(l.id))?.id;
  openNextAfter(c.key);
  settle(c.key);
  if(undo) snackbar(t("card.saved", { name: c.name }), { label: t("common.undo"), onClick: () => {
    apply(LB.deleteLog(book(), id));
    settle(c.key, { open: wasOpen ?? null });
    if(draft) STATE.drafts[c.key] = draft;
    if(ticks) setSetTicks(c.key, ticks);
    delete STATE.openCards[nextKeyFor(selectedDate())];
    renderMain(); show(c.key);
  } });
  return id;
}
function saveEdit(c, logId, patch){
  const old = STATE.logs.find(l => l.id === logId);
  if(!apply(patch)) return false;
  settle(c.key);
  if(!c.isTest) snackbar(t("card.updated", { name: c.name }), { label: t("common.undo"), onClick: () => { apply(LB.restoreLog(book(), old)); settle(c.key); } });
  return true;
}
// Delete straight away with Undo, in place of a browser pop-up.
function remove(c, logId){
  const at = STATE.logs.findIndex(l => l.id === logId), gone = STATE.logs[at];
  if(!gone || !apply(LB.deleteLog(book(), logId))) return;
  settle(c.key);
  const msg = !c.isTest ? "card.deleted" : c.kind === "run" ? "card.deleted.timeTrial" : "card.deleted.test";
  snackbar(t(msg, { name: c.name }), { label: t("common.undo"), onClick: () => { apply(LB.restoreLog(book(), gone, at)); settle(c.key); } });
}

// Readers for what's typed into an open card: the values, or null with the
// problem shown on the card.
function readRun(el){
  const err = el.querySelector('.run-error'), bad = m => { err.textContent = m; return null; };
  const kmIn = parseDecimal(el.querySelector('.f-km').value), km = kmIn.valid ? kmIn.value : NaN;
  const sec = parseTime(el.querySelector('.f-time').value);
  if(!(km > 0)) return bad("Enter the distance in km.");
  if(!sec) return bad("Enter the time as mm:ss (or h:mm:ss).");
  // Anything outside 2:30-20:00 per km is almost certainly a typo (e.g. "4230" for 42:30).
  const pace = sec / km;
  if(pace < RUN_PACE_LIMITS.min || pace > RUN_PACE_LIMITS.max) return bad(`That works out to ${fmtPace(pace)} - check the time is mm:ss, e.g. 42:30.`);
  return { km, sec, notes: el.querySelector('.f-notes').value.trim() };
}
// A test needs its number; anything else can be logged as just "Done".
function readResult(el, c){
  const input = el.querySelector('.result-input'), v = input.value.trim();
  if(v || !c.isTest) return v || t("card.result.done");
  showFormErrors(el, [{ message: "Enter a result first." }], input);
  return null;
}

// One tap on the circle: log the row as planned (with anything already typed
// into it), or open it when it needs a number first.
function quickLog(c){
  if(!quickLoggable(c)) return toggle(c, true);
  if(c.kind === "lift" || c.kind === "accessory"){
    const rows = rawRows(c);
    const r = readSets(rows, { ...setOptions(c), ticks: setTicksFor(c.key, rows.length) });
    save(c, LB.logSets(book(), c, r.sets, logCtx(c)));
  } else save(c, LB.logResult(book(), c, (STATE.drafts[c.key] || {}).result || t("card.result.done"), logCtx(c)));
}
function toggle(c, focusField = false){
  const el = cardEl(c.key), open = el.classList.contains('open');
  if(open && focusField){ el.querySelector('.ex-b input:not(.settick)')?.focus(); return; }
  STATE.openCards[c.key] = !open;
  renderMain();
  const now = cardEl(c.key);
  now?.querySelector('.ex-main')?.focus({ preventScroll: true });
  if(now && !open && now.getBoundingClientRect().top < 0) now.scrollIntoView({ block: "start" });
}

function wireCard(el){
  const c = CARDS.get(el.dataset.card);
  if(!c) return;
  const on = (sel, fn) => { const b = el.querySelector(sel); if(b) b.onclick = fn; };
  const logId = el.dataset.logid, logged = loggedOf(el), opt = setOptions(c);
  on('[data-toggle]', () => toggle(c));
  on('[data-quick]', () => quickLog(c));
  on('[data-swap-card]', () => openSwapSheet({ exercise: c.exercise, slotId: c.slotId, planDate: c.planDate, origin: "today" }));
  wireWeightCarry(el);
  el.addEventListener('input', e => {
    if(e.target.classList) e.target.classList.remove('invalid');
    if(!(e.target.matches && e.target.matches('input:not(.settick)'))) return;
    saveDraft(el);
    // Changing a logged set's reps or weight unlocks its tick (ux: back to
    // the normal colour, so it can be ticked or unticked before Update).
    const row = e.target.closest('.setrow[data-set]');
    if(row && logged != null){
      const idx = parseInt(row.dataset.set, 10);
      if(unlockSetTick(c.key, idx, rowCountOf(el), logged)) paintTick(el, idx);
    }
  });

  // Add a set (a copy of the last row) or remove the last one. Kept in the
  // card's draft and ticks until Log or Update; an added set comes ticked on
  // a logged card, or when other sets are ticked, so it's saved.
  const redraw = focus => { STATE.openCards[c.key] = true; renderMain(); cardEl(c.key)?.querySelector(focus)?.focus({ preventScroll: true }); };
  on('.add-set-btn', () => {
    const rows = rawSetRows(el), ticks = setTicksFor(c.key, rows.length, logged), last = rows[rows.length - 1] || {};
    STATE.drafts[c.key] = { rows: [...rows, { reps: last.reps, weight: last.weight }] };
    setSetTicks(c.key, [...ticks, logged != null || ticks.some(Boolean)]);
    redraw('.add-set-btn');
  });
  on('.remove-set-btn', () => {
    const rows = rawSetRows(el);
    STATE.drafts[c.key] = { rows: rows.slice(0, -1) };
    setSetTicks(c.key, setTicksFor(c.key, rows.length, logged).slice(0, -1));
    redraw('.add-set-btn');
  });

  // Log records only the ticked rows when some (not all) are ticked; Update
  // saves the ticked rows: the logged ones, any set ticked to add it, minus
  // any logged set unticked.
  on('.log-sets-btn', () => {
    const rows = rawSetRows(el), r = readSets(rows, { ...opt, ticks: setTicksFor(c.key, rows.length) });
    if(r.errors.length) return showFormErrors(el, r.errors);
    const id = save(c, LB.logSets(book(), c, r.sets, logCtx(c)), { undo: !c.isTest });
    if(id) checkTest(c, id);
  });
  on('.update-sets-btn', () => {
    const rows = rawSetRows(el), r = readSets(rows, { ...opt, ticks: setTicksFor(c.key, rows.length, logged), onlyTicked: true });
    if(r.errors.length) return showFormErrors(el, r.errors);
    if(saveEdit(c, logId, LB.updateSetLog(book(), logId, c, r.sets, editCtx(c)))) checkTest(c, logId);
  });
  on('.log-text-btn', () => { const v = readResult(el, c); if(v) save(c, LB.logResult(book(), c, v, logCtx(c)), { undo: !c.isTest }); });
  on('.update-text-btn', () => { const v = readResult(el, c); if(v) saveEdit(c, logId, LB.updateTextLog(book(), logId, v, editCtx(c))); });
  on('.log-run-btn', () => { const v = readRun(el); if(v) save(c, LB.logRun(book(), c, v.km, v.sec, v.notes, logCtx(c)), { undo: !c.isTest }); });
  on('.update-run-btn', () => { const v = readRun(el); if(v) saveEdit(c, logId, LB.updateRunLog(book(), logId, v.km, v.sec, v.notes, editCtx(c))); });
  on('.delete-log-btn', () => remove(c, logId));
}

// A test far from the current max asks before it's used; Fix it reopens the card.
const checkTest = (c, id) => maxCheck(id, () => { STATE.openCards[c.key] = true; renderMain(); cardEl(c.key)?.querySelector('.ex-b input:not(.settick)')?.focus(); });

// Show a day or a week. What was opened by hand on the last one is forgotten.
function goTo(fn, focus){
  fn();
  STATE.notesEditing = null;
  STATE.openCards = {};
  hideSnackbar();
  renderMain();
  document.querySelector(focus)?.focus({ preventScroll: true });
}

export function attachTodayHandlers(){
  wireNumFields();
  wireTimeFields();
  wireSetTicks();
  document.querySelectorAll('[data-card]').forEach(wireCard);
  const click = (id, fn) => { const b = document.getElementById(id); if(b) b.onclick = fn; };

  click('change-week-link', () => openChangeWeek());
  click('week-today', () => goTo(() => { STATE.weekOffset = 0; STATE.selectedDay = DAY_ORDER[G.weekdayOf(todayKey())]; }, '#change-week-link'));
  document.querySelectorAll('[data-history]').forEach(b => { b.onclick = () => openHistory(JSON.parse(b.dataset.history)); });
  document.querySelectorAll('[data-week-move]').forEach(b => {
    b.onclick = () => goTo(() => { STATE.weekOffset = (STATE.weekOffset || 0) + Number(b.dataset.weekMove); }, `[data-week-move="${b.dataset.weekMove}"]`);
  });
  document.querySelectorAll('[data-day]').forEach(b => { b.onclick = () => goTo(() => { STATE.selectedDay = b.dataset.day; }, `[data-day="${b.dataset.day}"]`); });
  document.querySelectorAll('[data-note]').forEach(d => { d.ontoggle = () => { STATE.open[d.dataset.note] = d.open; }; });

  document.querySelectorAll('.skip-test').forEach(b => {
    b.onclick = () => { skipTest(b.dataset.week, b.dataset.lifts ? b.dataset.lifts.split(",") : null); render(); };
  });
  click('setup-continue', () => startCheck());
  click('setup-dismiss', () => { persistMeta({ ...STATE.meta, setupCardDismissed: true }); renderMain(); });
  attachFinishedCard(openProgramSheet, renderMain);
  click('race-after-ok', () => { changePlan({ type: "raceDate", date: null }); renderMain(); });
  attachDayNotes();
  attachWodHandlers();

  const copyBtn = document.getElementById('copy-workout-btn');
  if(copyBtn) copyBtn.onclick = async () => {
    const labelEl = document.getElementById('copy-workout-label');
    const text = dayCopyText(selectedDate());
    if(!await copyToClipboard(text)){
      openSheet({ title: labelEl.textContent,
        body: `<p class="small lh" style="margin-bottom:10px">${esc(t("copy.fail"))}</p><textarea class="sheet-text" readonly>${esc(text)}</textarea>`,
        actions: [{ label: t("common.done"), kind: "ghost" }] });
      return;
    }
    // Show "Copied" briefly, then put the label back - no re-render, so
    // nothing typed into the cards is lost.
    const before = copyBtn.classList.contains('copied') ? copyBtn._label : labelEl.textContent;
    copyBtn._label = before;
    copyBtn.classList.add('copied');
    copyBtn.querySelector('svg').outerHTML = ICONS.check;
    labelEl.textContent = t("copy.done");
    clearTimeout(copyBtn._t);
    copyBtn._t = setTimeout(() => {
      copyBtn.classList.remove('copied');
      copyBtn.querySelector('svg').outerHTML = ICONS.copy;
      labelEl.textContent = before;
    }, 1600);
  };
}

// ---------- Copy text ----------
// Copy workout: what's logged for the day. Copy plan: the engine's planText
// for the day, plus the pasted WOD and journal notes.
export function dayCopyText(date = selectedDate()){
  const day = dayPlan(date), dayName = DAY_ORDER[G.weekdayOf(date)];
  const prog = activeProgram();
  const wk = weekText(day);
  const plan = G.planText(activeState(), engineProfile(), null, STATE.logs, date, { dayNotes: STATE.dayNotes });
  return buildDayCopyText(dayName, STATE.logs, STATE.journal, STATE.dayWods[date], {
    now: copyNow(date), date, plan,
    title: day.rest ? "Rest" : sessionTitle(day),
    context: `${prog.name}${wk ? ` - ${wk}` : ""}${day.weekType !== "W" && weekLabel(day.weekType) ? ` (${weekLabel(day.weekType)})` : ""}`,
    notes: STATE.dayNotes[dayName] || "",
    notesHeader: t("notes.copyHeader"),
  });
}
