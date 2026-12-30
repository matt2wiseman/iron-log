// Exercise cards on the Today tab, one per planned part (js/gen
// sessionsForDate): lift, accessory, run, skill, conditioning and note.
// Each returns an HTML string; handlers live in today.js. Every rendered card
// is kept in CARDS by its key, so handlers look it up instead of parsing JSON
// out of an attribute.
//
// A card's key is `${planDate}|${slotId}`: the same session can appear twice
// in a week (an easy run on Tuesday and Friday), so the slot alone is not
// enough. Drafts and set ticks use the same key.

import * as G from "../gen/index.js";
import { STATE, now, setTicksFor, maxes, position, currentPaces, activeProgram, weekPlan, dayPlan } from "../state.js";
import { logLine } from "../engine/copytext.js";
import { fmtTime } from "../engine/paces.js";
import { cardFor, logForCard, lastLogFor } from "../engine/logbook.js";

export { cardFor };
import { GOOD, esc, fmtDate, iconSpan, numInput } from "./html.js";
import { roleChip, estimateChip, cardRole, rirLine, lpCue, cueLine } from "./prescription.js";
import { t } from "./strings.js";
import { ts } from "./strings-setup.js";
import { swapBadge, swapButton } from "./swap-sheet.js";
import { condSwappable } from "./swap-cond.js";

export const CARDS = new Map();
const register = card => { CARDS.set(card.key, card); };

// Values typed into a card but not yet logged survive re-renders (logging
// another card, switching day, opening a section) until this card is logged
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

// Small progress line so a part-finished lift is obvious at a glance. Always
// rendered (blank when there's nothing to say) so the tick handler has an
// element to update. `logged` is how many rows are in the card's log, null
// when it isn't logged (state.js setTicksFor).
export function tickStatus(ticks, logged = null){
  const count = ticks.length, done = ticks.filter(Boolean).length;
  if(logged == null){
    const all = done === count && count > 0;
    return { text: done ? `${done}/${count} sets ticked${all ? " - ready to log" : ""}` : "", color: all ? GOOD : "#8B8F96" };
  }
  // A logged card: ticks are what Update saves.
  const changed = count < logged || ticks.some((v, i) => i < logged ? v !== "logged" : v === true);
  if(changed) return { text: `${done} of ${count} sets ticked - tap Update to save`, color: "#F07A52" };
  if(count > logged) return { text: `${logged} of ${count} sets logged. Tick a set and tap Update to add it.`, color: "#8B8F96" };
  return { text: "", color: "#8B8F96" };
}
export function tickProgress(key, count, logged = null){
  const s = tickStatus(setTicksFor(key, count, logged), logged);
  return `<div class="xsmall tick-progress" role="status" style="margin-top:10px;color:${s.color}">${esc(s.text)}</div>`;
}

