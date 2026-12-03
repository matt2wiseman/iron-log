// A swapped card's log records the exercise actually done plus where it was
// swapped from (ux §4.7), so History shows "in place of" and Last time
// follows the substitute.
process.env.TZ = "Europe/London";

import test from "node:test";
import assert from "node:assert/strict";

const LB = await import("../../js/engine/logbook.js");

const card = { slotId: "powerlifting:lowerA:lift1", exercise: "front-squat", name: "Front Squat", kind: "lift", lift: "squat", sets: 3, reps: 5,
  planDate: "2026-12-02", weekId: "2026-11-30", programKey: "powerlifting", swapped: { from: "back-squat", swapId: "sw-1", scope: "program" } };
const ctx = { now: new Date(2026, 11, 2, 10), day: "Wednesday", date: "2026-12-02" };

test("a swapped card logs the substitute with swappedFrom and swapScope", () => {
  const p = LB.logSets({ logs: [], journal: [] }, card, [1, 2, 3].map(() => ({ reps: 5, weight: 80 })), ctx);
  const l = p.logs[0];
  assert.equal(l.exercise, "front-squat");
  assert.equal(l.swappedFrom, "back-squat");
  assert.equal(l.swapScope, "program");
  assert.equal(l.exerciseId, card.slotId, "the slot id stays the slot's");
});

test("an unswapped card logs no swap fields", () => {
  const p = LB.logSets({ logs: [], journal: [] }, { ...card, exercise: "back-squat", swapped: null }, [{ reps: 5, weight: 100 }], ctx);
  assert.equal(p.logs[0].swappedFrom, undefined);
  assert.equal(p.logs[0].swapScope, undefined);
});
