// A realistic copy of what the old app (main, and this branch before the new
// engine) leaves in localStorage under "ironlog:*", for upgrade tests and the
// browser QA harness. Times are Europe/London; "now" is Thursday 3 Dec 2026.
//
//   - hybrid (old "athlete") is the active program, in week 2 of 6 after a
//     10k time trial and tests in the week of 16 Nov
//   - powerlifting is paused mid-block: shared __cycle in week 4 of 6
//   - CrossFit lifts still sit in the oldest day-keyed slotState
//     ("Monday".."Friday" at the top level, arbitrary start moments) with
//     "Monday-primary-*", "mon-2" and "sat-1" log ids
//   - a deadlift max still inflated by the old Epley-on-singles bug
//
// OLD_BASELINE is what the old engine (js/engine/cycle.js + migrations.js at
// commit 67eaa2c, the last build before the new engine) showed for this data
// at NOW: week in block per program/lift and the max per oneRMs key after its
// startup fixes. It was computed with that code before it was deleted; the
// upgrade tests assert the new engine shows the same.

export const NOW = "2026-12-03T10:00:00.000Z";       // Thursday 10:00 GMT
export const NOW_WEEK_ID = "2026-11-30";

const iso = (s) => new Date(s).toISOString();
const sets = (n, reps, weight) => Array.from({ length: n }, () => ({ reps, weight }));

