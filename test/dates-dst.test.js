// Week arithmetic across daylight-saving changes, in a zone that has them.
// TZ is set before any module that touches dates is imported.
process.env.TZ = "America/New_York";

import test from "node:test";
import assert from "node:assert/strict";

const { weekBoundary, isThisTrainingWeek } = await import("../js/engine/dates.js");
const G = await import("../js/gen/index.js");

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

test("engine week ids step one week at a time across both changes", () => {
  assert.equal(G.weekIdAt(new Date(2026, 2, 8, 22)), "2026-03-02");
  assert.equal(G.weekIdAt(new Date(2026, 2, 8, 23, 30)), "2026-03-09");
  assert.equal(G.weekIdAt(new Date(2026, 10, 1, 22)), "2026-10-26");
  assert.equal(G.weekIdAt(new Date(2026, 10, 1, 23, 30)), "2026-11-02");
  assert.equal(G.addDays("2026-03-02", 7), "2026-03-09");
  assert.equal(G.addDays("2026-10-26", 7), "2026-11-02");
});

test("a test logged the week of fall-back restarts the block the next week", () => {
  const settings = { ...G.defaultProgramSettings("powerlifting", "intermediate"), blockWeeks: 6 };
  const state = G.newProgramState("powerlifting", { now: new Date(2026, 8, 30, 12) });   // week of Sep 28
  const before = G.positionAt(state, [], "2026-11-04", { settings });
  assert.equal(before.weekIndex, 5);
  assert.equal(before.weekType, "X");
  const logs = [{ id: "t", type: "strength", date: new Date(2026, 10, 4, 18).toISOString(), isTest: true,
    programKey: "powerlifting", slot: "bench", lift: "bench", exercise: "bench-press", sets: [{ weight: 100, reps: 1 }] }];
  const after = G.positionAt(state, logs, "2026-11-11", { settings });
  assert.equal(after.weekIndex, 0, "week 1 after the test");
  assert.equal(after.startWeekId, "2026-11-09");
  assert.equal(G.positionAt(state, logs, new Date(2026, 10, 8, 22), { settings }).weekIndex, 5, "Sunday 22:00 is still the test week");
  assert.equal(G.positionAt(state, logs, new Date(2026, 10, 8, 23, 30), { settings }).weekIndex, 0, "23:30 is week 1");
});
