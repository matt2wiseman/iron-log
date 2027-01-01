// Logbook operations as pure state transitions.
//
// Each operation takes a `book` ({ logs, journal }) and a context
// ({ now, day, date }) and returns a patch holding only the keys that
// changed, or null when the input is rejected. The caller persists the patch.
//
// Training maxes, PRs, paces and the block position are folds over the logs
// (js/gen, D31), so logging, editing or deleting an entry is all it takes:
// deleting a test log brings back the max and the block position from
// before it, with nothing to restore by hand.
//
// A card (what Today logs against) is one part of one planned session:
//   { slotId, exercise, name, kind, lift, role, programKey, sessionKey, partId,
//     planDate, weekId, blockId, weekType, isTest, testProtocol, sets, reps,
//     estimate, repUnit, addedLoad }
// Log ids, exercise ids (slotIds) and keys never contain a weekday (§a.3);
// `day` is kept as a display field only.

import { weekdayOf, weekIdAt } from "../gen/index.js";
import { DAY_ORDER } from "./dates.js";
import { tenKEquivalent, runResult } from "./paces.js";
import { setsSummary } from "./copytext.js";
import { wodLogFields } from "./wod.js";

// The card for one part of one planned session (`day` is a sessionsForDate
// result, `session` one of its sessions). Its key is `${planDate}|${slotId}`.
export function cardFor(day, session, part){
  const rx = part.prescription || {};
  return {
    key: `${day.date}|${part.slotId}`, slotId: part.slotId, exercise: part.exercise, name: part.name,
    kind: part.kind, lift: part.lift, role: part.isTest ? "test" : part.role, programKey: day.program,
    sessionKey: session.sessionKey, partId: part.partId, planDate: day.date, day: DAY_ORDER[weekdayOf(day.date)],
    // A lift on its own clock (CF Class) logs its own week type, not the
    // day's: the day reads "X" whenever any lift tests, and the LP fold skips
    // X-week logs (release QA).
    weekId: day.weekId, blockId: day.blockId, weekType: rx.deload ? "D" : rx.taper ? "T" : part.weekType || day.weekType,
    isTest: !!part.isTest, testProtocol: rx.testProtocol || (part.kind === "run" && part.isTest ? "timeTrial" : undefined),
    sets: rx.sets, reps: rx.reps, estimate: !!rx.estimated, repUnit: rx.repUnit, perSide: !!rx.perSide,
    rx, swapped: part.swapped || null, part,
  };
}

// Monotonic unique id. A timestamp alone collides when two entries are saved
// in the same millisecond, which would make delete-by-id remove both.
let _uidSeq = 0;
export function uid(now = new Date()){ _uidSeq = (_uidSeq + 1) % 100000; return `${new Date(now).getTime()}-${_uidSeq}`; }

function nowOf(ctx){ return ctx && ctx.now ? new Date(ctx.now) : new Date(); }

const repsTarget = r => Array.isArray(r) ? r[0] : r;
const has = v => v !== undefined && v !== null && v !== "";

// The fields every planned-work log carries (engine.md §a.4).
function baseEntry(card, ctx, type){
  const now = nowOf(ctx);
  const e = {
    id: (ctx && ctx.id) || uid(now), schema: 2, date: now.toISOString(), day: ctx && ctx.day, type,
    exercise: card.exercise || undefined, exerciseId: card.slotId, exerciseName: card.name,
    programKey: card.programKey || null, role: card.role || null,
    sessionKey: card.sessionKey, partId: card.partId,
    planDate: card.planDate || (ctx && ctx.date), weekId: card.weekId, blockId: card.blockId || undefined, weekType: card.weekType,
    isTest: !!card.isTest,
  };
  if(card.lift){ e.lift = card.lift; e.slot = card.lift; }
  if(card.isTest && card.testProtocol) e.testProtocol = card.testProtocol;
  if(card.estimate) e.estimate = true;
  // A "find your weight" session asked to stop at this RIR (audit M1): two
  // such sessions that agree set a first, estimated max.
  if(card.kind === "lift" && card.rx && card.rx.find && card.rx.kg == null) e.findRir = typeof card.rx.rir === "number" ? card.rx.rir : 3;
  if(card.swapped && card.swapped.from){ e.swappedFrom = card.swapped.from; e.swapScope = card.swapped.scope; }
  for(const k of Object.keys(e)) if(e[k] === undefined) delete e[k];
  return e;
}

function setFields(card, valid){
  const topWeight = Math.max(...valid.map(s => s.weight || 0));
  const target = repsTarget(card.reps);
  return {
    setDetails: valid, sets: valid.length, reps: target ?? valid[0].reps, weight: topWeight || 0,
    hitTarget: valid.length >= (card.sets || 0) && valid.every(s => s.reps >= (target || 0)),
  };
}

// The list is kept newest first. An entry for an earlier week (Today can look
// back) goes in at its own date, not on top.
function withLog(logs, entry){
  const at = logs.findIndex(l => !(l.date > entry.date));
  return at < 0 ? [...logs, entry] : [...logs.slice(0, at), entry, ...logs.slice(at)];
}

