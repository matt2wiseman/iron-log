// Exercises on the Today tab, one row per planned part (js/gen
// sessionsForDate): lift, accessory, run, skill, conditioning and note.
// A row shows the name and the work; tapping it opens the details and the
// fields in place. Each function returns an HTML string; handlers live in
// today.js. Every rendered row is kept in CARDS by its key, so handlers look
// it up instead of parsing JSON out of an attribute.
//
// A card's key is `${planDate}|${slotId}`: the same session can appear twice
// in a week (an easy run on Tuesday and Friday), so the slot alone is not
// enough. Drafts, set ticks and the open state use the same key.

import * as G from "../gen/index.js";
import { STATE, now, setTicksFor, maxes, position, currentPaces, activeProgram, weekPlan, dayPlan, thisWeekId } from "../state.js";
import { logLine } from "../engine/copytext.js";
import { fmtTime } from "../engine/paces.js";
import { readSets } from "../engine/inputs.js";
import { cardFor, logForCard, lastLogFor } from "../engine/logbook.js";

export { cardFor };
import { ICONS, chev, esc, fmtDate, numInput, pretty } from "./html.js";
import { roleChip, cardRole, rirLine, lpCue, cueLine } from "./prescription.js";
import { t } from "./strings.js";
import { ts } from "./strings-setup.js";
import { swapBadge, swapButton } from "./swap-sheet.js";
import { condSwappable } from "./swap-cond.js";

export const CARDS = new Map();
const register = card => { CARDS.set(card.key, card); };

// Values typed into a card but not yet logged survive re-renders (logging
// another card, switching day, closing the row) until this card is logged
// or the calendar day changes. See saveDraft in today.js.
const draftFor = key => (STATE.drafts && STATE.drafts[key]) || {};
const repsOf = r => Array.isArray(r) ? r[0] : r;
const weekOf = d => G.weekIdAt(d);

// This card's entry this week, if logged. plannedDates tells a slot planned
// on several days this week (hybrid easy runs, Hyrox race week) apart from a
// session moved to another day after logging.
export const plannedDatesIn = weekId => slotId => weekPlan(weekId).filter(d => d.sessions.some(s => s.parts.some(p => p.slotId === slotId))).map(d => d.date);
export const loggedFor = card => logForCard(STATE.logs, card, { weekOf, plannedDates: card.weekId ? plannedDatesIn(card.weekId) : null });
export const isLoggable = part => part.kind !== "note";

// The line under the sets when ticks need explaining. Always rendered (blank
// when there's nothing to say) so the tick handler has an element to update.
// `logged` is how many rows are in the card's log, null when it isn't logged
// (state.js setTicksFor).
export function tickStatus(ticks, logged = null){
  const count = ticks.length, done = ticks.filter(Boolean).length;
  if(logged == null) return { text: "", tone: "" };       // the Log button says how many sets it saves
  // A logged card: ticks are what Update saves.
  const changed = count < logged || ticks.some((v, i) => i < logged ? v !== "logged" : v === true);
  if(changed) return { text: `${done} of ${count} sets ticked. Tap Update to save.`, tone: "accent" };
  if(count > logged) return { text: `${logged} of ${count} sets logged. Tick a set and tap Update to add it.`, tone: "muted" };
  return { text: "", tone: "" };
}
export function tickProgress(key, count, logged = null){
  const s = tickStatus(setTicksFor(key, count, logged), logged);
  return `<div class="tick-progress ${s.tone}" role="status">${esc(s.text)}</div>`;
}

// What the Log button will save: "Log 4 sets", or "Log 3 of 4 sets" when only
// some are ticked, so a missed tick is seen before it's logged.
export function logSetsLabel(ticks, verb = "Log"){
  const n = ticks.length, done = ticks.filter(Boolean).length;
  const sets = x => `${x} set${x === 1 ? "" : "s"}`;
  return done && done < n ? `${verb} ${done} of ${sets(n)}` : `${verb} ${sets(n)}`;
}

