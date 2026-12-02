// Logbook operations as pure state transitions.
//
// Each operation takes a `book` ({ logs, oneRMs, prs, slotState, run10k,
// journal }) and a context ({ day, now, prog, total }) and returns a patch
// holding only the keys that changed, or null when the input is rejected.
// The caller persists the patch.

import { slugify } from "./data.js";
import { applyPrIfBeaten, revertPrsForLog } from "./loads.js";
import { realignSlotsAfterTests, restoreSlotsAfterTestDelete } from "./cycle.js";
import { tenKEquivalent, runResult } from "./paces.js";
import { setsSummary } from "./copytext.js";
import { wodLogFields } from "./wod.js";

// Monotonic unique id. A timestamp alone collides when two entries are saved
// in the same millisecond, which would make delete-by-id remove both.
let _uidSeq = 0;
export function uid(now = new Date()){ _uidSeq = (_uidSeq + 1) % 100000; return `${new Date(now).getTime()}-${_uidSeq}`; }

function nowOf(ctx){ return ctx && ctx.now ? new Date(ctx.now) : new Date(); }

function prPatch(book, next){
  return next === book || (next.oneRMs === book.oneRMs && next.prs === book.prs) ? {} : { oneRMs: next.oneRMs, prs: next.prs };
}

// Re-derive block start dates from completed tests.
export function realignPatch(slotState, logs, ctx){
  const r = realignSlotsAfterTests(slotState, logs, ctx.prog, ctx.total);
  return r.changed ? { slotState: r.slotState } : {};
}

// Log a strength lift from per-set detail rows.
export function logStrength(book, ex, setDetails, ctx){
  const valid = setDetails.filter(s => s.reps > 0);
  if(!valid.length) return null;
  const now = nowOf(ctx);
  const topWeight = Math.max(...valid.map(s=>s.weight||0));
  const topSet = valid.find(s => (s.weight||0) === topWeight) || valid[0];
  const hitTarget = valid.length >= ex.sets && valid.every(s => s.reps >= ex.reps);
  const logId = (ctx && ctx.id) || uid(now);
  const entry = {
    id: logId, date:now.toISOString(), day:ctx.day, type:"strength",
    exerciseId:ex.id, exerciseName:ex.name, lift:ex.lift, movement: ex.movement || slugify(ex.name),
    programKey: ex.programKey || null, slot: ex.slot || null, role: ex.role || null,
    setDetails: valid, sets: valid.length, reps: ex.reps, weight: topWeight, hitTarget,
    isTest: ex.isTest||false,
  };
  const logs = [entry, ...book.logs];
  let patch = { logs };
  // Added-load lifts only take a new max from a genuine test single.
  if(!ex.prFromTestOnly || ex.isTest){
    patch = { ...patch, ...prPatch(book, applyPrIfBeaten(book, logId, ex.lift, topWeight, topSet.reps, entry.date)) };
  }
  if(ex.isTest) patch = { ...patch, ...realignPatch(book.slotState, logs, ctx) };
  return patch;
}

export function logAccessory(book, ex, setDetails, ctx){
  const valid = setDetails.filter(s => s.reps > 0);
  if(!valid.length) return null;
  const now = nowOf(ctx);
  const topWeight = Math.max(...valid.map(s=>s.weight||0));
  const topSet = valid.find(s => (s.weight||0) === topWeight) || valid[0];
  const logId = (ctx && ctx.id) || uid(now);
  const logs = [{
    id:logId, date:now.toISOString(), day:ctx.day,
    exerciseId:ex.id, exerciseName:ex.name, movement: ex.movement || slugify(ex.name),
    programKey: ex.programKey || null,
    type:"accessory",
    setDetails: valid, sets: valid.length, reps: ex.reps,
    weight: topWeight || null,
    result: setsSummary(valid),
  }, ...book.logs];
  let patch = { logs };
  // Accessories carry an estimated max too. It is never used to prescribe
  // loads - high-rep estimates are too unreliable for that - but it lets
  // progress on assistance work be tracked alongside the main lifts.
  // A carry over 40m isn't 40 reps - estimating a max from it produced nonsense.
  if(accessoryEstimates(ex, topWeight)){
    patch = { ...patch, ...prPatch(book, applyPrIfBeaten(book, logId, accessoryKey(ex), topWeight, topSet.reps, now.toISOString(), { estimated:true, label: ex.name })) };
  }
  return patch;
}

const accessoryKey = ex => ex.movement || slugify(ex.name);
const accessoryEstimates = (ex, topWeight) => topWeight > 0 && !ex.noEstimate && !ex.repUnit;

// Overwrite an existing set-based log in place, keeping its position in history.
export function updateSetLog(book, logId, ex, setDetails, ctx){
  const valid = setDetails.filter(s => s.reps > 0);
  if(!valid.length) return null;
  const now = nowOf(ctx);
  const reverted = revertPrsForLog(book, logId);
  const topWeight = Math.max(...valid.map(s=>s.weight||0));
  const topSet = valid.find(s => (s.weight||0) === topWeight) || valid[0];
  const isStrength = ex.type === "strength";
  const logs = book.logs.map(l => l.id !== logId ? l : {
    ...l,
    setDetails: valid,
    sets: valid.length,
    weight: topWeight || (isStrength ? 0 : null),
    hitTarget: valid.length >= ex.sets && valid.every(s => s.reps >= ex.reps),
    result: isStrength ? l.result : setsSummary(valid),
    editedAt: now.toISOString(),
  });
  let pr = reverted;
  if(isStrength && (!ex.prFromTestOnly || ex.isTest)) pr = applyPrIfBeaten(pr, logId, ex.lift, topWeight, topSet.reps, now.toISOString());
  // Accessories re-apply their estimated max exactly as logAccessory does.
  if(!isStrength && accessoryEstimates(ex, topWeight)){
    pr = applyPrIfBeaten(pr, logId, accessoryKey(ex), topWeight, topSet.reps, now.toISOString(), { estimated:true, label: ex.name });
  }
  return { logs, ...prPatch(book, pr) };
}

