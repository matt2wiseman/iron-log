// Faults found in the December 30 review (docs/REVIEW.md), one test each.
import test from "node:test";
import assert from "node:assert/strict";

const G = await import("../../js/gen/index.js");
const { doubleProgression, linearProgression } = await import("../../js/gen/prescribe.js");
const { ensureProgram, carryDays } = await import("../../js/programs.js");
const { syncGymSwaps, plannedExercises, equipmentSwaps } = await import("../../js/gym.js");
const { assumedRunGoal } = await import("../../js/engine/paces.js");

const LIB = G.defaultData().library;
const NOW = new Date("2026-12-30T10:00:00");
const setsOf = (n, reps, weight) => Array.from({ length: n }, () => ({ reps, weight }));

test("double progression needs every planned set at the top of the range", () => {
  const part = { sets: 3, reps: [8, 12] }, ex = LIB.byId["db-row"];
  const log = (n) => [{ exercise: "db-row", date: "2026-12-01T10:00:00Z", hitTarget: n >= 3, setDetails: setsOf(n, 12, 20) }];
  assert.equal(doubleProgression(part, ex, log(1)).kg, 20, "1 of 3 sets: same weight");
  assert.equal(doubleProgression(part, ex, log(2)).kg, 20, "2 of 3 sets: same weight");
  assert.equal(doubleProgression(part, ex, log(3)).kg, 22, "all 3: up a step");
  // A light week plans fewer sets, and that log counts as complete.
  assert.equal(doubleProgression(part, ex, [{ ...log(2)[0], hitTarget: true, weekType: "D" }]).kg, 22);
  // Logs from the old app have no hitTarget.
  const old = [{ exercise: "db-row", date: "2026-12-01T10:00:00Z", setDetails: setsOf(3, 12, 20) }];
  assert.equal(doubleProgression(part, ex, old).kg, 22);
});

const LP = { lp: { stages: [{ sets: 3, reps: 6 }, { sets: 3, reps: 5 }], startRir: 3, increment: { squat: [5, 2.5] }, resetFactor: 0.9 } };
const squat = (kg, date, o = {}) => ({ exercise: "back-squat", role: "heavy", date: `${date}T10:00:00Z`, planDate: date, weekType: "W",
  programKey: "strength", setDetails: setsOf(3, 6, kg), ...o });

test("the beginner cue measures the change from the last working session", () => {
  const next = G.nextLoad("back-squat", [squat(60, "2026-12-01"), squat(45, "2026-12-08", { weekType: "X" })], { block: LP, lift: "squat", role: "heavy" });
  assert.equal(next.weight, 65);
  assert.equal(next.delta, 5, "from the 60 kg session, not the light week's 45 kg");
});

test("a log from another program sets the starting weight and is never a miss", () => {
  // 3 x 5 done as asked on another program: scored against 3 x 6 it read as two misses.
  const five = (kg, date) => squat(kg, date, { programKey: "intro", reps: 5, hitTarget: true, setDetails: setsOf(3, 5, kg) });
  const ctx = { ex: LIB.byId["back-squat"], logs: [five(57.5, "2026-12-01"), five(60, "2026-12-03")], exerciseId: "back-squat", programKey: "strength" };
  const r = linearProgression({ lift: "squat", role: "heavy" }, LP, ctx);
  assert.equal(r.outcome, "start");
  assert.equal(r.lpStage, 1);
  assert.ok(r.kg >= 55 && r.kg <= 60, `3 x 6 from 60 kg x 5: ${r.kg}`);
  // Its own logs carry on from there.
  const own = linearProgression({ lift: "squat", role: "heavy" }, LP, { ...ctx, logs: [...ctx.logs, squat(r.kg, "2026-12-07")] });
  assert.equal(own.outcome, "up");
  assert.equal(own.kg, r.kg + 5);
});

test("a lighter bar the person has used is the floor, not 20 kg", () => {
  const press = { lp: { stages: [{ sets: 3, reps: 5 }], startRir: 3, increment: { ohp: [2.5, 1.25] }, resetFactor: 0.9 } };
  const log = (kg, date) => ({ exercise: "strict-press", role: "heavy", date: `${date}T10:00:00Z`, planDate: date, weekType: "W", programKey: "strength", setDetails: setsOf(3, 5, kg) });
  const next = (logs) => linearProgression({ lift: "ohp", role: "heavy" }, press, { ex: LIB.byId["strict-press"], logs, exerciseId: "strict-press", programKey: "strength" }).kg;
  assert.equal(next([log(15, "2026-12-01")]), 17.5, "15 kg bar + 2.5");
  assert.equal(next([]), null);
});