// One row per set. On a logged card the logged sets keep their tick in the
// logged colour (locked until the set is edited or the tick tapped); sets
// not in the log show unticked and dimmed, ready to be ticked and added.
// "Add set" adds a row; "Remove set" shows once there are more rows than
// planned (or logged).
export function setRows(card, prefill, { weight = true, weightLabel = "Weight (kg)", logged = null, planned = prefill.length, repsLabel = null } = {}){
  const count = prefill.length;
  const ticks = setTicksFor(card.key, count, logged);
  const unitLbl = repsLabel || (card.repUnit === "m" ? "Metres" : card.repUnit === "s" ? "Seconds" : "Reps");
  let rows = `<div class="setrow head"><div></div><div></div>
    <div class="lbl">${unitLbl}${card.perSide ? " a side" : ""}</div><div class="lbl">${weight ? esc(weightLabel) : "&nbsp;"}</div></div>`;
  for(let i=0;i<count;i++){
    const p = prefill[i] || {};
    const lock = ticks[i] === "logged";
    const cls = [ticks[i] ? "ticked" : "", lock ? "logged" : "", logged != null && !ticks[i] ? "unlogged" : ""].filter(Boolean).join(" ");
    rows += `<div class="setrow ${cls}" data-set="${i}">
      <label class="tickhit"><input type="checkbox" class="settick${lock ? " logged" : ""}" data-tickidx="${i}" ${ticks[i]?'checked':''} aria-label="Set ${i+1} ${lock ? "logged" : "done"}"/></label>
      <div class="setno">${i+1}</div>
      ${numInput('f-reps', p.reps ?? repsOf(card.reps) ?? '', '', `aria-label="Set ${i+1} ${esc(unitLbl.toLowerCase())}"`)}
      ${weight ? numInput('f-weight', p.weight || p.weight === 0 ? p.weight : '', '-', `aria-label="Set ${i+1} ${esc(weightLabel.toLowerCase())}"`) : `<div class="bw-cell">bodyweight</div>`}
    </div>`;
  }
  const canRemove = count > Math.max(1, planned, logged || 0);
  rows += `<div class="set-tools">
      <button type="button" class="linkbtn add-set-btn">+ Add set</button>
      ${canRemove ? `<button type="button" class="linkbtn remove-set-btn">Remove set ${count}</button>` : ''}
    </div>`;
  return rows;
}

// The rows of a logged card: its logged sets, then any planned sets it
// doesn't hold (logging 3 of 4 leaves set 4 to tick and add with Update).
function loggedRows(already, planned){
  const sets = already.setDetails || [];
  return [...sets, ...planned.slice(sets.length)];
}
// How many of a logged card's rows are in its log.
const loggedCount = (already, rows) => !already ? null : (already.setDetails && already.setDetails.length) || rows.length;

const rep = (n, row) => Array.from({ length: Math.max(1, n || 1) }, () => ({ ...row }));

// The rows a lift card starts with: top set(s) then back-off sets where the
// engine gives them, else sets x reps at the prescribed weight.
function plannedLiftRows(rx, last){
  // Bodyweight: as many as you can, so last time's reps are the ones to beat.
  if(rx.model === "bodyweight") return rep(rx.sets, {}).map((_, i) => ({ reps: rx.isTest ? '' : last?.setDetails?.[i]?.reps ?? last?.setDetails?.at(-1)?.reps ?? '', weight: '' }));
  // An AMRAP check-in starts with the reps blank: a prefilled "1" logged as
  // is would read as a one-rep max at the LP weight (release QA).
  if(rx.isTest && rx.testProtocol === "amrap") return rep(rx.sets, { reps: '', weight: rx.kg ?? '' });
  if(rx.top && rx.backoff) return [...rep(rx.top.sets, { reps: repsOf(rx.top.reps), weight: rx.top.kg ?? '' }),
                                   ...rep(rx.backoff.sets, { reps: repsOf(rx.backoff.reps), weight: rx.backoff.kg ?? '' })];
  return rep(rx.sets, { reps: repsOf(rx.reps), weight: rx.kg ?? '' });
}
function plannedAccessoryRows(rx, last){
  const lastSets = last && last.setDetails ? last.setDetails : [];
  // After a weight increase the reps start again from the bottom of the range.
  return rep(rx.sets, {}).map((_, i) => ({
    reps: rx.outcome === "up" ? repsOf(rx.reps) : lastSets[i]?.reps ?? repsOf(rx.reps),
    weight: rx.kg ?? lastSets[i]?.weight ?? lastSets[0]?.weight ?? '',
  }));
}

const topWeight = l => l && Array.isArray(l.setDetails) && l.setDetails.length ? Math.max(...l.setDetails.map(s => s.weight || 0)) : null;

