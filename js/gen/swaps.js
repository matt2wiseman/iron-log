// Substitutions (engine.md §h, D22, D33, D35).
import { dataOf } from "./context.js";
import { round1, round4, tierIndex } from "./util.js";
import { dateKeyOf } from "./dates.js";

const CONF = { high: 3, medium: 2, low: 1 };
export const CAP_FACTOR = 0.8;

// Swap key of a part (§h.1). An accessory's program-wide ("Everywhere") key
// is its exercise, `ex:${id}`: the swap changes that exercise wherever it
// appears in the program, not every accessory with the same movement pattern.
export function swapKey(part, scope = "program", sessionKey = null) {
  if (part.kind === "lift") return part.variant ? `variant:${part.variant}` : part.lift;
  if (part.kind === "accessory") return scope === "program" ? (part.exercise ? `ex:${part.exercise}` : `pattern:${part.pattern}`) : `${sessionKey}:${part.id}`;
  if (part.kind === "conditioning") return part.station || `mv:${part.slot ?? part.id}`;
  return `${sessionKey}:${part.id}`;
}

// Accessory exercises of a program by its (program-data) pattern.
function accessoriesByPattern(program) {
  const out = {};
  for (const s of Object.values(program?.sessions || {}))
    for (const p of s.parts || []) if (p.kind === "accessory" && p.exercise) (out[p.pattern] ??= []).includes(p.exercise) || out[p.pattern].push(p.exercise);
  return out;
}

// Migration: program-scope accessory swaps stored under the old
// `pattern:${pattern}` key become `ex:${exercise}` swaps. A swap that records
// the exercise it replaced (`from`) keeps to that exercise; one without (the
// v1 upgrade's) becomes one swap per exercise with that pattern, so it still
// covers what it covered. Returns the same array when nothing changed.
export function upgradeSwapKeys(swaps, programKey, { data } = {}) {
  if (!Array.isArray(swaps) || !swaps.some((s) => typeof s?.key === "string" && s.key.startsWith("pattern:"))) return swaps;
  const byPattern = accessoriesByPattern(dataOf(data).programs[programKey]);
  const out = [];
  for (const s of swaps) {
    if (typeof s?.key !== "string" || !s.key.startsWith("pattern:")) { out.push(s); continue; }
    const exercises = s.from ? [s.from] : byPattern[s.key.slice("pattern:".length)] || [];
    if (!exercises.length) { out.push(s); continue; }
    exercises.forEach((ex, i) => out.push({ ...s, id: i ? `${s.id}-${i + 1}` : s.id, key: `ex:${ex}`, ...(s.from ? {} : { from: ex }) }));
  }
  return out;
}

// upgradeSwapKeys over every program state: { [program]: state }. Returns the
// same object when nothing changed.
export function upgradeProgramStateSwaps(programStates, { data } = {}) {
  let out = programStates;
  for (const [k, st] of Object.entries(programStates || {})) {
    const swaps = upgradeSwapKeys(st?.swaps, k, { data });
    if (swaps === st?.swaps) continue;
    if (out === programStates) out = { ...programStates };
    out[k] = { ...st, swaps };
  }
  return out;
}

// The swap in force for a key: today > session > program (§h.1).
export function findSwap(swaps = [], { key, altKeys = [], sessionKey, date }) {
  const keys = [key, ...altKeys];
  const d = date ? dateKeyOf(date) : null;
  const pick = (pred) => [...swaps].reverse().find((s) => keys.includes(s.key) && pred(s));
  return pick((s) => s.scope === "today" && d && s.date === d && (!s.sessionKey || s.sessionKey === sessionKey))
    ?? pick((s) => s.scope === "session" && s.sessionKey === sessionKey)
    ?? pick((s) => s.scope === "program") ?? null;
}

// tms: { [id]: kg } or { [id]: { kg, updatedAt } }.
const tmKg = (tms, id) => { const v = tms?.[id]; return v == null ? null : typeof v === "number" ? v : v.kg ?? null; };
const tmAt = (tms, id) => (typeof tms?.[id] === "object" ? tms[id].updatedAt || "" : "");

