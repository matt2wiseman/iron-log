// A test postponed on Today moves to "Still to do this week" (ux §4.4).
process.env.TZ = "Europe/London";

import test from "node:test";
import assert from "node:assert/strict";

const G = await import("../../js/gen/index.js");
const LB = await import("../../js/engine/logbook.js");

const at = "2026-11-30T09:00:00.000Z";
const tmSet = (exercise, kg) => ({ type: "tmSet", at, exercise, kg, source: "user" });
const PL = { tier: "intermediate", blockWeeks: 6, daysPerWeek: 4, preferredWeekdays: [0, 1, 3, 4], templateSet: "standard", loadSet: "men" };
const profile = { ...G.defaultProfile(), bodyweightKg: 85, sex: "male", activeProgram: "powerlifting", programs: { powerlifting: PL } };
const state = (swaps = []) => ({ program: "powerlifting", events: [{ type: "start", at, weekId: "2026-11-30" }, tmSet("back-squat", 140), tmSet("bench-press", 100), tmSet("deadlift", 180), tmSet("strict-press", 60)], swaps, layoutOverrides: {} });

const MON = "2027-01-04";   // week 6: the test week
const testPart = (day) => day.sessions.flatMap((x) => x.parts.map((p) => ({ x, p }))).find(({ p }) => p.isTest);
const postpone = (date, key, sessionKey, extra = {}) => ({ id: `pp-${date}`, scope: "today", key, sessionKey, date, from: "back-squat", exercise: "back-squat", testMode: "postpone", origin: "user", at, ...extra });

test("a postponed test is still to do on the later days of that week", () => {
  const planned = testPart(G.sessionsForDate(state(), profile, null, [], MON));
  assert.ok(planned, "Monday has a test");
  const { x, p } = planned;
  const st = state([postpone(MON, p.lift, x.sessionKey)]);
  // Monday: normal training, not a test, and nothing still to do yet.
  const mon = G.sessionsForDate(st, profile, null, [], MON).sessions.flatMap((s) => s.parts).find((q) => q.partId === p.partId);
  assert.equal(mon.isTest, false);
  assert.equal(mon.postponed, true);
  assert.deepEqual(G.stillToDo(st, profile, null, [], MON), []);
  // Tuesday to Sunday: the original test, as planned on Monday.
  for (let i = 1; i < 7; i++) {
    const list = G.stillToDo(st, profile, null, [], G.addDays(MON, i));
    assert.equal(list.length, 1, `day ${i}`);
    assert.equal(list[0].fromDate, MON);
    assert.equal(list[0].part.slotId, p.slotId);
    assert.equal(list[0].part.exercise, p.exercise);
    assert.equal(list[0].part.isTest, true);
    assert.deepEqual(list[0].part.prescription, p.prescription);
  }
  // Next week: gone.
  assert.deepEqual(G.stillToDo(st, profile, null, [], G.addDays(MON, 7)), []);
});

test("the still-to-do test tests the original, not the swap done in its place", () => {
  const { x, p } = testPart(G.sessionsForDate(state(), profile, null, [], MON));
  const sub = { id: "sub1", scope: "today", key: p.lift, sessionKey: x.sessionKey, date: MON, from: p.exercise, exercise: "safety-bar-squat", origin: "user", at };
  const st = state([sub, postpone(MON, p.lift, x.sessionKey)]);
  const mon = G.sessionsForDate(st, profile, null, [], MON).sessions.flatMap((s) => s.parts).find((q) => q.partId === p.partId);
  assert.equal(mon.exercise, "safety-bar-squat");
  assert.equal(mon.isTest, false);
  const [todo] = G.stillToDo(st, profile, null, [], G.addDays(MON, 2));
  assert.equal(todo.part.exercise, p.exercise);
  assert.equal(todo.part.swapped, undefined);
});

test("logging it from Still to do is a normal test log, and it then drops off other days", () => {
  const { x, p } = testPart(G.sessionsForDate(state(), profile, null, [], MON));
  const st = state([postpone(MON, p.lift, x.sessionKey)]);
  const WED = G.addDays(MON, 2);
  const [todo] = G.stillToDo(st, profile, null, [], WED);
  const day = { date: WED, weekId: MON, program: "powerlifting", blockId: null, weekType: "X" };
  const card = LB.cardFor(day, { sessionKey: todo.sessionKey }, todo.part);
  const patch = LB.logSets({ logs: [], journal: [] }, card, [{ reps: 1, weight: 135 }], { now: new Date(`${WED}T18:00:00Z`), day: "Wednesday", date: WED });
  const log = patch.logs[0];
  assert.equal(log.isTest, true);
  assert.equal(log.lift, p.lift);
  assert.equal(log.exerciseId, p.slotId);
  assert.equal(log.planDate, WED);
  assert.equal(LB.logForCard(patch.logs, card), log, "the card shows as logged on the day it was logged");
  assert.equal(G.stillToDo(st, profile, null, patch.logs, WED).length, 1, "still listed (as logged) on that day");
  assert.deepEqual(G.stillToDo(st, profile, null, patch.logs, G.addDays(MON, 4)), [], "gone from later days");
  // Monday's postponed card is not matched by the test log.
  const monDay = G.sessionsForDate(st, profile, null, patch.logs, MON);
  const monPart = monDay.sessions.flatMap((s) => s.parts).find((q) => q.partId === p.partId);
  const monCard = LB.cardFor(monDay, monDay.sessions.find((s) => s.parts.includes(monPart)), monPart);
  assert.equal(LB.logForCard(patch.logs, monCard), null);
  // The test counts: next week starts a new block.
  assert.equal(G.positionAt(st, patch.logs, G.addDays(MON, 7), { settings: PL }).weekIndex, 0);
});