// "Last time" follows the exercise actually done: a swapped card shows the
// substitute's last log, and after switching back the original's (ux §4.7).
// On a past week it's the last time before that day.
const priorLogs = card => card.weekId && card.weekId < thisWeekId() ? STATE.logs.filter(l => G.dateKeyOf(l.date) < card.planDate) : STATE.logs;
const lastFor = (card, excludeId) => { const logs = priorLogs(card); return lastLogFor(card.exercise && card.exercise !== "run" ? logs.filter(l => !l.exercise || l.exercise === card.exercise) : logs, card, excludeId); };

// Everything a set-based card (lift or accessory) needs, whether it's open or
// only a row: today.js logs a closed row from the same values it would show.
export function setModel(card){
  const rx = card.rx, already = loggedFor(card), last = lastFor(card, already && already.id);
  const planned = card.kind === "lift" ? plannedLiftRows(rx, last) : plannedAccessoryRows(rx, last);
  const base = already && already.setDetails && already.setDetails.length ? loggedRows(already, planned) : planned;
  const bodyweight = rx.loadMode === "bodyweight", added = rx.loadMode === "addedLoad";
  const rows = draftFor(card.key).rows || base;
  return { already, last, planned, rows, logged: loggedCount(already, base), bodyweight, added };
}
// Added-load lifts (weighted pull-up) treat a blank as bodyweight only.
export const setOptions = card => ({ repUnit: card.repUnit === "m" || card.repUnit === "s" ? card.repUnit : undefined, weightRequired: !(card.rx && card.rx.loadMode === "addedLoad") });
// The values as the fields would hold them, for logging without opening.
export function rawRows(card, m = setModel(card)){
  return m.rows.map(r => ({ reps: String(r.reps ?? repsOf(card.reps) ?? ""), weight: m.bodyweight ? undefined : String(r.weight ?? "") }));
}
// Can one tap on the circle log this as planned? Tests always open first.
export function quickLoggable(card){
  if(card.isTest || loggedFor(card)) return false;
  if(card.kind === "skill" || card.kind === "conditioning") return true;
  if(card.kind !== "lift" && card.kind !== "accessory") return false;
  const m = setModel(card);
  return !readSets(rawRows(card, m), { ...setOptions(card), ticks: setTicksFor(card.key, m.rows.length) }).errors.length;
}

// ---------- The lines inside an open card ----------

const line = (text, cls = "") => text ? `<div class="${cls}">${esc(text)}</div>` : "";

// The last time, which opens the exercise's history and chart.
const historyFor = card => card.kind === "lift" || card.kind === "accessory" ? { exercise: card.exercise } : { name: card.name, types: [card.kind] };
function lastTimeLine(card, last, already = null){
  if(last || already) return `<button type="button" class="last-time" data-history="${esc(JSON.stringify(historyFor(card)))}">${ICONS.chart}<span>${last ? `${esc(t("card.lastTime"))}, ${esc(fmtDate(last.date))}<b>${esc(pretty(last.setDetails ? logLine(last) : last.result || ""))}</b>` : esc(t("hist.all"))}</span><span class="lt-go">${esc(t("hist.open"))}</span></button>`;
  if(card.kind === "lift" || card.kind === "accessory") return line(t("card.lastTime.first"));
  return '';
}

// How to do the lift. In a course (Intro to Lifting) it's what the card is
// for, so it's shown in full at a readable size until the lift is logged.
const inCourse = card => card.rx.courseWeek != null;
const styleLine = card => card.rx.style && !inCourse(card) ? line(card.rx.style) : '';
const howTo = (card, already) => card.rx.style && inCourse(card) && !already ? `<p class="how-to">${esc(card.rx.style)}</p>` : '';

const loggedLine = already => `<div class="good logged-line">${esc(t("card.logged", { date: fmtDate(already.date), edited: already.editedAt ? ", edited" : "" }))}</div>`;

// Lift and accessory cards can be swapped until they're logged (ux §4.1), and
// so can a movement inside a conditioning or run card (not a test; ux §4.3).
// A test moved to "Still to do this week" is logged as planned, not swapped.
const swappable = card => !card.stillToDo && card.weekId === thisWeekId() && ((card.kind === "lift" || card.kind === "accessory") ? !!card.exercise : condSwappable(card.part));

