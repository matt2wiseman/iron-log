// Swaps in a test week (ux §4.4, engine.md §h.4): a today swap tests the
// substitute; "Postpone the test" (a today entry with testMode "postpone")
// makes that test part normal training for the day and changes no exercise.
process.env.TZ = "Europe/London";

import test from "node:test";
import assert from "node:assert/strict";

const G = await import("../../js/gen/index.js");

const at = "2026-11-30T09:00:00.000Z";
const tmSet = (exercise, kg) => ({ type: "tmSet", at, exercise, kg, source: "user" });
const PL = { tier: "intermediate", blockWeeks: 6, daysPerWeek: 4, preferredWeekdays: [0, 1, 3, 4], templateSet: "standard", loadSet: "men" };
const profile = { ...G.defaultProfile(), bodyweightKg: 85, sex: "male", activeProgram: "powerlifting", programs: { powerlifting: PL } };
const state = (swaps = []) => ({ program: "powerlifting", events: [{ type: "start", at, weekId: "2026-11-30" }, tmSet("back-squat", 140), tmSet("bench-press", 100), tmSet("deadlift", 180)], swaps, layoutOverrides: {} });

// The X week of the first block, and the day squat is tested on.
function squatTestDay(){
  for (let d = 0; d < 7; d++){
    const date = G.addDays("2027-01-04", d);
    const day = G.sessionsForDate(state(), profile, null, [], date);
    for (const x of day.sessions) for (const p of x.parts) if (p.isTest && p.lift === "squat") return { date, sessionKey: x.sessionKey, part: p };
  }
  return null;
}
const squatOn = (swaps, date) => G.sessionsForDate(state(swaps), profile, null, [], date).sessions.flatMap((x) => x.parts).find((p) => p.lift === "squat");

test("postpone: the squat test becomes normal training that day", () => {
  const t = squatTestDay();
  assert.ok(t, "the X week tests squat");
  const swaps = [{ id: "p1", scope: "today", key: "squat", sessionKey: t.sessionKey, date: t.date, exercise: "back-squat", origin: "user", at, testMode: "postpone" }];
  const p = squatOn(swaps, t.date);
  assert.equal(p.isTest, false);
  assert.equal(p.postponed, true);
  assert.equal(p.exercise, "back-squat");
  assert.equal(p.swapped, undefined, "a postpone is not an exercise swap");
  assert.ok(!p.slotId.endsWith(":test"));
});

test("postpone does not hide a program swap, and ends with the day", () => {
  const t = squatTestDay();
  const swaps = [
    { id: "s1", scope: "program", key: "squat", exercise: "front-squat", origin: "user", at },
    { id: "p1", scope: "today", key: "squat", sessionKey: t.sessionKey, date: t.date, exercise: "back-squat", origin: "user", at, testMode: "postpone" },
  ];
  const p = squatOn(swaps, t.date);
  assert.equal(p.exercise, "front-squat");
  assert.equal(p.swapped.from, "back-squat");
  assert.equal(p.isTest, false);
  const nextWeek = squatOn(swaps, G.addDays(t.date, 7));
  assert.equal(nextWeek.postponed, undefined);
});

test("a today swap on test day tests the substitute", () => {
  const t = squatTestDay();
  const swaps = [{ id: "s2", scope: "today", key: "squat", sessionKey: t.sessionKey, date: t.date, exercise: "front-squat", origin: "user", at }];
  const p = squatOn(swaps, t.date);
  assert.equal(p.exercise, "front-squat");
  assert.equal(p.isTest, true);
  assert.equal(p.swapped.scope, "today");
});

test("the plan text names what a swapped exercise replaces", () => {
  const swaps = [{ id: "s1", scope: "program", key: "squat", exercise: "front-squat", origin: "user", at }];
  const text = G.planText(state(swaps), profile, null, [], "2026-11-30");
  assert.match(text, /Front Squat \(for Back Squat\)/);
});