const logs = [
  // ---- oldest build: day-keyed ids ----
  { id: "1697100000000", date: iso("2026-10-12T18:05:00Z"), day: "Monday", type: "strength", exerciseId: "Monday-primary-frontSquatPause",
    exerciseName: "Front Squat", lift: "frontSquat", setDetails: sets(4, 6, 80), sets: 4, reps: 6, weight: 80, hitTarget: true },
  { id: "1697100000001", date: iso("2026-10-12T18:30:00Z"), day: "Monday", type: "accessory", exerciseId: "mon-2",
    exerciseName: "Straight Leg Deadlift (RDL)", setDetails: sets(3, 8, 90), sets: 3, reps: 8, weight: 90, result: "3 x 8 @ 90kg" },
  { id: "1697400000000", date: iso("2026-10-15T18:00:00Z"), day: "Thursday", type: "accessory", exerciseId: "thu-3",
    exerciseName: "Lateral Raise", setDetails: sets(3, 15, 10), sets: 3, reps: 15, weight: 10, result: "3 x 15 @ 10kg" },
  { id: "1697600000000", date: iso("2026-10-17T09:00:00Z"), day: "Saturday", type: "conditioning", exerciseId: "sat-1",
    exerciseName: "Barbell Complex Cycling", result: "7 rounds @ 50kg" },

  // ---- powerlifting block 1 tests (week of 2 Nov) ----
  { id: "pl-t1", date: iso("2026-11-04T18:00:00Z"), day: "Wednesday", type: "strength", programKey: "powerlifting", exerciseId: "powerlifting:Wednesday:frontSquat:test",
    exerciseName: "Front Squat", lift: "frontSquat", movement: "front-squat", slot: "frontSquat", role: "test", isTest: true,
    setDetails: [{ reps: 1, weight: 112.5 }], sets: 1, reps: 1, weight: 112.5, hitTarget: true },
  { id: "pl-t2", date: iso("2026-11-04T18:20:00Z"), day: "Wednesday", type: "strength", programKey: "powerlifting", exerciseId: "powerlifting:Wednesday:bench:test",
    exerciseName: "Bench Press", lift: "bench", movement: "bench-press", slot: "bench", role: "test", isTest: true,
    setDetails: [{ reps: 1, weight: 95 }], sets: 1, reps: 1, weight: 95, hitTarget: true },
  { id: "pl-t3", date: iso("2026-11-04T18:40:00Z"), day: "Wednesday", type: "strength", programKey: "powerlifting", exerciseId: "powerlifting:Wednesday:deadlift:test",
    exerciseName: "Deadlift", lift: "deadlift", movement: "deadlift", slot: "deadlift", role: "test", isTest: true,
    setDetails: [{ reps: 1, weight: 170 }], sets: 1, reps: 1, weight: 170, hitTarget: true },
  { id: "pl-t4", date: iso("2026-11-04T19:00:00Z"), day: "Wednesday", type: "strength", programKey: "powerlifting", exerciseId: "powerlifting:Wednesday:ohp:test",
    exerciseName: "Strict Press", lift: "ohp", movement: "strict-press", slot: "ohp", role: "test", isTest: true,
    setDetails: [{ reps: 1, weight: 62.5 }], sets: 1, reps: 1, weight: 62.5, hitTarget: true },
  { id: "pl-t5", date: iso("2026-11-06T18:00:00Z"), day: "Friday", type: "strength", programKey: "powerlifting", exerciseId: "powerlifting:Friday:hipThrust:test",
    exerciseName: "Hip Thrust", lift: "hipThrust", movement: "hip-thrust", slot: "hipThrust", role: "test", isTest: true,
    setDetails: [{ reps: 5, weight: 140 }], sets: 1, reps: 5, weight: 140, hitTarget: true },
  { id: "pl-t6", date: iso("2026-11-06T18:20:00Z"), day: "Friday", type: "strength", programKey: "powerlifting", exerciseId: "powerlifting:Friday:pullup:test",
    exerciseName: "Weighted Pull-up", lift: "weightedPullup", movement: "weighted-pull-up", slot: "pullup", role: "test", isTest: true,
    setDetails: [{ reps: 1, weight: 30 }], sets: 1, reps: 1, weight: 30, hitTarget: true },
  // ---- powerlifting block 2 (started week of 9 Nov) ----
  { id: "pl-1", date: iso("2026-11-09T18:00:00Z"), day: "Monday", type: "strength", programKey: "powerlifting", exerciseId: "powerlifting:Monday:frontSquat",
    exerciseName: "Front Squat", lift: "frontSquat", movement: "front-squat", slot: "frontSquat", role: "heavy",
    setDetails: sets(4, 6, 85), sets: 4, reps: 6, weight: 85, hitTarget: true },
  { id: "pl-2", date: iso("2026-11-09T18:40:00Z"), day: "Monday", type: "accessory", programKey: "powerlifting", exerciseId: "powerlifting:Monday:acc:straight-leg-deadlift",
    exerciseName: "Straight Leg Deadlift (RDL)", movement: "straight-leg-deadlift", setDetails: sets(3, 8, 100), sets: 3, reps: 8, weight: 100, result: "3 x 8 @ 100kg" },
  { id: "pl-3", date: iso("2026-11-16T18:00:00Z"), day: "Monday", type: "strength", programKey: "powerlifting", exerciseId: "powerlifting:Monday:frontSquat",
    exerciseName: "Front Squat", lift: "frontSquat", movement: "front-squat", slot: "frontSquat", role: "heavy",
    setDetails: sets(5, 3, 92.5), sets: 5, reps: 3, weight: 92.5, hitTarget: true },
  { id: "pl-4", date: iso("2026-11-17T18:00:00Z"), day: "Tuesday", type: "strength", programKey: "powerlifting", exerciseId: "powerlifting:Tuesday:bench",
    exerciseName: "Bench Press", lift: "bench", movement: "bench-press", slot: "bench", role: "heavy",
    setDetails: sets(4, 6, 77.5), sets: 4, reps: 6, weight: 77.5, hitTarget: true },
  { id: "pl-5", date: iso("2026-11-20T18:00:00Z"), day: "Friday", type: "strength", programKey: "powerlifting", exerciseId: "powerlifting:Friday:pullup",
    exerciseName: "Weighted Pull-up", lift: "weightedPullup", movement: "weighted-pull-up", slot: "pullup", role: "heavy",
    setDetails: sets(4, 5, 17.5), sets: 4, reps: 5, weight: 17.5, hitTarget: true },

  // ---- hybrid ("athlete") tests in the week of 16 Nov ----
  { id: "hy-t1", date: iso("2026-11-18T18:00:00Z"), day: "Wednesday", type: "strength", programKey: "athlete", exerciseId: "athlete:Wednesday:clean:test",
    exerciseName: "Clean", lift: "clean", movement: "clean", slot: "clean", role: "test", isTest: true,
    setDetails: [{ reps: 1, weight: 85 }], sets: 1, reps: 1, weight: 85, hitTarget: true },
  { id: "hy-t2", date: iso("2026-11-18T18:30:00Z"), day: "Wednesday", type: "strength", programKey: "athlete", exerciseId: "athlete:Wednesday:frontSquat:test",
    exerciseName: "Front Squat", lift: "frontSquat", movement: "front-squat", slot: "frontSquat", role: "test", isTest: true,
    setDetails: [{ reps: 1, weight: 115 }], sets: 1, reps: 1, weight: 115, hitTarget: true },
  { id: "hy-tt", date: iso("2026-11-21T09:00:00Z"), day: "Saturday", type: "run", programKey: "athlete", exerciseId: "athlete:Saturday:longRun:test",
    exerciseName: "10k Time Trial", movement: "long-run", slot: "longRun", role: "run", isTest: true,
    km: 10, sec: 2820, notes: "Windy", result: "10km in 47:00 (4:42/km) - Windy", prevRun10k: 2900, newRun10k: 2820 },
  // ---- hybrid block in progress (started week of 23 Nov) ----
  { id: "hy-1", date: iso("2026-11-23T07:00:00Z"), day: "Monday", type: "strength", programKey: "athlete", exerciseId: "athlete:Monday:clean",
    exerciseName: "Clean", lift: "clean", movement: "clean", slot: "clean", role: "heavy",
    setDetails: sets(6, 2, 70), sets: 6, reps: 2, weight: 70, hitTarget: true },
  { id: "hy-2", date: iso("2026-11-24T07:00:00Z"), day: "Tuesday", type: "run", programKey: "athlete", exerciseId: "athlete:Tuesday:intervalRun",
    exerciseName: "Intervals", movement: "interval-run", slot: "intervalRun", role: "run", km: 8, sec: 2400, notes: "",
    result: "8km in 40:00 (5:00/km)" },
  { id: "hy-3", date: iso("2026-11-24T07:45:00Z"), day: "Tuesday", type: "accessory", programKey: "athlete", exerciseId: "athlete:Tuesday:acc:incline-db-press",
    exerciseName: "Incline DB Press", movement: "incline-db-press", setDetails: sets(3, 10, 24), sets: 3, reps: 10, weight: 24, result: "3 x 10 @ 24kg" },
  { id: "hy-4", date: iso("2026-11-28T08:00:00Z"), day: "Saturday", type: "run", programKey: "athlete", exerciseId: "athlete:Saturday:longRun",
    exerciseName: "Long Run", movement: "long-run", slot: "longRun", role: "run", km: 14, sec: 4620, notes: "", result: "14km in 1:17:00 (5:30/km)" },
  { id: "wod-1", date: iso("2026-11-28T11:00:00Z"), day: "Saturday", type: "customWod", title: "Fran", format: "For Time", timeCap: null,
    movements: [{ name: "Thruster", scheme: "21-15-9", load: "42.5" }, { name: "Pull-up", scheme: "21-15-9", load: "" }], rawText: "21-15-9 thrusters 42.5, pull-ups", result: "6:12" },
  // ---- this week ----
  { id: "hy-5", date: iso("2026-11-30T07:00:00Z"), day: "Monday", type: "strength", programKey: "athlete", exerciseId: "athlete:Monday:clean",
    exerciseName: "Clean", lift: "clean", movement: "clean", slot: "clean", role: "heavy",
    setDetails: sets(6, 2, 72.5), sets: 6, reps: 2, weight: 72.5, hitTarget: true },
  { id: "hy-6", date: iso("2026-12-01T07:00:00Z"), day: "Tuesday", type: "run", programKey: "athlete", exerciseId: "athlete:Tuesday:intervalRun",
    exerciseName: "Intervals", movement: "interval-run", slot: "intervalRun", role: "run", km: 8.4, sec: 2460, notes: "Felt good",
    result: "8.4km in 41:00 (4:53/km) - Felt good" },
];