// One row per set. On a logged card the logged sets keep their tick in the
// logged colour (locked until the set is edited or the tick tapped); sets
// not in the log show unticked and dimmed, ready to be ticked and added.
// "Add set" adds a row; "Remove set" shows once there are more rows than
// planned (or logged).
export function setRows(card, prefill, { weight = true, weightLabel = "Weight kg", logged = null, planned = prefill.length } = {}){
  const count = prefill.length;
  const ticks = setTicksFor(card.key, count, logged);
  const unitLbl = card.repUnit === "m" ? "Metres" : card.repUnit === "s" ? "Seconds" : "Reps";
  let rows = `<div class="setrow head"><div></div><div></div>
    <div class="lbl">${unitLbl}${card.perSide ? " /side" : ""}</div>${weight?`<div class="lbl">${esc(weightLabel)}</div>`:`<div class="lbl">&nbsp;</div>`}</div>`;
  for(let i=0;i<count;i++){
    const p = prefill[i] || {};
    const lock = ticks[i] === "logged";
    const cls = [ticks[i] ? "ticked" : "", lock ? "logged" : "", logged != null && !ticks[i] ? "unlogged" : ""].filter(Boolean).join(" ");
    rows += `<div class="setrow ${cls}" data-set="${i}">
      <label class="tickhit"><input type="checkbox" class="settick${lock ? " logged" : ""}" data-tickidx="${i}" ${ticks[i]?'checked':''} aria-label="Set ${i+1} ${lock ? "logged" : "done"}"/></label>
      <div class="setno">${i+1}</div>
      ${numInput('f-reps', p.reps ?? repsOf(card.reps) ?? '', '', `aria-label="Set ${i+1} ${esc(unitLbl.toLowerCase())}"`)}
      ${weight ? numInput('f-weight', p.weight || p.weight === 0 ? p.weight : '', '-', `aria-label="Set ${i+1} ${esc(weightLabel.toLowerCase())}"`) : `<div class="xsmall muted" style="text-align:center">bodyweight</div>`}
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

const topWeight = l => l && Array.isArray(l.setDetails) && l.setDetails.length ? Math.max(...l.setDetails.map(s => s.weight || 0)) : null;

function lastTimeBox(card, last){
  if(last) return `<div class="card sub" style="margin-top:10px"><div class="lbl">${esc(t("card.lastTime"))} · ${esc(fmtDate(last.date))}</div>
    <div class="small" style="color:#d6d3d1;margin-top:2px">${esc(logLine(last))}</div></div>`;
  if(card.kind === "lift" || card.kind === "accessory")
    return `<div class="xsmall muted" style="margin-top:8px">${esc(t("card.lastTime.first", { exercise: card.name }))}</div>`;
  return '';
}

// How to do the lift. In a course (Intro to Lifting) it's what the card is
// for, so it gets the full width and a readable size until the lift is logged.
const inCourse = card => card.rx.courseWeek != null;
const styleLine = card => card.rx.style && !inCourse(card) ? `<div class="xsmall" style="margin-top:4px;color:#d6d3d1">${esc(card.rx.style)}</div>` : '';
const howTo = (card, already) => card.rx.style && inCourse(card) && !already ? `<p class="small lh how-to">${esc(card.rx.style)}</p>` : '';

function loggedLine(already){
  return `<div class="xsmall good logged-line" style="margin-top:10px">${esc(t("card.logged", { date: fmtDate(already.date), edited: already.editedAt ? " (edited)" : "" }))}</div>`;
}

function actions(already, logClass, logLabel, updClass){
  return already
    ? `<div class="flex-gap" style="margin-top:12px">
         <button class="btn btn-primary ${updClass}" style="flex:1">Update</button>
         <button class="btn btn-ghost delete-log-btn" aria-label="Delete this entry" style="flex:0 0 46px;padding:10px 0">${iconSpan('trash',14,'#8B8F96')}</button>
       </div>`
    : `<button class="btn btn-primary ${logClass}" style="margin-top:12px">${esc(logLabel)}</button>`;
}

// Lift and accessory cards can be swapped until they're logged (ux §4.1), and
// so can a movement inside a conditioning or run card (not a test; ux §4.3).
// A test moved to "Still to do this week" is logged as planned, not swapped.
const swappable = card => !card.stillToDo && ((card.kind === "lift" || card.kind === "accessory") ? !!card.exercise : condSwappable(card.part));

function header(card, extra = ''){
  const rx = card.rx;
  const logged = loggedFor(card);
  return `<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
      <div style="min-width:0">
        <div class="disp" style="font-size:16px;font-weight:600">${esc(card.name)}${roleChip(cardRole(card.part), { linear: linearFor(card) })}${estimateChip(rx)}</div>
        ${swapBadge(card)}
        ${extra}
      </div>
      <div class="card-head-r">
        ${swappable(card) && !logged ? swapButton(card) : ''}
        <span class="logged-check" style="display:${logged?'inline-flex':'none'}">${iconSpan('check',18,GOOD)}</span>
      </div>
    </div>`;
}

// "Last time" follows the exercise actually done: a swapped card shows the
// substitute's last log, and after switching back the original's (ux §4.7).
const lastFor = (card, excludeId) => lastLogFor(card.exercise ? STATE.logs.filter(l => !l.exercise || l.exercise === card.exercise) : STATE.logs, card, excludeId);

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
  return `<div class="xsmall muted postponed-line">${esc(ts("card.postponed", { original: G.exerciseName(G.defaultData().library, def), max: m ? `${m.kg} kg` : "current" }))}</div>`;
}

// Beginners (linear) see "check-in" where others see "test" (ux §6.4).
const linearFor = card => G.isLinear(STATE.profile && STATE.profile.programs && STATE.profile.programs[card.programKey]);
const testWord = (card, linearWord, word) => linearFor(card) ? linearWord : word;

// "Week 3 of 6" for a lift that runs its own block (staggered programs).
function liftWeekBadge(card){
  const pos = position(card.planDate);
  const lp = pos && pos.staggered && card.lift ? pos.perLift && pos.perLift[card.lift] : null;
  if(!lp || lp.weekIndex == null) return '';
  // Beginners have no blocks: only a check-in shows (ux §6.4).
  if(G.isLinear(STATE.profile && STATE.profile.programs && STATE.profile.programs[card.programKey])){
    return card.isTest ? `<div class="xsmall" style="text-transform:uppercase;letter-spacing:0.03em;color:${GOOD};margin-top:4px">${esc(t("today.checkin.label"))}</div>` : '';
  }
  const label = card.isTest ? " · test" : lp.overdue ? " · test overdue" : lp.weekType === "D" ? " · deload" : "";
  return `<div class="xsmall" style="text-transform:uppercase;letter-spacing:0.03em;color:${card.isTest ? GOOD : '#8B8F96'};margin-top:4px">Week ${lp.weekIndex + 1} of ${lp.blockWeeks}${label}</div>`;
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
    return `<div class="xsmall muted" style="margin-top:4px">${esc(total ? t("card.find.line", { total }) : t("card.find"))}</div>`;
  }
  if(rx.estimated && card && card.swapped)
    return `<div class="xsmall muted" style="margin-top:4px">${esc(ts("card.estimatedMax.line", { original: G.exerciseName(G.defaultData().library, card.swapped.from) }))}</div>`;
  if(rx.estimated) return `<div class="xsmall muted" style="margin-top:4px">${esc(t("card.estimatedMax.line"))}</div>`;
  return '';
}

// Weighted calisthenics maxes are bodyweight + added kg (js/gen trainingMaxes).
// Lifts shows the split, or asks for a bodyweight when there's none.
export function addedLoadLine(m){
  if(!m) return '';
  if(m.basis === "systemKg" && m.addedKg != null)
    return `<div class="xsmall muted added-load-line" style="margin-top:2px">${esc(ts("lifts.addedLoad", { bw: m.bodyweightKg, added: m.addedKg }))}</div>`;
  return `<div class="xsmall muted needs-bw" style="margin-top:2px">${esc(t("lifts.needsBodyweight"))}</div>`;
}

// ---------- Lift (barbell and weighted work with a training max) ----------
// Weighted calisthenics load from bodyweight + added kg, so without a
// bodyweight the engine gives reps only (engine.md §j).
function needsBodyweight(rx){
  if(rx.loadMode !== "addedLoad" || rx.kg != null || rx.isTest || (STATE.profile && STATE.profile.bodyweightKg > 0)) return '';
  return `<div class="xsmall muted needs-bw" style="margin-top:4px">${esc(t("card.needsBodyweight"))}</div>`;
}

export function liftCard(card){
  register(card);
  const rx = card.rx;
  const already = loggedFor(card);
  const last = lastFor(card, already && already.id);
  const draft = draftFor(card.key);
  const planned = plannedLiftRows(rx, last);
  const base = already && already.setDetails && already.setDetails.length ? loggedRows(already, planned) : planned;
  const prefill = draft.rows || base;
  const logged = loggedCount(already, base);
  const bodyweight = rx.loadMode === "bodyweight";
  const added = rx.loadMode === "addedLoad";
  let cue = null;
  if(rx.model === "lp"){
    const lastKg = topWeight(last);
    if(already){
      const program = activeProgram();
      const tm = maxes(card.planDate)[card.exercise];
      try{ cue = lpCue(rx, { logged: already, lastKg: topWeight(already),
        next: program.course ? nextInCourse(card, already) : G.nextLoad(card.exercise, STATE.logs.filter(l => l.date <= already.date), { block: program.blocks[rx.blockKey], lift: rx.lift, role: rx.role, tm: tm ? tm.kg : null, programKey: card.programKey }) }); }catch{ cue = null; }
    } else cue = lpCue(rx, { lastKg });
  }
  const extra = `<div class="xsmall muted rx-line" style="margin-top:2px">${esc(rx.text || "")}</div>
        ${styleLine(card)}
        ${rirLine(rx)}${estimateLines(rx, card)}${cueLine(cue)}${needsBodyweight(rx)}${liftWeekBadge(card)}${postponedLine(card)}`;
  return `<div class="card ${card.isTest?'test':''}" data-card="${esc(card.key)}" data-extype="sets"
      ${already?`data-logid="${esc(already.id)}" data-logged="${logged}"`:''}>
    ${header(card, extra)}${howTo(card, already)}
    ${already ? '' : lastTimeBox(card, last)}
    ${already ? loggedLine(already) : ''}${tickProgress(card.key, prefill.length, logged)}
    <div style="margin-top:12px">${setRows(card, prefill, { weight: !bodyweight, weightLabel: added ? "Added kg" : "Weight kg", logged, planned: planned.length })}</div>
    <div class="xsmall accent form-error" role="alert"></div>
    ${actions(already, "log-sets-btn", card.isTest ? testWord(card, "Log Check-in", "Log Test") : "Log Sets", "update-sets-btn")}
  </div>`;
}

// ---------- Accessory ----------
export function accessoryCard(card){
  register(card);
  const rx = card.rx;
  const already = loggedFor(card);
  const last = lastFor(card, already && already.id);
  const lastSets = last && last.setDetails ? last.setDetails : [];
  const draft = draftFor(card.key);
  const showWeight = rx.loadMode !== "bodyweight";
  // After a weight increase the reps start again from the bottom of the range.
  const planned = rep(rx.sets, {}).map((_, i) => ({
    reps: rx.outcome === "up" ? repsOf(rx.reps) : lastSets[i]?.reps ?? repsOf(rx.reps),
    weight: rx.kg ?? lastSets[i]?.weight ?? lastSets[0]?.weight ?? '',
  }));
  const base = already && already.setDetails && already.setDetails.length ? loggedRows(already, planned) : planned;
  const prefill = draft.rows || base;
  const logged = loggedCount(already, base);
  const extra = `<div class="xsmall muted rx-line" style="margin-top:2px">${esc(rx.text || "")}</div>
        ${styleLine(card)}${estimateLines(rx, card)}`;
  return `<div class="card" data-card="${esc(card.key)}" data-extype="sets"
      ${already?`data-logid="${esc(already.id)}" data-logged="${logged}"`:''}>
    ${header(card, extra)}${howTo(card, already)}
    ${already ? '' : lastTimeBox(card, last)}
    ${already ? loggedLine(already) : ''}${tickProgress(card.key, prefill.length, logged)}
    <div style="margin-top:12px">${setRows(card, prefill, { weight: showWeight, logged, planned: planned.length })}</div>
    <div class="xsmall accent form-error" role="alert"></div>
    ${actions(already, "log-sets-btn", "Log Sets", "update-sets-btn")}
  </div>`;
}

// ---------- Run (paces from runGoal / the latest time trial, VDOT) ----------
export function pacesLine(p){
  if(!p) return `<div class="xsmall accent" style="margin-top:4px">${esc(t("card.paces.none"))}</div>`;
  return `<div class="xsmall muted tab-num" style="margin-top:4px">Easy ${esc(p.text.E)} · Threshold ${esc(p.text.T)} · Interval ${esc(p.text.I)}</div>`;
}
export function pacesSource(p, goal){
  if(!p) return '';
  if(p.source === "timeTrial"){
    const tt = G.latestTimeTrial(STATE.logs, G.planDateKey(now()));
    return t("card.paces.tt", { date: tt ? fmtDate(tt.date) : "-" });
  }
  return t(goal.isDefault ? "card.paces.assumed" : "card.paces.goal", { goal: `${goal.distanceM === 21097.5 ? "half marathon" : `${goal.distanceM / 1000}k`} in ${fmtTime(goal.timeSec)}` });
}

export function runCard(card, goal){
  register(card);
  const rx = card.rx;
  const already = loggedFor(card);
  const last = already ? null : lastLogFor(STATE.logs, card);
  const p = currentPaces();
  const draft = draftFor(card.key);
  const kmVal = draft.km ?? (already ? already.km : (card.isTest ? (rx.km || 5) : ""));
  const timeVal = draft.time ?? (already ? fmtTime(already.sec) : "");
  const notesVal = draft.notes ?? (already ? already.notes || '' : '');
  const name = card.isTest ? (card.name && card.name !== "Run" ? card.name : "Time Trial") : card.name;
  const extra = `<div class="small rx-line" style="margin-top:4px;color:#d6d3d1;line-height:1.45">${esc(rx.text || "")}</div>
        ${card.isTest || card.swapped || rx.noPace ? '' : pacesLine(p)}
        ${p && !card.isTest && !card.swapped && !rx.noPace ? `<div class="xsmall muted" style="margin-top:2px">${esc(pacesSource(p, goal))}</div>` : ''}`;
  return `<div class="card ${card.isTest?'test':''}" data-card="${esc(card.key)}" data-extype="run"
      ${already?`data-logid="${esc(already.id)}"`:''}>
    ${header({ ...card, name }, extra)}
    ${last ? `<div class="card sub" style="margin-top:10px"><div class="lbl">${esc(t("card.lastTime"))} · ${esc(fmtDate(last.date))}</div>
      <div class="small" style="color:#d6d3d1;margin-top:2px">${esc(last.result || "")}</div></div>`:''}
    ${already ? loggedLine(already) : ''}
    <div class="grid2" style="margin-top:12px;gap:8px">
      <div><div class="lbl">Distance km</div>${numInput('f-km', kmVal, 'e.g. 8.2', 'aria-label="Distance km"')}</div>
      <div><div class="lbl">Time (mm:ss)</div><input type="text" inputmode="numeric" autocomplete="off" class="f-time timefield tab-num" value="${esc(timeVal)}" placeholder="e.g. 42:30" aria-label="Time (mm:ss)"/>
        <div class="xsmall muted time-hint">${esc(t("card.time.hint"))}</div></div>
    </div>
    <input type="text" class="f-notes" style="margin-top:8px" placeholder="Notes (optional) - splits, how it felt" aria-label="Run notes" value="${esc(notesVal)}"/>
    <div class="xsmall accent run-error" role="alert" style="margin-top:6px"></div>
    ${actions(already, "log-run-btn", card.isTest ? "Log Time Trial" : "Log Run", "update-run-btn")}
  </div>`;
}

// ---------- Skill and conditioning (a text result) ----------
export function resultCard(card){
  register(card);
  const rx = card.rx;
  const already = loggedFor(card);
  const last = already ? null : lastLogFor(STATE.logs, card);
  const placeholder = card.kind === "skill" ? (card.isTest ? "Max unbroken reps" : "Reps / sets / notes") : (rx.unit === "cal" ? "Calories, time or rounds" : "Time, rounds, or notes");
  const extra = `<div class="small muted rx-line" style="margin-top:4px">${esc(rx.text || "")}</div>${liftWeekBadge(card)}`;
  return `<div class="card ${card.isTest?'test':''}" data-card="${esc(card.key)}" data-extype="result"
      ${already?`data-logid="${esc(already.id)}"`:''}>
    ${header(card, extra)}
    ${last ? `<div class="card sub" style="margin-top:10px"><div class="lbl">${esc(t("card.lastTime"))} · ${esc(fmtDate(last.date))}</div>
      <div class="small" style="color:#d6d3d1;margin-top:2px">${esc(last.result || "")}</div></div>`:''}
    ${already ? loggedLine(already) : ''}
    <input type="text" class="result-input" style="margin-top:12px" aria-label="${esc(card.name)} result"
      value="${esc(draftFor(card.key).result ?? (already ? already.result : ''))}" placeholder="${esc(placeholder)}"/>
    <div class="xsmall accent form-error" role="alert"></div>
    ${actions(already, "log-text-btn", card.isTest ? testWord(card, "Log Check-in Result", "Log Test Result") : "Log Result", "update-text-btn")}
  </div>`;
}

// ---------- Note (nothing to log) ----------
export function noteCard(card){
  return `<div class="card sub"><div class="small" style="color:#d6d3d1">${esc(card.rx.text || "")}</div></div>`;
}

export function partCard(card, goal){
  switch(card.kind){
    case "lift": return liftCard(card);
    case "accessory": return accessoryCard(card);
    case "run": return runCard(card, goal);
    case "skill": case "conditioning": return resultCard(card);
    case "note": return noteCard(card);
    default: return resultCard(card);
  }
}