function actions(card, already, logClass, logLabel, updClass){
  return already
    ? `<div class="ex-acts">
         <button type="button" class="btn btn-primary ${updClass}">Update</button>
         <button type="button" class="btn btn-ghost delete-log-btn" aria-label="Delete this entry">${ICONS.trash}</button>
       </div>`
    : `<div class="ex-acts"><button type="button" class="btn btn-primary ${logClass}">${esc(logLabel)}</button>${swappable(card) ? swapButton(card) : ''}</div>`;
}

// A swapped log's original exercise (ux §4.5 Log history): the name, or with
// `line` the muted "in place of {original}".
export function swappedFromName(log, line = false){
  if(!log || !log.swappedFrom) return '';
  const name = G.exerciseName(G.defaultData().library, log.swappedFrom);
  return line ? ts("swap.history.for", { original: name }) : name;
}

// A test put off on Today (ux §4.4).
function postponedLine(card){
  if(!card.part || !card.part.postponed) return '';
  const def = card.swapped ? card.swapped.from : card.exercise;
  const m = maxes(card.planDate)[def];
  return line(ts("card.postponed", { original: G.exerciseName(G.defaultData().library, def), max: m ? `${m.kg} kg` : "current" }), "postponed-line");
}

// Beginners (linear) see "check-in" where others see "test" (ux §6.4).
const linearFor = card => G.isLinear(STATE.profile && STATE.profile.programs && STATE.profile.programs[card.programKey]);
const testWord = (card, linearWord, word) => linearFor(card) ? linearWord : word;

// "Week 3 of 6" for a lift that runs its own block (staggered programs).
function liftWeekLine(card){
  const pos = position(card.planDate);
  const lp = pos && pos.staggered && card.lift ? pos.perLift && pos.perLift[card.lift] : null;
  if(!lp || lp.weekIndex == null || linearFor(card)) return '';     // beginners have no blocks (ux §6.4)
  const label = card.isTest ? ", test week" : lp.overdue ? ", test overdue" : lp.weekType === "D" ? ", deload" : "";
  return line(`Week ${lp.weekIndex + 1} of ${lp.blockWeeks} for this lift${label}`);
}

// A course changes its sets and reps as the weeks pass, so the next weight is
// read from the next session that has the lift, not from the lift's own steps.
function nextInCourse(card, log){
  for(let i = 1; i <= 14; i++){
    const day = dayPlan(G.addDays(card.planDate, i));
    for(const x of day.sessions) for(const p of x.parts){
      if(p.kind !== "lift" || p.lift !== card.lift || p.exercise !== card.exercise) continue;
      const rx = p.prescription || {};
      return { weight: rx.kg, delta: rx.kg == null ? null : Math.round((rx.kg - (topWeight(log) || 0)) * 10) / 10, outcome: rx.outcome, test: !!p.isTest, sets: rx.sets, reps: rx.reps };
    }
  }
  return null;
}

function estimateLines(rx, card){
  if(rx.find && !rx.isTest){
    const total = (repsOf(rx.reps) || 0) + (rx.rir || 0);
    return line(total ? t("card.find.line", { total }) : t("card.find"));
  }
  if(rx.estimated && card && card.swapped) return line(ts("card.estimatedMax.line", { original: G.exerciseName(G.defaultData().library, card.swapped.from) }));
  return rx.estimated ? line(t("card.estimatedMax.line")) : '';
}

// Weighted calisthenics maxes are bodyweight + added kg (js/gen trainingMaxes).
// Lifts shows the split, or asks for a bodyweight when there's none.
export function addedLoadLine(m){
  if(!m) return '';
  return m.basis === "systemKg" && m.addedKg != null ? ts("lifts.addedLoad", { bw: m.bodyweightKg, added: m.addedKg }) : t("lifts.needsBodyweight");
}

// Weighted calisthenics load from bodyweight + added kg, so without a
// bodyweight the engine gives reps only (engine.md §j).
function needsBodyweight(rx){
  if(rx.loadMode !== "addedLoad" || rx.kg != null || rx.isTest || (STATE.profile && STATE.profile.bodyweightKg > 0)) return '';
  return line(t("card.needsBodyweight"), "needs-bw");
}

// ---------- The row ----------

// view: { open, preview } - preview is a future week: nothing to log yet.
// Small marks for a closed set card: what's ticked, or what's logged.
function dots(card, m){
  const ticks = setTicksFor(card.key, m.rows.length, m.logged);
  if(!ticks.some(Boolean)) return '';
  return `<span class="ex-dots" aria-hidden="true">${ticks.map(v => `<i class="${v === "logged" ? "logged" : v ? "on" : ""}"></i>`).join("")}</span>`;
}