const prs = [
  { id: "pl-t1-pr", logId: "pl-t1", date: logs.find((l) => l.id === "pl-t1").date, lift: "frontSquat", estOneRM: 112.5, prevOneRM: 105, weight: 112.5, reps: 1, estimated: false, label: null },
  // Inflated by the old Epley-on-singles bug: 170 x (1 + 1/30) = 175.7.
  { id: "pl-t3-pr", logId: "pl-t3", date: logs.find((l) => l.id === "pl-t3").date, lift: "deadlift", estOneRM: 175.7, prevOneRM: 160, weight: 170, reps: 1, estimated: false, label: null },
  { id: "pl-t5-pr", logId: "pl-t5", date: logs.find((l) => l.id === "pl-t5").date, lift: "hipThrust", estOneRM: 163.3, prevOneRM: 150, weight: 140, reps: 5, estimated: false, label: null },
  { id: "pl-2-pr", logId: "pl-2", date: logs.find((l) => l.id === "pl-2").date, lift: "straight-leg-deadlift", estOneRM: 126.7, prevOneRM: 120, weight: 100, reps: 8, estimated: true, label: "Straight Leg Deadlift (RDL)" },
  { id: "hy-t2-pr", logId: "hy-t2", date: logs.find((l) => l.id === "hy-t2").date, lift: "frontSquat", estOneRM: 115, prevOneRM: 112.5, weight: 115, reps: 1, estimated: false, label: null },
];

const oneRMs = {
  squat: 120, frontSquat: 115, overheadSquat: 0, deadlift: 175.7, sumoDeadlift: 0, bench: 95, ohp: 62.5, pushPress: 0, pushJerk: 0, splitJerk: 0,
  snatch: 0, powerSnatch: 0, hangSnatch: 0, clean: 85, powerClean: 0, hangClean: 0, cleanAndJerk: 0, thruster: 0,
  hipThrust: 163.3, weightedPullup: 30, "straight-leg-deadlift": 126.7, "incline-db-press": 32,
  // An accessory estimate from a carry: the old startup fix drops it.
  "heavy-farmers-carry": 210,
};

