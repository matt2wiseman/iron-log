// Weighted calisthenics maxes (engine.md §d.6, §i row 10): the old weighted
// pull-up max migrates as added kg and becomes system mass (bodyweight +
// added) once a bodyweight is known. Logs record the added kg.
process.env.TZ = "Europe/London";

import test from "node:test";
import assert from "node:assert/strict";

const G = await import("../../js/gen/index.js");

const seed = { type: "tmSet", at: "2026-11-01T10:00:00.000Z", exercise: "weighted-pull-up", kg: 30, source: "migration", basis: "addedKg" };
const ctxFor = G.tmCtxFor(G.defaultData().programs.hybrid);

test("an added-kg max stays in added kg, flagged, until bodyweight is known", () => {
  const tms = G.trainingMaxes({ events: [seed] }, [], "2026-12-03", { ctxFor });
  assert.equal(tms["weighted-pull-up"].kg, 30);
  assert.equal(tms["weighted-pull-up"].basis, "addedKg");
  assert.equal(tms["weighted-pull-up"].needsBodyweight, true);
});

test("with a bodyweight the added-kg max becomes bodyweight + added", () => {
  const tms = G.trainingMaxes({ events: [seed] }, [], "2026-12-03", { ctxFor, bodyweightKg: 80 });
  const m = tms["weighted-pull-up"];
  assert.equal(m.kg, 110);
  assert.equal(m.basis, "systemKg");
  assert.equal(m.addedKg, 30);
  assert.equal(m.bodyweightKg, 80);
  assert.equal(m.needsBodyweight, undefined);
});

test("a weighted pull-up test logged in added kg sets a system-mass max", () => {
  const log = { id: "t1", date: "2026-11-20T10:00:00.000Z", exercise: "weighted-pull-up", isTest: true, role: "test", setDetails: [{ reps: 1, weight: 35, rir: 0 }] };
  const withBw = G.trainingMaxes({ events: [seed] }, [log], "2026-12-03", { ctxFor, bodyweightKg: 80 });
  assert.equal(withBw["weighted-pull-up"].kg, 115);
  assert.equal(withBw["weighted-pull-up"].addedKg, 35);
  const without = G.trainingMaxes({ events: [seed] }, [log], "2026-12-03", { ctxFor });
  assert.equal(without["weighted-pull-up"].kg, 35);
});

test("other exercises are not touched by bodyweight", () => {
  const ev = { type: "tmSet", at: "2026-11-01T10:00:00.000Z", exercise: "back-squat", kg: 140, source: "user" };
  const tms = G.trainingMaxes({ events: [ev] }, [], "2026-12-03", { bodyweightKg: 80 });
  assert.equal(tms["back-squat"].kg, 140);
  assert.equal(tms["back-squat"].basis, undefined);
});

// The migrated hybrid plan has the weighted pull-up as its vertical pull.
function hybridPlan(bodyweightKg){
  const now = new Date("2026-12-03T10:00:00.000Z");
  const settings = G.defaultProgramSettings("hybrid", "intermediate");
  const profile = { ...G.defaultProfile(), bodyweightKg, activeProgram: "hybrid", programs: { hybrid: settings } };
  const state = G.newProgramState("hybrid", { now: new Date("2026-11-02T10:00:00.000Z") });
  state.events.push(seed);
  for (let i = 0; i < 7; i++){
    const day = G.sessionsForDate(state, profile, null, [], G.addDays("2026-11-30", i));
    for (const x of day.sessions) for (const p of x.parts) if (p.exercise === "weighted-pull-up" && !p.isTest) return p.prescription;
  }
  void now;
  return null;
}

test("Today prescribes added kg from bodyweight + added once bodyweight is set", () => {
  const none = hybridPlan(null);
  assert.ok(none, "the hybrid week has a weighted pull-up");
  assert.equal(none.loadMode, "addedLoad");
  assert.equal(none.kg, null);
  const rx = hybridPlan(80);
  assert.ok(rx.kg > 0, `expected added kg, got ${rx.kg} (${rx.text})`);
  assert.ok(rx.kg < 30, "a working set is lighter than the 30 kg added max");
  assert.match(rx.text, /@ \+\d/);
});