// Log a lift or an accessory from per-set rows ({ reps, weight }).
export function logSets(book, card, setDetails, ctx){
  const valid = (setDetails || []).filter(s => s.reps > 0);
  if(!valid.length) return null;
  const type = card.kind === "lift" ? "strength" : "accessory";
  const entry = { ...baseEntry(card, ctx, type), ...setFields(card, valid) };
  if(type === "accessory"){ entry.result = setsSummary(valid); if(!entry.weight) entry.weight = null; }
  if(card.repUnit && card.repUnit !== "reps") entry.repUnit = card.repUnit;
  return { logs: withLog(book.logs, entry) };
}

// Overwrite an existing set-based log in place, keeping its position in history.
export function updateSetLog(book, logId, card, setDetails, ctx){
  const valid = (setDetails || []).filter(s => s.reps > 0);
  if(!valid.length || !book.logs.some(l => l.id === logId)) return null;
  const now = nowOf(ctx);
  return { logs: book.logs.map(l => {
    if(l.id !== logId) return l;
    const f = setFields({ ...card, reps: card.reps ?? l.reps }, valid);
    const n = { ...l, ...f, editedAt: now.toISOString() };
    delete n.tmConfirmed;   // new numbers: the max check asks again (audit S2)
    if(l.type === "accessory"){ n.result = setsSummary(valid); if(!n.weight) n.weight = null; }
    return n;
  }) };
}

// "Use it" on the max check (audit S2): a test far from the current max
// only sets the max once the user confirms it. The log itself is unchanged.
export function confirmTestMax(book, logId){
  if(!book.logs.some(l => l.id === logId && l.isTest)) return null;
  return { logs: book.logs.map(l => l.id !== logId ? l : { ...l, tmConfirmed: true }) };
}

export function updateTextLog(book, logId, result, ctx){
  if(!String(result || "").trim() || !book.logs.some(l => l.id === logId)) return null;
  const now = nowOf(ctx);
  return { logs: book.logs.map(l => l.id !== logId ? l : { ...l, result: result.trim(), editedAt: now.toISOString() }) };
}

// Delete any log. Maxes, PRs, paces and the block position are recomputed
// from what's left, so a deleted test takes its effects with it.
export function deleteLog(book, logId){
  if(!book.logs.some(l => l.id === logId)) return null;
  return { logs: book.logs.filter(l => l.id !== logId) };
}

// Undo for a delete or an edit: put an entry back as it was, in its old
// place. An entry that still exists is replaced, not duplicated.
export function restoreLog(book, log, index = 0){
  if(!log || !log.id) return null;
  if(book.logs.some(l => l.id === log.id)) return { logs: book.logs.map(l => l.id === log.id ? log : l) };
  const at = Math.max(0, Math.min(index, book.logs.length));
  return { logs: [...book.logs.slice(0, at), log, ...book.logs.slice(at)] };
}

// Edit an entry from the history, where the plan it was logged against may
// be gone. `planned` is the number of sets the plan asked for when that's
// still known; without it, the entry's own hitTarget says what was missed.
export function editSetLog(book, logId, setDetails, ctx, planned = null){
  const l = book.logs.find(x => x.id === logId);
  if(!l) return null;
  const all = (l.setDetails || []).every(s => (s.reps || 0) >= (repsTarget(l.reps) || 0));
  const sets = planned ?? (l.hitTarget === false && all ? (l.sets || 0) + 1 : l.sets || 0);
  return updateSetLog(book, logId, { sets, reps: l.reps }, setDetails, ctx);
}

// A run. A time trial (card.isTest) sets paces through latestTimeTrial().
export function logRun(book, card, km, sec, notes, ctx){
  if(!(km > 0) || !(sec > 0)) return null;
  const entry = { ...baseEntry(card, ctx, "run"), exercise: "run", km, sec, notes: notes || "", result: runResult(km, sec, notes) };
  if(card.isTest){ entry.testProtocol = "timeTrial"; entry.tenK = Math.round(tenKEquivalent(km, sec)); }
  return { logs: withLog(book.logs, entry) };
}

export function updateRunLog(book, logId, km, sec, notes, ctx){
  if(!(km > 0) || !(sec > 0) || !book.logs.some(l => l.id === logId)) return null;
  const now = nowOf(ctx);
  return { logs: book.logs.map(l => {
    if(l.id !== logId) return l;
    const n = { ...l, km, sec, notes: notes || "", result: runResult(km, sec, notes), editedAt: now.toISOString() };
    if(l.isTest) n.tenK = Math.round(tenKEquivalent(km, sec));
    return n;
  }) };
}

// A text result: a skill, a conditioning piece or a note part.
export function logResult(book, card, result, ctx){
  if(!String(result || "").trim()) return null;
  const type = card.kind === "skill" ? "skill" : "conditioning";
  return { logs: withLog(book.logs, { ...baseEntry(card, ctx, type), result: String(result).trim() }) };
}