const slotState = {
  // Oldest build: block state per weekday, any start moment, no anchors.
  Monday: { blockKey: "frontSquatPause", startDate: iso("2026-11-11T18:22:00Z"), staggerVersion: 2 },
  Tuesday: { blockKey: "benchPaused", startDate: iso("2026-11-24T07:00:00Z"), staggerVersion: 2 },
  Wednesday: { blockKey: "hipThrustDouble", startDate: iso("2026-11-01T12:00:00Z"), staggerVersion: 2 },
  Thursday: { blockKey: "strictPressVolume", startDate: iso("2026-10-20T08:00:00Z"), staggerVersion: 2 },
  Friday: { blockKey: "deadliftCluster", startDate: iso("2026-10-28T09:00:00Z"), staggerVersion: 2 },
  // Per-program build: Sunday 00:00 anchors.
  powerlifting: { __cycle: { startDate: "2026-11-08T00:00:00.000Z", lastTestLogId: "pl-t6", testedWeek: "2026-11-01T00:00:00.000Z",
    prevStartDate: "2026-09-26T23:00:00.000Z", prevTestLogId: null, prevTestedWeek: null } },
  athlete: { __cycle: { startDate: "2026-11-22T00:00:00.000Z", lastTestLogId: "hy-tt", testedWeek: "2026-11-15T00:00:00.000Z",
    prevStartDate: "2026-10-11T23:00:00.000Z", prevTestLogId: null, prevTestedWeek: null } },
};

const journal = [
  { id: "j1", date: iso("2026-11-16T19:00:00Z"), day: "Monday", text: "Left knee fine on front squats." },
  { id: "j2", date: iso("2026-12-01T08:00:00Z"), day: "Tuesday", text: "Intervals felt smooth." },
];

const dayWods = {
  Monday: { title: "Murph (half)", format: "For Time", timeCap: null, movements: [{ name: "Run", scheme: "800m", load: "" }],
    rawText: "800m run, 50 pull-ups, 100 push-ups, 150 squats, 800m run", result: "24:10", savedAt: iso("2026-11-30T19:00:00Z"), savedToHistory: false },
  // Saved last week: the old app drops it on load; the new one keeps it under last week's date.
  Friday: { title: "Grace", format: "For Time", timeCap: null, movements: [], rawText: "30 clean and jerks 60kg", result: "", savedAt: iso("2026-11-27T12:00:00Z"), savedToHistory: false },
};

const setTicks = { weekStart: "2026-11-29T23:00:00.000Z", ticks: { "athlete:Monday:clean": [true, true, true, true, true, true] } };
const settings = { programKey: "athlete", blockWeeks: 6, run10k: 2820 };

// Parsed values of every old key the live app writes.
export function oldData({ withProfile = false } = {}) {
  const d = structuredClone({ oneRMs, logs, prs, journal, slotState, dayWods, setTicks, settings });
  if (withProfile) {
    // Written only by the Settings/day-notes build on this branch.
    d.profile = { bodyweightKg: 84, bodyweightAt: iso("2026-11-20T08:00:00Z"), sex: "male", trainingHistory: "3plus", equipment: null, gymPreset: "full",
      runGoal: { distanceM: 10000, timeSec: 2700 } };
    d.dayNotes = { Monday: "5 min bike\n90/90 hips 2 x 8", Thursday: "Left knee: Spanish squat holds before squats" };
  }
  return d;
}

// The same as localStorage holds it: "ironlog:<key>" -> JSON text.
export function oldStorage(opts) {
  return Object.fromEntries(Object.entries(oldData(opts)).map(([k, v]) => [`ironlog:${k}`, JSON.stringify(v)]));
}

// What the old engine showed at NOW (see the header).
export const OLD_BASELINE = {
  activeProgram: "athlete",
  blockWeeks: 6,
  weekInBlock: {
    athlete: 2,
    powerlifting: 4,
    crossfit: { frontSquat: 4, bench: 2, hipThrust: 5, ohp: 6, deadlift: 6 },
  },
  // oneRMs after the old startup fixes: deadlift back to the 170 actually
  // lifted, the carry "max" dropped. squat 120 is the untouched default.
  oneRMs: { squat: 120, frontSquat: 115, deadlift: 170, bench: 95, ohp: 62.5, clean: 85, hipThrust: 163.3, weightedPullup: 30,
    "straight-leg-deadlift": 126.7, "incline-db-press": 32 },
};