function row(card, view, { type, already, summary, logged = null, marks = '', body, name = card.name }){
  register(card);
  const open = !!view.open;
  const id = `ex-${card.key.replace(/[^\w-]/g, "_")}`;
  const allDeload = card.rx.deload && !(position(card.planDate) || {}).staggered;     // the week's banner already says so
  const chip = allDeload ? '' : roleChip(cardRole(card.part), { linear: linearFor(card) });
  const quick = !view.preview && !already && quickLoggable(card);
  const circle = view.preview ? '' : already
    ? `<span class="ex-c" aria-hidden="true"><i>${ICONS.check}</i></span>`
    : `<button type="button" class="ex-c ${marks ? "part" : ""}" data-quick aria-label="${esc(quick ? `Log ${name} as planned` : `Open ${name} to log it`)}"><i></i></button>`;
  return `<article class="ex ${open ? "open" : ""} ${already ? "logged" : ""} ${card.isTest ? "test" : ""} ${view.preview ? "static" : ""}" data-card="${esc(card.key)}" data-extype="${type}"
      ${already ? `data-logid="${esc(already.id)}"` : ''}${logged != null ? ` data-logged="${logged}"` : ''}>
    <div class="ex-h">${circle}
      <button type="button" class="ex-main" data-toggle aria-expanded="${open}" aria-controls="${esc(id)}">
        <span class="ex-t"><span class="ex-n">${esc(name)}${chip}${card.swapped && !open ? `<span class="chip swap">${esc(ts("swap.badge.card"))}</span>` : ''}</span>
          ${summary ? `<span class="ex-s">${esc(summary)}</span>` : ''}${open ? '' : marks}</span>
        ${chev(open)}
      </button></div>
    ${open ? `<div class="ex-b" id="${esc(id)}">${body()}</div>` : ''}
  </article>`;
}

// ---------- Lift (barbell and weighted work) and accessory ----------
function setCard(card, view){
  const rx = card.rx, lift = card.kind === "lift";
  const m = setModel(card), { already, last, logged } = m;
  const body = () => {
    let cue = null;
    if(lift && rx.model === "lp"){
      if(already){
        const program = activeProgram(), tm = maxes(card.planDate)[card.exercise];
        try{ cue = lpCue(rx, { logged: already, lastKg: topWeight(already),
          next: program.course ? nextInCourse(card, already) : G.nextLoad(card.exercise, STATE.logs.filter(l => l.date <= already.date), { block: program.blocks[rx.blockKey], lift: rx.lift, role: rx.role, tm: tm ? tm.kg : null, programKey: card.programKey }) }); }catch{ cue = null; }
      } else cue = lpCue(rx, { lastKg: topWeight(last) });
    }
    const info = `<div class="ex-info">${swapBadge(card)}${already ? loggedLine(already) : ''}${howTo(card, already)}${already ? '' : rirLine(rx) + styleLine(card) + estimateLines(rx, card)}${cueLine(cue)}${lift ? needsBodyweight(rx) + liftWeekLine(card) + postponedLine(card) : ''}${lastTimeLine(card, last, already)}</div>`;
    if(view.preview) return info;
    const ticks = setTicksFor(card.key, m.rows.length, logged);
    const label = card.isTest ? testWord(card, "Log check-in", "Log test") : logSetsLabel(ticks);
    return `${info}
      ${setRows(card, m.rows, { weight: !m.bodyweight, weightLabel: m.added ? "Added (kg)" : "Weight (kg)", logged, planned: m.planned.length })}
      ${tickProgress(card.key, m.rows.length, logged)}
      <div class="form-error" role="alert"></div>
      ${actions(card, already, "log-sets-btn", label, "update-sets-btn")}`;
  };
  return row(card, view, { type: "sets", already, logged, marks: view.preview ? '' : dots(card, m), body,
    summary: pretty(already ? logLine(already) : rx.text) });
}
export const liftCard = setCard, accessoryCard = setCard;

