// Week arithmetic across daylight-saving changes, in a zone that has them.
// TZ is set before any module that touches dates is imported.
process.env.TZ = "America/New_York";

import test from "node:test";
import assert from "node:assert/strict";

const { weekBoundary, weekAnchor, addWeeks, weeksBetween, isThisTrainingWeek } = await import("../js/engine/dates.js");
const { cyclePosition, seedProgramSlots, realignSlotsAfterTests, projectedTestWeek } = await import("../js/engine/cycle.js");
const { PROGRAMS } = await import("../js/engine/data.js");

test("the zone really has DST here", () => {
  assert.equal(new Date(2026, 0, 15).getTimezoneOffset(), 300);
  assert.equal(new Date(2026, 6, 15).getTimezoneOffset(), 240);
});

test("boundary on the spring-forward Sunday (Mar 8 2026)", () => {
  assert.equal(weekBoundary(new Date(2026, 2, 8, 12)).getTime(), new Date(2026, 2, 1, 23).getTime());
  assert.equal(weekBoundary(new Date(2026, 2, 8, 23, 30)).getTime(), new Date(2026, 2, 8, 23).getTime());
  assert.equal(weekBoundary(new Date(2026, 2, 9, 8)).getTime(), new Date(2026, 2, 8, 23).getTime());
  assert.equal(isThisTrainingWeek(new Date(2026, 2, 8, 10).toISOString(), new Date(2026, 2, 8, 22)), true);
});

test("boundary on the fall-back Sunday (Nov 1 2026)", () => {
  assert.equal(weekBoundary(new Date(2026, 10, 1, 12)).getTime(), new Date(2026, 9, 25, 23).getTime());
  assert.equal(weekBoundary(new Date(2026, 10, 1, 23, 30)).getTime(), new Date(2026, 10, 1, 23).getTime());
  assert.equal(weekBoundary(new Date(2026, 10, 2, 8)).getTime(), new Date(2026, 10, 1, 23).getTime());
});

test("adding weeks across DST keeps Sunday 00:00", () => {
  const a = addWeeks(new Date(2026, 2, 15), -1);                  // back across spring-forward
  assert.equal(a.getDay(), 0); assert.equal(a.getHours(), 0); assert.equal(a.getDate(), 8);
  const b = addWeeks(new Date(2026, 10, 1), 1);                   // forward across fall-back
  assert.equal(b.getDay(), 0); assert.equal(b.getHours(), 0); assert.equal(b.getDate(), 8);
  assert.equal(weeksBetween(new Date(2026, 1, 22), new Date(2026, 2, 15)), 3);
  assert.equal(weeksBetween(new Date(2026, 9, 25), new Date(2026, 10, 8)), 2);
});

test("seeding after spring-forward staggers lifts one week apart", () => {
  const now = new Date(2026, 2, 18, 12);                           // Wednesday after the change
  const prog = PROGRAMS.crossfit;
  const s = seedProgramSlots({}, "crossfit", 6, now).slotState.crossfit;
  const weeks = ["frontSquat", "bench", "hipThrust", "ohp", "deadlift"].map(k => cyclePosition(prog, k, s, 6, now).weekInBlock);
  assert.deepEqual(weeks, [1, 2, 3, 4, 5]);
  Object.values(s).forEach(st => { const d = new Date(st.startDate); assert.equal(d.getDay(), 0); assert.equal(d.getHours(), 0); });
  assert.equal(new Date(projectedTestWeek(s.bench.startDate, 6)).getDay(), 0);
});

test("a test logged the week of fall-back restarts the next week", () => {
  const prog = PROGRAMS.powerlifting;
  const slots = { powerlifting: { __cycle: { startDate: new Date(2026, 8, 27).toISOString(), lastTestLogId: null } } };
  assert.equal(cyclePosition(prog, null, slots.powerlifting, 6, new Date(2026, 10, 4)).weekInBlock, 6);
  const logs = [{ id: "t", date: new Date(2026, 10, 4, 18).toISOString(), isTest: true, programKey: "powerlifting", slot: "bench" }];
  const r = realignSlotsAfterTests(slots, logs, prog, 6).slotState.powerlifting.__cycle;
  assert.equal(r.testedWeek, new Date(2026, 10, 1).toISOString());
  assert.equal(r.startDate, new Date(2026, 10, 8).toISOString());
  assert.equal(cyclePosition(prog, null, { __cycle: r }, 6, new Date(2026, 10, 11)).weekInBlock, 1);
  assert.equal(cyclePosition(prog, null, { __cycle: r }, 6, new Date(2026, 10, 8, 22)).justTested, true, "Sunday 22:00 is still the test week");
  assert.equal(weekAnchor(new Date(2026, 10, 8, 23, 30)).getTime(), new Date(2026, 10, 8).getTime());
});