export function addJournal(book, text, ctx){
  if(!String(text || "").trim()) return null;
  const now = nowOf(ctx);
  return { journal: [{ id: (ctx && ctx.id) || uid(now), date: now.toISOString(), day: ctx && ctx.day, text }, ...book.journal] };
}

export function updateJournal(book, id, text, ctx){
  if(!String(text).trim() || !book.journal.some(j => j.id === id)) return null;
  const now = nowOf(ctx);
  return { journal: book.journal.map(j => j.id !== id ? j : { ...j, text: String(text).trim(), editedAt: now.toISOString() }) };
}

export function restoreJournal(book, note, index = 0){
  if(!note || !note.id || book.journal.some(j => j.id === note.id)) return null;
  const at = Math.max(0, Math.min(index, book.journal.length));
  return { journal: [...book.journal.slice(0, at), note, ...book.journal.slice(at)] };
}

export function deleteJournal(book, id){
  if(!book.journal.some(j => j.id === id)) return null;
  return { journal: book.journal.filter(j => j.id !== id) };
}

// Copy a day's WOD into the history. Returns the patch and the new log's id.
export function logWod(book, w, ctx){
  const now = nowOf(ctx);
  const id = (ctx && ctx.id) || uid(now);
  const entry = { id, schema: 2, date: now.toISOString(), day: ctx && ctx.day, type: "customWod", ...wodLogFields(w) };
  if(ctx && ctx.date) entry.planDate = ctx.date;
  return { id, patch: { logs: [entry, ...book.logs] } };
}

// Bring an existing WOD history entry in line with an edited day WOD.
export function updateWodLog(book, logId, w, ctx){
  const now = nowOf(ctx);
  if(!book.logs.some(l => l.id === logId)) return null;
  return { logs: book.logs.map(l => l.id !== logId ? l : { ...l, ...wodLogFields(w), editedAt: now.toISOString() }) };
}

// ---------- Which log belongs to a card ----------
// A log is "this card's entry" when it was logged against the same slot for
// the same planned date. Old logs (no planDate) match on the weekday they
// were logged under, within the same training week. A session moved to
// another day after logging keeps its log: the same slot logged on another
// day of the card's week is this card's entry.
// Some weeks plan one slot on several days (hybrid easy runs, Hyrox elite
// easy work, Hyrox race week). plannedDates(slotId) -> the week's dates that
// plan it; with two or more, a log made on one of those days stays that day's,
// and only a log whose day no longer plans the slot (moved in the day editor)
// goes to the nearest of them without its own log (release QA: logging
// Tuesday's easy run showed Friday's as done, so Friday's could not be logged).
export function logForCard(logs, card, { weekOf = weekIdAt, plannedDates = null } = {}){
  const ids = new Set([card.slotId, card.slotId.replace(/:test$/, ""), `${card.slotId.replace(/:test$/, "")}:test`]);
  let legacy = null;
  const others = [];
  for(const l of logs){
    if(!ids.has(l.exerciseId)) continue;
    if(l.planDate){
      if(l.planDate === card.planDate) return l;
      if(weekOf && l.exerciseId === card.slotId && card.weekId && weekOf(l.planDate) === card.weekId) others.push(l);
      continue;
    }
    if(!legacy && weekOf && l.day === card.day && weekOf(l.date) === card.weekId) legacy = l;
  }
  if(!others.length) return legacy;
  const planned = plannedDates ? plannedDates(card.slotId) || [] : [];
  if(planned.length < 2) return others[0];
  const free = planned.filter(d => !logs.some(x => ids.has(x.exerciseId) && x.planDate === d));
  const gap = (a, b) => Math.abs(Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`));
  for(const l of others){
    if(planned.includes(l.planDate)) continue;
    const near = free.slice().sort((a, b) => gap(a, l.planDate) - gap(b, l.planDate) || (a < b ? -1 : 1))[0];
    if(near === card.planDate) return l;
  }
  return legacy;
}

// The most recent earlier log of the same exercise (any program), for "Last time".
// Prefers this exact slot, so a light day compares with the last light day.
export function lastLogFor(logs, card, excludeId){
  const byDate = (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
  const base = card.slotId.replace(/:test$/, "");
  const prior = logs.filter(l => l.id !== excludeId && l.type !== "customWod");
  // In this slot, a log done as a substitute counts only while the card shows
  // that substitute; after switching back the original's own logs count
  // (ux §4.7; release QA: a reverted run or Hyrox station showed the
  // substitute's last result).
  const sw = card.swapped;
  const sameDone = l => sw ? l.swappedFrom === sw.from && (l.exerciseName === card.name || (has(card.exercise) && card.exercise !== "run" && l.exercise === card.exercise)) : !l.swappedFrom;
  const same = prior.filter(l => l.exerciseId && l.exerciseId.replace(/:test$/, "") === base && !l.isTest && sameDone(l)).sort(byDate)[0];
  if(same) return same;
  if(!has(card.exercise) || card.exercise === "run") return null;
  return prior.filter(l => l.exercise === card.exercise && !l.isTest).sort(byDate)[0] || null;
}