// ---------- Run (paces from runGoal / the latest time trial, VDOT) ----------
export function pacesSource(p, goal){
  if(!p) return '';
  if(p.source === "timeTrial"){
    const tt = G.latestTimeTrial(STATE.logs, G.planDateKey(now()));
    return t("card.paces.tt", { date: tt ? fmtDate(tt.date) : "-" });
  }
  return t(goal.isDefault ? "card.paces.assumed" : "card.paces.goal", { goal: `${goal.distanceM === 21097.5 ? "half marathon" : `${goal.distanceM / 1000}k`} in ${fmtTime(goal.timeSec)}` });
}
export const paceTable = p => `<div class="paces"><div>Easy<b>${esc(p.text.E.replace("/km", ""))}</b></div><div>Threshold<b>${esc(p.text.T.replace("/km", ""))}</b></div><div>Interval<b>${esc(p.text.I.replace("/km", ""))}</b></div></div>`;
function pacesDetails(card, goal){
  if(card.isTest || card.swapped || card.rx.noPace) return '';
  const p = currentPaces();
  if(!p) return line(t("card.paces.none"));
  return `<details class="more"><summary>Your paces per km ${chev()}</summary>${paceTable(p)}<div>${esc(pacesSource(p, goal))}</div></details>`;
}

export function runCard(card, goal, view = {}){
  const rx = card.rx, already = loggedFor(card), last = already ? null : lastLogFor(priorLogs(card), card), draft = draftFor(card.key);
  const body = () => {
    const kmVal = draft.km ?? (already ? already.km : (card.isTest ? (rx.km || 5) : ""));
    const timeVal = draft.time ?? (already ? fmtTime(already.sec) : "");
    const notesVal = draft.notes ?? (already ? already.notes || '' : '');
    const info = `<div class="ex-info">${swapBadge(card)}${already ? line(pretty(rx.text)) + loggedLine(already) + lastTimeLine(card, null, already) : lastTimeLine(card, last) + pacesDetails(card, goal)}</div>`;
    if(view.preview) return info;
    return `${info}
      <div class="grid2">
        <div><div class="lbl">Distance (km)</div>${numInput('f-km', kmVal, '8.2', 'aria-label="Distance km"')}</div>
        <div><div class="lbl">Time</div><input type="text" inputmode="numeric" autocomplete="off" class="f-time timefield tab-num" value="${esc(timeVal)}" placeholder="42:30" aria-label="Time (mm:ss)"/></div>
      </div>
      <div class="xsmall muted time-hint">${esc(t("card.time.hint"))}</div>
      <input type="text" class="f-notes" style="margin-top:10px" placeholder="Notes (optional)" aria-label="Run notes" value="${esc(notesVal)}"/>
      <div class="run-error" role="alert"></div>
      ${actions(card, already, "log-run-btn", card.isTest ? "Log time trial" : "Log run", "update-run-btn")}`;
  };
  return row(card, view, { type: "run", already, body, summary: already ? already.result : pretty(rx.text),
    name: card.isTest ? (card.name && card.name !== "Run" ? card.name : "Time trial") : card.name });
}

// ---------- Skill and conditioning (a text result) ----------
export function resultCard(card, view = {}){
  const rx = card.rx, already = loggedFor(card), last = already ? null : lastLogFor(priorLogs(card), card);
  const placeholder = card.isTest ? "Max unbroken reps" : card.kind === "skill" ? "Reps, sets or notes (optional)" : rx.unit === "cal" ? "Calories, time or rounds (optional)" : "Time, rounds or notes (optional)";
  const body = () => {
    const info = `<div class="ex-info">${swapBadge(card)}${already ? line(pretty(rx.text)) + loggedLine(already) : ''}${liftWeekLine(card)}${lastTimeLine(card, last, already)}</div>`;
    if(view.preview) return info;
    return `${info}
      <div class="lbl">Result</div>
      <input type="text" class="result-input" aria-label="${esc(card.name)} result"
        value="${esc(draftFor(card.key).result ?? (already ? already.result : ''))}" placeholder="${esc(placeholder)}"/>
      <div class="form-error" role="alert"></div>
      ${actions(card, already, "log-text-btn", card.isTest ? testWord(card, "Log check-in", "Log test") : "Log it", "update-text-btn")}`;
  };
  return row(card, view, { type: "result", already, body, summary: already ? already.result : pretty(rx.text) });
}

// ---------- Note (nothing to log) ----------
export const noteCard = card => `<div class="ex-note">${esc(card.rx.text || "")}</div>`;

export function partCard(card, goal, view = {}){
  switch(card.kind){
    case "lift": case "accessory": return setCard(card, view);
    case "run": return runCard(card, goal, view);
    case "note": return noteCard(card);
    default: return resultCard(card, view);
  }
}
