// "Copy workout" / "Copy plan" text. Copy plan is the engine's planText for
// the day plus the pasted WOD and journal notes; Copy workout is what's
// logged, matched to the day by its plan date (old logs: weekday + week).
process.env.TZ = "Europe/London";

import test from "node:test";
import assert from "node:assert/strict";
import { buildDayCopyText, dayHasLogged, dayLogsThisWeek } from "../js/engine/copytext.js";

const S = await import("../js/store.js");
const G = await import("../js/gen/index.js");
const { NOW, oldData } = await import("./fixtures/old-data.js");

const now = new Date(2026, 11, 2, 12);            // Wednesday
const at = h => new Date(2026, 11, 2, h).toISOString();
const lastWeek = new Date(2026, 10, 25, 9).toISOString();
const PLAN = "Wednesday Workout - Lower B\nHybrid Athlete - Week 4 of 6\n\nBack Squat - 3 x 5 @ 70kg (planned)";

test("Copy plan: the engine's plan text, then journal notes", () => {
  const journal = [{ id: "j", date: at(8), day: "Wednesday", text: "Knee fine." }];
  const text = buildDayCopyText("Wednesday", [], journal, null, { now, plan: PLAN, date: "2026-12-02" });
  assert.equal(text, `${PLAN}\n\nNotes:\nKnee fine.`);
});

test("Copy plan from the engine for the upgraded data: header, week, planned lines, no undefined", () => {
  const data = S.upgradeV1(oldData(), { now: new Date(NOW) }).data;
  const key = data.profile.activeProgram;
  const profile = { ...data.profile, runGoal: data.profile.runGoal || { distanceM: 10000, timeSec: 2700 } };
  for(let i = 0; i < 7; i++){
    const date = G.addDays("2026-11-30", i);
    const plan = G.planText(data.programStates[key], profile, null, data.logs, date, { dayNotes: data.dayNotes });
    const text = buildDayCopyText("x", [], [], null, { now: new Date(NOW), plan, date });
    assert.match(text, /^\w+day Workout/);
    assert.match(text, /Week \d+ of 6/);
    assert.ok(!/undefined|NaN|null/.test(text), text);
  }
});

test("Copy workout: only what's logged for that date, unlogged plan left out", () => {
  const logs = [
    { id: "a", date: at(9), day: "Wednesday", planDate: "2026-12-02", type: "strength", exerciseName: "Back Squat", setDetails: [{ reps: 5, weight: 70 }, { reps: 5, weight: 70 }] },
    { id: "b", date: lastWeek, day: "Wednesday", planDate: "2026-11-25", type: "strength", exerciseName: "Old Squat", setDetails: [{ reps: 5, weight: 60 }] },
    { id: "c", date: at(9), day: "Tuesday", planDate: "2026-12-01", type: "strength", exerciseName: "Bench", setDetails: [{ reps: 5, weight: 60 }] },
  ];
  const text = buildDayCopyText("Wednesday", logs, [], null, { now, plan: PLAN, date: "2026-12-02", title: "Lower B", notes: "Bike 5 min" });
  assert.equal(text, "Wednesday Workout - Lower B\n\nWarm-up & rehab:\nBike 5 min\n\nBack Squat - 2 x 5 @ 70kg");
  assert.ok(!/planned/.test(text));
});

test("a missed Tuesday done on Thursday stays Tuesday's; old logs match by weekday", () => {
  const thu = new Date(2026, 11, 3, 18).toISOString();
  const logs = [
    { id: "t", date: thu, day: "Tuesday", planDate: "2026-12-01", type: "skill", exerciseName: "Handstand", result: "5 x 20s" },
    { id: "o", date: at(9), day: "Wednesday", type: "skill", exerciseName: "Old log", result: "done" },
  ];
  assert.deepEqual(dayLogsThisWeek("Tuesday", logs, now, "2026-12-01").map(l => l.id), ["t"]);
  assert.deepEqual(dayLogsThisWeek("Thursday", logs, now, "2026-12-03").map(l => l.id), []);
  assert.deepEqual(dayLogsThisWeek("Wednesday", logs, now, "2026-12-02").map(l => l.id), ["o"], "no planDate: weekday this week");
  assert.equal(dayHasLogged("Tuesday", logs, null, now, "2026-12-01"), true);
});

test("without a plan it returns null when nothing is logged", () => {
  assert.equal(buildDayCopyText("Sunday", [], [], null, { now }), null);
});

test("a WOD with a result counts as logged; a pasted one without is part of the plan", () => {
  const wod = { title: "Fran", format: "For Time", movements: [{ scheme: "21-15-9", name: "Thrusters", load: "42.5" }], result: "" };
  assert.equal(dayHasLogged("Wednesday", [], wod, now), false);
  assert.equal(buildDayCopyText("Wednesday", [], [], wod, { now, plan: PLAN }),
    `${PLAN}\n\nFran (For Time)\n  21-15-9 Thrusters @ 42.5kg`);
  const done = { ...wod, result: "5:12" };
  assert.equal(dayHasLogged("Wednesday", [], done, now), true);
  assert.equal(buildDayCopyText("Wednesday", [], [], done, { now, plan: PLAN }),
    "Wednesday Workout\n\nFran (For Time)\n  21-15-9 Thrusters @ 42.5kg\n  Result: 5:12");
  assert.equal(dayHasLogged("Wednesday", [{ id: "x", date: lastWeek, day: "Wednesday", type: "skill" }], null, now), false, "last week doesn't count");
});

test("ASCII option also cleans the day notes", () => {
  const logs = [{ id: "a", date: at(9), day: "Monday", type: "skill", exerciseName: "Handstand", result: "ok" }];
  const text = buildDayCopyText("Monday", logs, [], null, { now: new Date(2026, 11, 7, 12), notes: "90/90 hips 2 × 8 – easy", ascii: true });
  assert.equal(text, null, "last week's Monday log isn't this week's");
  const t2 = buildDayCopyText("Wednesday", logs.map(l => ({ ...l, day: "Wednesday" })), [], null, { now, notes: "90/90 hips 2 × 8 – easy", ascii: true });
  assert.equal(t2, "Wednesday Workout\n\nWarm-up & rehab:\n90/90 hips 2  8 - easy\n\nHandstand - ok");
});
