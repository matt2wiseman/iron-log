// Training maxes (engine.md §f, D19, D31): a fold over seed events and logs.
// Nothing derived is stored, so deleting a log and re-running the fold
// restores the earlier value.
import { loadPct, setRir, incrementFor, testTargetKg } from "./loadtable.js";
import { weekIdAt, dateKeyOf, daysBetween } from "./dates.js";
import { dataOf } from "./context.js";
import { round1 } from "./util.js";

export const QUALIFYING_ROLES = ["heavy", "medium", "volume"];
export const WINDOW_DAYS = 21, WINDOW_SIZE = 3;
export const BUDGET = { lower: 0.025, upper: 0.02 };
export const FALL_BELOW = 0.97, FALL_FLOOR = 0.95;
export const PROBE_AGREE = 0.05;

const LOWER_PATTERNS = /^(squat|hinge|lunge|singleLeg|hipExtension|kneeFlexion|kneeExtension|calf|olympic|carry|sled)/i;
// "lower" or "upper" for an exercise: program lift bodyHalf, else LIB pattern.
export function bodyHalfOf(exercise, { data, bodyHalf } = {}) {
  if (bodyHalf) return bodyHalf;
  const ex = dataOf(data).library.byId[exercise];
  return ex && LOWER_PATTERNS.test(ex.pattern || "") ? "lower" : "upper";
}

const setValue = (s, rir) => s.weight / loadPct(s.reps, rir);
const validSet = (s) => s && s.weight > 0 && s.reps >= 1;

// RIR of a test set: logged, else what the test asked for. An AMRAP (and a
// true max) goes to failure, RIR 0; a rep max stops with 1 rep left; a top
// single or triple is prescribed at RPE 9 (audit S2: a single logged without
// an RPE is the prescribed single, not a max).
export function testRir(s, log) {
  const r = setRir(s);
  if (r != null) return r;
  return log.testProtocol === "amrap" || log.testProtocol === "true1RM" ? 0 : 1;
}

// A test result more than this far from the current max is held until the
// user confirms it (audit S2): a typo (1500 for 150) or a bad day should not
// set next block's loads on its own. The log is kept either way.
export const CONFIRM_BAND = 0.15;
export const needsConfirm = (proposed, current) => current > 0 && Math.abs(proposed / current - 1) > CONFIRM_BAND;

// One step of the fold. tm = { kg, window, budgetWeek, budgetLeft } (kg may be null).
// ctx = { half: "lower"|"upper", testsOnly, estimateMax, noConfirm }. Returns { tm, change: { reason, from, to } }.
export function updateTrainingMax(tm, item, ctx = {}) {
  const state = { kg: null, window: [], budgetWeek: null, budgetLeft: 0, ...(tm || {}) };
  const before = state.kg;
  let reason = "none";
  const date = dateKeyOf(item.date ?? item.at);
  if (item.type === "tmSet" || item.kind === "seed") {
    state.kg = item.kg; state.window = []; reason = "seed";
  } else if (item.isTest) {
    const sets = (item.setDetails || []).filter(validSet);
    if (sets.length) {
      const top = sets.reduce((a, s) => (setValue(s, testRir(s, item)) > setValue(a, testRir(a, item)) ? s : a));
      const best = setValue(top, testRir(top, item));
      // Done exactly as shown (audit P1): the target weight for those reps,
      // no RPE logged. The test confirms the max; it does not move it.
      if (state.kg != null && ctx.inc > 0 && !ctx.noMatch && setRir(top) == null && !["amrap", "true1RM"].includes(item.testProtocol)
        && Math.abs(top.weight - testTargetKg(state.kg, top.reps, ctx.inc)) <= ctx.inc / 2 + 1e-9) {
        state.window = [];
        return { tm: state, change: { reason: "test", from: round1(before), to: round1(before), asPrescribed: true } };
      }
      if (state.kg != null && !ctx.noConfirm && needsConfirm(best, state.kg) && !item.tmConfirmed) {
        reason = "needsConfirm";
        return { tm: state, change: { reason, from: round1(before), to: round1(before), proposed: round1(best), needsConfirm: true } };
      }
      state.kg = best; state.window = []; reason = "test";
    } else reason = "invalidTest";
  } else if (state.kg == null && item.findRir != null && QUALIFYING_ROLES.includes(item.role) && ctx.estimateMax !== false) {
    // No max yet (audit M1, §h.2 step 4): a "find your weight" session at the
    // prescribed RIR gives a provisional e1RM; two sessions within 21 days
    // that agree within 5% set the max (their mean) as an estimate.
    const q = (item.setDetails || []).filter((s) => validSet(s) && s.reps <= 10);
    if (q.length) {
      const v = Math.max(...q.map((s) => setValue(s, setRir(s) ?? item.findRir)));
      state.probe = [...(state.probe || []).filter((w) => daysBetween(w.date, date) <= WINDOW_DAYS), { date, v }].slice(-2);
      const [a, b] = state.probe;
      if (b && Math.abs(a.v - b.v) <= PROBE_AGREE * Math.max(a.v, b.v)) { state.kg = (a.v + b.v) / 2; state.probe = []; reason = "found"; }
      else reason = "probe";
    } else reason = "notQualifying";
  } else if (QUALIFYING_ROLES.includes(item.role) && !item.estimate && !ctx.testsOnly && ctx.estimateMax !== false) {
    const q = (item.setDetails || []).filter(validSet).map((s) => ({ ...s, rir: setRir(s) ?? (s.amrap ? 0 : null) }))
      .filter((s) => s.reps <= 6 && s.rir != null && s.rir <= 3);
    if (q.length && state.kg != null) {
      const v = Math.max(...q.map((s) => setValue(s, s.rir)));
      state.window = [...state.window.filter((w) => daysBetween(w.date, date) <= WINDOW_DAYS), { date, v }].slice(-WINDOW_SIZE);
      if (state.window.length >= 2) {
        const vs = state.window.map((w) => w.v).sort((a, b) => a - b);
        const m = vs.length === 3 ? vs[1] : (vs[0] + vs[1]) / 2;
        const wk = weekIdAt(date);
        if (wk !== state.budgetWeek) { state.budgetWeek = wk; state.budgetLeft = (BUDGET[ctx.half || "lower"]) * state.kg; }
        if (m > state.kg) {
          const raise = Math.min(m - state.kg, state.budgetLeft);
          state.budgetLeft -= raise; reason = raise < m - state.kg ? "capped" : "raise"; state.kg += raise;
        } else if (m < FALL_BELOW * state.kg) { state.kg = Math.max(m, FALL_FLOOR * state.kg); reason = "fall"; }
      } else reason = "window<2";
    } else reason = q.length ? "noTM" : "notQualifying";
  } else reason = "notQualifying";
  return { tm: state, change: { reason, from: before == null ? null : round1(before), to: state.kg == null ? null : round1(state.kg) } };
}