// Steps 1-4 of §h.2 for a candidate (engine-vectors.json -> swapEstimates).
export function resolveSwapEstimate(candidate, tms, { data, bodyweightKg = null } = {}) {
  const LIB = dataOf(data).library;
  const own = tmKg(tms, candidate);
  if (own) return { exercise: candidate, estimate: { kind: "ownMax", kg: own } };
  const opts = [];
  for (const r of LIB.ratios || []) {
    if (r.massBasis === "system" && !(bodyweightKg > 0)) continue;
    if (r.to === candidate && tmKg(tms, r.from)) opts.push({ fromId: r.from, ratio: r.ratio, conf: r.confidence, cap: r.useAs === "cap", kg: tmKg(tms, r.from) * r.ratio, dir: "direct", at: tmAt(tms, r.from) });
    if (r.from === candidate && tmKg(tms, r.to) && r.useAs !== "cap") opts.push({ fromId: r.to, ratio: round4(1 / r.ratio), conf: r.confidence, cap: false, kg: tmKg(tms, r.to) / r.ratio, dir: "reverse", at: tmAt(tms, r.to) });
  }
  if (!opts.length) return { exercise: candidate, estimate: { kind: LIB.byId[candidate]?.bodyweight ? "bodyweight" : "find" } };
  opts.sort((a, b) => CONF[b.conf] - CONF[a.conf] || (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
  const o = opts[0];
  return { exercise: candidate, loadMode: LIB.byId[candidate]?.loadMode === "rir" ? "rir" : "tm",
    estimate: { kind: "ratio", fromId: o.fromId, ratio: o.ratio, direction: o.dir, confidence: o.conf, kg: round1(o.cap ? o.kg * CAP_FACTOR : o.kg), capped: o.cap, estimate: true } };
}

// Load mode of an exercise (§h.2).
export function loadModeOf(ex) {
  if (!ex) return "rir";
  if (ex.bodyweight && ex.addedLoad) return "addedLoad";
  if (ex.bodyweight) return "bodyweight";
  return ex.loadMode === "rir" ? "rir" : "tm";
}

// §h.3: powerlifting competition-lift warning.
export function competitionWarning({ program, lift, defaultExercise, candidate, origin = "user", data }) {
  if (program !== "powerlifting" || origin !== "user" || !["squat", "bench", "deadlift"].includes(lift)) return null;
  const pr = dataOf(data).library.programRules?.powerlifting;
  if (!pr) return null;
  const ok = (pr.competitionLifts || []).includes(candidate) || (pr.allowedWithinFamily?.[defaultExercise] || []).includes(candidate);
  return ok ? null : { severity: "warn", code: "competitionLift", text: "This isn't a competition lift. Meet-day strength may not carry over." };
}

// resolveSwap(slot, candidateId, state, history, { origin }) (§h.2).
// slot = { program, lift?, kind, defaultExercise }; history = { tms, bodyweightKg }.
export function resolveSwap(slot, candidateId, state, history = {}, { origin = "user", data } = {}) {
  const LIB = dataOf(data).library;
  const ex = LIB.byId[candidateId];
  const r = resolveSwapEstimate(candidateId, history.tms || {}, { data, bodyweightKg: history.bodyweightKg });
  const warnings = [];
  const w = competitionWarning({ program: slot.program ?? state?.program, lift: slot.lift, defaultExercise: slot.defaultExercise, candidate: candidateId, origin, data });
  if (w) warnings.push(w);
  if (ex?.estimateMax === false) warnings.push({ severity: "note", code: "noMax", text: "Tested as a heavy set at RIR 1; no max is kept for it." });
  return { exercise: candidateId, loadMode: loadModeOf(ex), estimate: r.estimate, warnings };
}

// Equipment check (amendment A3): null/undefined = full gym, [] = nothing.
export function hasEquipment(ex, equipment) {
  if (equipment == null) return true;
  const have = new Set(equipment);
  // `equipment` lists alternatives (goblet squat: dumbbell or kettlebell); every `gear` item is needed.
  const eq = (ex.equipment || []).filter((x) => x !== "bodyweight");
  const eqOk = !eq.length || (ex.equipment || []).includes("bodyweight") || eq.some((x) => have.has(x));
  return eqOk && (ex.gear || []).every((x) => have.has(x));
}

// swapCandidates(slot, { level, gym, focus, scope }) (UX, §h.2).
export function swapCandidates(slot, { level = "intermediate", gym = null, focus = null, scope = "program", tms = {}, data } = {}) {
  const LIB = dataOf(data).library;
  const def = slot.defaultExercise;
  const rows = [], seen = new Set([def]);
  const push = (id, reason, viaSubs) => {
    if (seen.has(id)) return;
    seen.add(id);
    const ex = LIB.byId[id];
    if (!ex) return;
    let hidden = null;
    if (tierIndex(level) < tierIndex(ex.tierMin) || tierIndex(level) > tierIndex(ex.tierMax)) hidden = { reason: "level" };
    else if (!hasEquipment(ex, gym)) hidden = { reason: "equipment" };
    else if (focus && !(ex.focus || []).includes(focus)) hidden = { reason: "focus" };
    rows.push({ id, name: ex.name, reason: reason || null, substitute: viaSubs, patternDiffers: ex.pattern !== LIB.byId[def]?.pattern,
      estimate: resolveSwapEstimate(id, tms, { data }).estimate, loadMode: loadModeOf(ex), ...(hidden ? { hidden } : {}) });
  };
  for (const s of LIB.substitutions?.[def] || []) push(s.id, s.reason, true);
  const pattern = LIB.byId[def]?.pattern;
  for (const ex of LIB.exercises) if (pattern && ex.pattern === pattern) push(ex.id, null, false);
  const notices = [];
  const pr = LIB.programRules?.[slot.program];
  if (pr?.warnWhen) notices.push(...[].concat(pr.warnWhen));
  return { scope, rows, notices };
}

// blockEndReview(state, { blockEnded }) -> program/session swaps to confirm (§h.6).
export function blockEndReview(state, { blockEnded = true } = {}) {
  if (!blockEnded) return [];
  const answered = new Set((state?.events || []).filter((e) => e.type === "swapReview").map((e) => e.swapId));
  return (state?.swaps || []).filter((s) => (s.scope === "program" || s.scope === "session") && !answered.has(s.id))
    .map((s) => ({ swapId: s.id, key: s.key, from: s.from ?? null, to: s.exercise, default: "keep" }));
}

// Swaps in force for a new block: drops those answered keep: false.
export function activeSwaps(state) {
  const dropped = new Set((state?.events || []).filter((e) => e.type === "swapReview" && e.keep === false).map((e) => e.swapId));
  return (state?.swaps || []).filter((s) => !dropped.has(s.id));
}
