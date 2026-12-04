// Load table and rounding (engine.md §d.1, D8).
import loadsData from "./data/loads.js";

const RTS = loadsData.loadTable.rtsPercent;   // keys "1", "1.5", ... "10"
const TAIL = loadsData.loadTable.tail;          // { scale: 0.9853, divisor: 30, nMax: 20 }

// Fraction of 1RM for `reps` done with `rir` reps in reserve.
export function loadPct(reps, rir = 0) {
  const n = reps + (rir || 0);
  if (n <= 1) return 1;
  if (n <= 10) {
    const lo = Math.floor(n * 2) / 2, hi = Math.ceil(n * 2) / 2;
    const a = RTS[String(lo)] / 100, b = RTS[String(hi)] / 100;
    return lo === hi ? a : a + (b - a) * ((n - lo) / 0.5);
  }
  return TAIL.scale / (1 + Math.min(n, TAIL.nMax) / TAIL.divisor);
}

// Estimated 1RM from a set.
export const e1rm = (kg, reps, rir = 0) => kg / loadPct(reps, rir);

// RPE -> RIR.
export const rirFromRpe = (rpe) => 10 - rpe;

// RIR of a logged set: `rir`, else `10 - rpe`, else null.
export function setRir(set) {
  if (set == null) return null;
  if (typeof set.rir === "number" && isFinite(set.rir)) return set.rir;
  if (typeof set.rpe === "number" && isFinite(set.rpe)) return 10 - set.rpe;
  return null;
}

// Round DOWN to the step, so a target RIR is never undershot (§d).
export function roundDown(kg, step) {
  if (!(step > 0)) return Math.round(kg * 10) / 10;
  const v = Math.floor(kg / step + 1e-9) * step;
  return Math.round(v * 1000) / 1000;
}
export function roundNearest(kg, step) {
  if (!(step > 0)) return Math.round(kg * 10) / 10;
  return Math.round(Math.round(kg / step) * step * 1000) / 1000;
}

// Load step for an exercise: LIB `increment`, else the loads.json fallback
// for its equipment.
export function incrementFor(ex) {
  if (ex && ex.increment > 0) return ex.increment;
  const r = loadsData.rounding;
  const eq = ex?.equipment || [];
  if (eq.includes("dumbbell")) return r.dumbbellKg;
  if (eq.includes("kettlebell")) return r.kettlebellKg;
  if (eq.includes("sled")) return r.sledKg;
  if (eq.includes("machine") || eq.includes("cable")) return r.machineKg;
  return r.barbellKg;
}

export const EMPTY_BAR_KG = 20;   // [Guessing] §d: loads never below the empty bar

// A prescribed load for an exercise: rounded down to its step and never
// below the empty barbell for barbell lifts.
export function prescribeKg(kg, ex) {
  const step = incrementFor(ex);
  let v = roundDown(kg, step);
  if ((ex?.equipment || []).includes("barbell") && v < EMPTY_BAR_KG) v = EMPTY_BAR_KG;
  return Math.max(0, v);
}

// The weight a test shows for `reps` (a top single, triple or rep max at
// RPE 9): TM x pct(reps, RIR 1), to the NEAREST step (audit P1). tm.js reads
// a test logged at exactly this weight back as the same TM, so a lifter who
// does what the test says keeps their max.
export const TEST_RIR = 1;
export function testTargetKg(tm, reps, step) {
  if (!(tm > 0)) return null;
  return roundNearest(tm * loadPct(reps, TEST_RIR), step);
}