const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
// Full timestamp of a fold item, when it has one: an event's `at`, or a log
// stored with an ISO date (not a bare "YYYY-MM-DD").
const stampOf = (raw) => (typeof raw === "string" && raw.length > 10 && !isNaN(new Date(raw)) ? new Date(raw).toISOString() : null);
// Same calendar day: by timestamp when both items have one (a max typed in
// after that day's test wins), otherwise in input order (seeds first).
const byDateThenTime = (a, b) => byDate(a, b) || (a.ts && b.ts ? (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : 0) : 0);

// Fold for one exercise. seeds: tmSet events ({ kg, at|date, id }); logs: that
// exercise's logs. Returns { tm, estimate, source, updatedAt, trail }.
export function trainingMaxFold(exercise, seeds, logs, ctx = {}) {
  const items = [
    ...seeds.map((e) => ({ ...e, kind: "seed", date: dateKeyOf(e.date ?? e.at), ts: stampOf(e.at ?? e.date) })),
    ...logs.filter((l) => l.exercise === exercise).map((l) => ({ ...l, kind: "log", date: dateKeyOf(l.date), ts: stampOf(l.date) })),
  ].sort(byDateThenTime);
  let tm = null, estimate = false, source = null, updatedAt = null, pendingConfirm = null;
  const trail = [];
  for (const it of items) {
    const r = updateTrainingMax(tm, it, ctx);
    tm = r.tm;
    if (r.change.reason === "seed") { estimate = !!it.estimate; source = it.source ?? "user"; updatedAt = it.date; pendingConfirm = null; }
    else if (r.change.reason === "found") { estimate = true; source = "training"; updatedAt = it.date; }
    else if (["test", "raise", "capped", "fall"].includes(r.change.reason)) { estimate = false; source = r.change.reason === "test" ? "test" : "training"; updatedAt = it.date; }
    if (r.change.reason === "test") pendingConfirm = null;
    if (r.change.needsConfirm) pendingConfirm = { logId: it.id, date: it.date, kg: r.change.proposed, from: r.change.from, pct: Math.round((r.change.proposed / r.change.from - 1) * 100) };
    trail.push({ date: it.date, id: it.id, reason: r.change.reason, from: r.change.from, to: r.change.to, ...(r.change.needsConfirm ? { proposed: r.change.proposed } : {}) });
  }
  return { tm: tm?.kg == null ? null : round1(tm.kg), estimate, source, updatedAt, trail, pendingConfirm };
}