export function updateTextLog(book, logId, result, ctx){
  if(!result.trim()) return null;
  const now = nowOf(ctx);
  return { logs: book.logs.map(l => l.id !== logId ? l : { ...l, result: result.trim(), editedAt:now.toISOString() }) };
}

export function deleteLog(book, logId, ctx){
  const pr = revertPrsForLog(book, logId);
  const entry = book.logs.find(l => l.id === logId);
  const logs = book.logs.filter(l => l.id !== logId);
  let patch = { logs, ...prPatch(book, pr) };
  if(entry && entry.type === "run" && entry.isTest && book.run10k === entry.newRun10k){
    patch.run10k = entry.prevRun10k || null;
  }
  // If this test restarted a cycle, put the cycle back exactly where it was,
  // then let realignment pick up any other test still standing (e.g. deleting
  // Wednesday's max while Friday's remains).
  if(entry && entry.isTest){
    const restored = restoreSlotsAfterTestDelete(book.slotState, logId);
    const base = restored.touched ? restored.slotState : book.slotState;
    const r = realignSlotsAfterTests(base, logs, ctx.prog, ctx.total);
    if(restored.touched || r.changed) patch.slotState = r.slotState;
  }
  return patch;
}

// A time trial resets your current 10k (and so every pace). The previous value
// is kept on the log so deleting it restores the old paces exactly.
export function logRun(book, ex, km, sec, notes, ctx){
  if(!(km > 0) || !(sec > 0)) return null;
  const now = nowOf(ctx);
  const entry = {
    id: (ctx && ctx.id) || uid(now), date: now.toISOString(), day: ctx.day, type:"run",
    exerciseId: ex.id, exerciseName: ex.isTest ? "10k Time Trial" : ex.name, movement: ex.movement,
    programKey: ex.programKey || null, slot: ex.slot || null, role: ex.role || null,
    km, sec, notes: notes || "", isTest: !!ex.isTest, result: runResult(km, sec, notes),
  };
  const patch = {};
  if(ex.isTest){
    entry.prevRun10k = book.run10k || null;
    entry.newRun10k = Math.round(tenKEquivalent(km, sec));
    patch.run10k = entry.newRun10k;
  }
  patch.logs = [entry, ...book.logs];
  if(ex.isTest) Object.assign(patch, realignPatch(book.slotState, patch.logs, ctx));
  return patch;
}

export function updateRunLog(book, logId, km, sec, notes, ctx){
  if(!(km > 0) || !(sec > 0)) return null;
  const now = nowOf(ctx);
  let reset = null;
  const logs = book.logs.map(l=>{
    if(l.id !== logId) return l;
    const n = { ...l, km, sec, notes: notes || "", result: runResult(km, sec, notes), editedAt: now.toISOString() };
    if(l.isTest){ n.newRun10k = Math.round(tenKEquivalent(km, sec)); reset = n.newRun10k; }
    return n;
  });
  return reset ? { logs, run10k: reset } : { logs };
}

export function logConditioning(book, ex, result, ctx){
  const now = nowOf(ctx);
  return { logs: [{ id:(ctx && ctx.id) || uid(now), date:now.toISOString(), day:ctx.day,
    exerciseId:ex.id, exerciseName:ex.name, type:"conditioning", result }, ...book.logs] };
}

export function logSkill(book, ex, result, ctx){
  const now = nowOf(ctx);
  const logs = [{ id:(ctx && ctx.id) || uid(now), date:now.toISOString(), day:ctx.day,
    exerciseId:ex.id, exerciseName:ex.name, type:"skill", result, isTest:ex.isTest||false }, ...book.logs];
  return ex.isTest ? { logs, ...realignPatch(book.slotState, logs, ctx) } : { logs };
}

export function addJournal(book, text, ctx){
  if(!text.trim()) return null;
  const now = nowOf(ctx);
  return { journal: [{ id:(ctx && ctx.id) || uid(now), date:now.toISOString(), day:ctx.day, text }, ...book.journal] };
}

export function updateJournal(book, id, text, ctx){
  if(!String(text).trim() || !book.journal.some(j => j.id === id)) return null;
  const now = nowOf(ctx);
  return { journal: book.journal.map(j => j.id !== id ? j : { ...j, text: String(text).trim(), editedAt: now.toISOString() }) };
}

export function deleteJournal(book, id){
  if(!book.journal.some(j => j.id === id)) return null;
  return { journal: book.journal.filter(j => j.id !== id) };
}

// Copy a day's WOD into the history. Returns the patch and the new log's id.
export function logWod(book, w, ctx){
  const now = nowOf(ctx);
  const id = (ctx && ctx.id) || uid(now);
  return { id, patch: { logs: [{ id, date: now.toISOString(), day: ctx.day, type: "customWod", ...wodLogFields(w) }, ...book.logs] } };
}

// Bring an existing WOD history entry in line with an edited day WOD.
export function updateWodLog(book, logId, w, ctx){
  const now = nowOf(ctx);
  if(!book.logs.some(l => l.id === logId)) return null;
  return { logs: book.logs.map(l => l.id !== logId ? l : { ...l, ...wodLogFields(w), editedAt: now.toISOString() }) };
}