const switchFrom = (equipment, weekdays, to = "powerlifting") => {
  const settings = { ...G.defaultProgramSettings("strength", "beginner", {}), daysPerWeek: weekdays.length, preferredWeekdays: weekdays };
  const profile = { ...G.defaultProfile(), equipment, activeProgram: "strength", programs: { strength: settings } };
  return ensureProgram({ profile, programStates: { strength: G.newProgramState("strength", { now: NOW }) } }, to, { now: NOW });
};

test("a new program only plans what the person's gym has", () => {
  const equipment = ["dumbbell", "bench", "kettlebell", "band"];
  const r = switchFrom(equipment, [0, 2, 4]);
  const st = r.programStates.powerlifting, profile = { ...r.profile, activeProgram: "powerlifting" };
  assert.ok(st.swaps.length > 0);
  assert.ok(st.swaps.every((s) => s.origin === "gym"));
  const eq = G.expandEquipment(equipment);
  // Whatever is left has no possible replacement in the library.
  for (const x of equipmentSwaps(st, profile, eq)) assert.equal(x.to, null, x.from);
});

test("a new program keeps the training days", () => {
  assert.deepEqual(switchFrom(null, [1, 3, 5]).profile.programs.powerlifting.preferredWeekdays, [1, 3, 5]);
  // Fewer days than the program can use: the nearest count, on as many of the same days as it can.
  const hyrox = switchFrom(null, [1, 3], "hyrox").profile.programs.hyrox;
  assert.equal(hyrox.daysPerWeek, G.defaultData().programs.hyrox.tiers.beginner.days.min);
  assert.ok(hyrox.preferredWeekdays.includes(1) && hyrox.preferredWeekdays.includes(3), String(hyrox.preferredWeekdays));
  assert.equal(G.defaultLayout("hyrox", "beginner", hyrox.daysPerWeek, hyrox.preferredWeekdays).blocked.length, 0);
  // No days to keep: the program's own.
  const s = G.defaultProgramSettings("strength", "beginner", {});
  assert.deepEqual(carryDays("strength", s, {}), s);
});

test("gym swaps go when the gear is back; the person's own swaps stay", () => {
  const r = switchFrom(["dumbbell", "bench"], [0, 2, 4]);
  const profile = { ...r.profile, activeProgram: "powerlifting" };
  const mine = { id: "u1", scope: "program", key: "ex:made-up", exercise: "db-row", origin: "user", at: NOW.toISOString() };
  const st = { ...r.programStates.powerlifting, swaps: [...r.programStates.powerlifting.swaps, mine] };
  const full = syncGymSwaps(st, { ...profile, equipment: null }, { at: NOW.toISOString() });
  assert.deepEqual(full.state.swaps, [mine]);
  assert.equal(full.removed.length, r.programStates.powerlifting.swaps.length);
  assert.equal(full.added.length, 0);
  // Nothing to change: the same state object.
  assert.equal(syncGymSwaps(full.state, { ...profile, equipment: null }, { at: NOW.toISOString() }).state, full.state);
});

test("plannedExercises covers every week and rotation of the plan", () => {
  for (const key of ["strength", "powerlifting", "hybrid", "crossfit", "hyrox"]) {
    const s = G.defaultProgramSettings(key, "intermediate", {});
    const ids = new Set(plannedExercises(key, s).map((x) => x.exercise));
    const profile = { ...G.defaultProfile(), activeProgram: key, programs: { [key]: s } };
    const state = G.newProgramState(key, { now: NOW });
    for (let i = 0; i < 7 * s.blockWeeks; i++)
      for (const x of G.sessionsForDate(state, profile, null, [], G.addDays("2026-12-28", i)).sessions)
        for (const p of x.parts) if ((p.kind === "lift" || p.kind === "accessory") && p.exercise) assert.ok(ids.has(p.exercise), `${key}: ${p.exercise}`);
  }
});

test("a beginner's assumed run goal is slow, and says it's assumed", () => {
  const b = assumedRunGoal(10000, "beginner"), i = assumedRunGoal(10000, "intermediate");
  assert.equal(b.assumed, true);
  assert.equal(i.timeSec, 2700);
  assert.ok(b.timeSec > i.timeSec + 900);
  const p = G.paces(b, null, {});
  assert.ok(!p.rejected && p.text.E, "paces work from it");
});