// Weighted calisthenics (§d.6): the max is system mass, bodyweight + added.
// Migration seeds the old weighted pull-up max as added kg (`basis: "addedKg"`,
// §i row 10) and logs record the added kg, so both convert once a bodyweight
// is known. Without one the max stays in added kg and is flagged.
export const isAddedLoad = (lib) => !!(lib?.bodyweight && lib?.addedLoad);
function toSystemMass(seeds, logs, bw) {
  const addBw = (w) => round1((Number(w) || 0) + bw);
  return {
    seeds: seeds.map((e) => (e.basis === "addedKg" ? { ...e, kg: addBw(e.kg), basis: "systemKg" } : e)),
    logs: logs.map((l) => (Array.isArray(l.setDetails) ? { ...l, setDetails: l.setDetails.map((s) => ({ ...s, weight: addBw(s.addedKg ?? s.weight) })) } : l)),
  };
}

// trainingMaxes(state, logs, at, { bodyweightKg }) -> { [exercise]: { kg, source, estimate, updatedAt, history } } (§f).
// ctxFor(exercise) may supply { half, testsOnly, estimateMax } (prescribe knows the block model).
// Added-load exercises also carry { basis: "systemKg", bodyweightKg, addedKg } with a
// bodyweight, else { basis: "addedKg", needsBodyweight: true }.
export function trainingMaxes(state, logs = [], at = null, { data, ctxFor, bodyweightKg = null } = {}) {
  const D = dataOf(data);
  const cut = at ? dateKeyOf(at) : null;
  const bw = bodyweightKg > 0 ? bodyweightKg : null;
  const seedsBy = {};
  for (const e of state?.events || []) {
    if (e.type !== "tmSet" || !e.exercise) continue;
    const d = dateKeyOf(e.date ?? e.at);
    // Migrated maxes stand for what the user already had, so they count on
    // every date; other seeds only from their own date.
    if (cut && d > cut && e.source !== "migration") continue;
    (seedsBy[e.exercise] ||= []).push({ ...e, id: e.id ?? `tmSet:${e.at}` });
  }
  const logsBy = {};
  for (const l of logs) {
    if (!l?.exercise || l.type === "customWod" || l.type === "run") continue;
    if (cut && dateKeyOf(l.date) > cut) continue;
    (logsBy[l.exercise] ||= []).push(l);
  }
  const out = {};
  for (const ex of new Set([...Object.keys(seedsBy), ...Object.keys(logsBy)])) {
    const lib = D.library.byId[ex];
    const ctx = { half: bodyHalfOf(ex, { data }), estimateMax: lib?.estimateMax !== false, ...(ctxFor?.(ex) || {}) };
    const added = isAddedLoad(lib);
    const src = added && bw ? toSystemMass(seedsBy[ex] || [], logsBy[ex] || [], bw) : { seeds: seedsBy[ex] || [], logs: logsBy[ex] || [] };
    // Added kg alone (no bodyweight) is too small a number for a % check.
    // The step a test target was rounded to (P1); added-load maxes have no plain target.
    if (!added) ctx.inc = incrementFor(lib); else ctx.noMatch = true;
    const r = trainingMaxFold(ex, src.seeds, src.logs, added && !bw ? { ...ctx, noConfirm: true } : ctx);
    if (r.tm == null) continue;
    out[ex] = { kg: r.tm, source: r.source, estimate: r.estimate, updatedAt: r.updatedAt, history: r.trail };
    // A test far from the max waits for "Use it" (audit S2); the UI asks.
    if (r.pendingConfirm) out[ex].pendingConfirm = r.pendingConfirm;
    if (added) Object.assign(out[ex], bw ? { basis: "systemKg", bodyweightKg: bw, addedKg: round1(r.tm - bw) } : { basis: "addedKg", needsBodyweight: true });
  }
  return out;
}

// PRs derived from logs (§f): a log is a PR when its best e1RM (reps <= 10,
// RIR known or 0 for tests) or its heaviest weight at a rep count beats every
// earlier log of that exercise.
export function personalRecords(logs = []) {
  const best = {}, out = [];
  const sorted = logs.filter((l) => l?.exercise && Array.isArray(l.setDetails) && !l.estimate).slice().sort(byDate);
  for (const l of sorted) {
    const b = (best[l.exercise] ||= { e1rm: 0, atReps: {} });
    let e = 0; const reps = {};
    for (const s of l.setDetails.filter(validSet)) {
      const rir = setRir(s) ?? (l.isTest ? 0 : null);
      if (rir != null && s.reps <= 10) e = Math.max(e, setValue(s, rir));
      reps[s.reps] = Math.max(reps[s.reps] || 0, s.weight);
    }
    const kinds = [];
    if (e > 0 && e > b.e1rm) { if (b.e1rm > 0) kinds.push({ kind: "e1rm", value: round1(e), prev: round1(b.e1rm) }); b.e1rm = e; }
    for (const [r, w] of Object.entries(reps)) {
      if (w > (b.atReps[r] || 0)) { if (b.atReps[r]) kinds.push({ kind: "repMax", reps: +r, value: w, prev: b.atReps[r] }); b.atReps[r] = w; }
    }
    if (kinds.length) out.push({ logId: l.id, date: l.date, exercise: l.exercise, records: kinds });
  }
  return out;
}
