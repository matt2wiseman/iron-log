// "Copy workout" / "Copy plan" text: header, day notes first, logged or
// planned lines, journal notes last.
import test from "node:test";
import assert from "node:assert/strict";
import { planLine, planPrescription, buildDayCopyText, dayHasLogged } from "../js/engine/copytext.js";
import { runPaces } from "../js/engine/paces.js";

const now = new Date(2026, 11, 2, 12);            // Wednesday
const at = h => new Date(2026, 11, 2, h).toISOString();
const lastWeek = new Date(2026, 10, 25, 9).toISOString();

const squat = { type: "strength", name: "Back Squat", lift: "squat", sets: 3, reps: 5, pct: 0.7, kg: 70 };
const rdl = { type: "accessory", name: "Romanian Deadlift", sets: 2, reps: 8, kg: 80 };
const carry = { type: "accessory", name: "Suitcase Carry", sets: 3, reps: 30, repUnit: "m", perSide: true };
const run = { type: "run", name: "Interval Run", prescription: "10 min easy, then 5 x 800m @ {I} with 2 min easy jog" };

test("planned lines: strength, accessory, run, skill, conditioning and tests", () => {
  assert.equal(planLine(squat), "Back Squat - 3 x 5 @ 70kg (planned)");
  assert.equal(planLine({ ...squat, kg: 0 }), "Back Squat - 3 x 5 @ 70% (planned)", "no max yet: show the percentage");
  assert.equal(planLine({ ...squat, kg: 72.53 }), "Back Squat - 3 x 5 @ 72.5kg (planned)");
  assert.equal(planLine(rdl), "Romanian Deadlift - 2 x 8 @ 80kg (planned)");
  assert.equal(planLine(carry), "Suitcase Carry - 3 x 30m each side (planned)");
  assert.equal(planLine({ type: "accessory", name: "Side Plank", sets: 3, reps: 30, repUnit: "s" }), "Side Plank - 3 x 30 sec (planned)");
  assert.equal(planLine(run, runPaces(2700, 2700)), "Interval Run - 10 min easy, then 5 x 800m @ 4:20/km with 2 min easy jog (planned)");
  assert.equal(planLine(run, null), "Interval Run - 10 min easy, then 5 x 800m @ hard (3-5k race effort) with 2 min easy jog (planned)");
  assert.equal(planLine({ type: "run", isTest: true, name: "Long Run", prescription: "10km all-out" }), "10k Time Trial - 10km all-out (planned)");
  assert.equal(planLine({ type: "skill", name: "Handstand", prescription: "5 x 20s holds" }), "Handstand - 5 x 20s holds (planned)");
  assert.equal(planLine({ type: "conditioning", name: "Barbell Complex", detail: "6-8 rounds", cap: "Log rounds" }), "Barbell Complex - 6-8 rounds. Log rounds (planned)");
  assert.equal(planPrescription({ ...squat, isTest: true, kg: 142.5 }), "1RM test - aim for 142.5kg");
  assert.equal(planPrescription({ ...squat, isTest: true, testType: "repMax", testReps: 5, kg: 0 }), "5RM test");
  assert.equal(planPrescription({ ...squat, loadMode: "progression", kg: 10 }), "3 x 5 @ +10kg");
  assert.equal(planPrescription({ ...squat, loadMode: "progression", isTest: true, kg: null }), "Max added weight for 1 rep");
  assert.equal(planLine({ type: "strength", sets: 3, reps: 5 }), "Untitled - 3 x 5 (planned)", "never prints undefined");
});

test("Copy plan: header, notes first, every planned exercise, journal last", () => {
  const journal = [{ id: "j", date: at(8), day: "Wednesday", text: "Knee fine." }];
  const text = buildDayCopyText("Wednesday", [], journal, null, {
    now, plan: [squat, rdl], title: "Lower B", context: "Hybrid Athlete - Week 4 of 6",
    notes: "5 min easy bike\n90/90 hip switches 2 x 8\n", notesHeader: "Warm-up & rehab:",
  });
  assert.equal(text, [
    "Wednesday Workout - Lower B",
    "Hybrid Athlete - Week 4 of 6",
    "",
    "Warm-up & rehab:",
    "5 min easy bike",
    "90/90 hip switches 2 x 8",
    "",
    "Back Squat - 3 x 5 @ 70kg (planned)",
    "Romanian Deadlift - 2 x 8 @ 80kg (planned)",
    "",
    "Notes:",
    "Knee fine.",
  ].join("\n"));
});

test("Copy workout: only what's logged, notes still first, unlogged plan left out", () => {
  const logs = [
    { id: "a", date: at(9), day: "Wednesday", type: "strength", exerciseName: "Back Squat", setDetails: [{ reps: 5, weight: 70 }, { reps: 5, weight: 70 }] },
    { id: "b", date: lastWeek, day: "Wednesday", type: "strength", exerciseName: "Old Squat", setDetails: [{ reps: 5, weight: 60 }] },
    { id: "c", date: at(9), day: "Tuesday", type: "strength", exerciseName: "Bench", setDetails: [{ reps: 5, weight: 60 }] },
  ];
  const text = buildDayCopyText("Wednesday", logs, [], null, { now, plan: [squat, rdl], title: "Lower B", notes: "Bike 5 min" });
  assert.equal(text, "Wednesday Workout - Lower B\n\nWarm-up & rehab:\nBike 5 min\n\nBack Squat - 2 x 5 @ 70kg");
  assert.ok(!/planned|Romanian/.test(text));
});

test("Copy plan on a rest day is never empty, and notes alone are enough", () => {
  assert.equal(buildDayCopyText("Sunday", [], [], null, { now, plan: [], title: "Rest", emptyText: "Rest day. Recover, eat, sleep." }),
    "Sunday Workout - Rest\n\nRest day. Recover, eat, sleep.");
  assert.equal(buildDayCopyText("Sunday", [], [], null, { now, plan: [], notes: "Foam roll", notesHeader: "Warm-up & rehab:" }),
    "Sunday Workout\n\nWarm-up & rehab:\nFoam roll");
  assert.equal(buildDayCopyText("Sunday", [], [], null, { now, plan: [], notes: "   " }), "Sunday Workout", "blank notes add nothing");
  assert.equal(buildDayCopyText("Sunday", [], [], null, { now }), null, "without a plan it still returns null when nothing is logged");
});

test("a WOD with a result counts as logged; a pasted one without is part of the plan", () => {
  const wod = { title: "Fran", format: "For Time", movements: [{ scheme: "21-15-9", name: "Thrusters", load: "42.5" }], result: "" };
  assert.equal(dayHasLogged("Wednesday", [], wod, now), false);
  assert.equal(buildDayCopyText("Wednesday", [], [], wod, { now, plan: [squat] }),
    "Wednesday Workout\n\nBack Squat - 3 x 5 @ 70kg (planned)\nFran (For Time)\n  21-15-9 Thrusters @ 42.5kg");
  const done = { ...wod, result: "5:12" };
  assert.equal(dayHasLogged("Wednesday", [], done, now), true);
  assert.equal(buildDayCopyText("Wednesday", [], [], done, { now, plan: [squat] }),
    "Wednesday Workout\n\nFran (For Time)\n  21-15-9 Thrusters @ 42.5kg\n  Result: 5:12");
  assert.equal(dayHasLogged("Wednesday", [{ id: "x", date: lastWeek, day: "Wednesday", type: "skill" }], null, now), false, "last week doesn't count");
});

test("ASCII option also cleans the day notes", () => {
  const text = buildDayCopyText("Monday", [], [], null, { now, plan: [], notes: "90/90 hips 2 × 8 – easy", ascii: true });
  assert.equal(text, "Monday Workout\n\nWarm-up & rehab:\n90/90 hips 2  8 - easy");
});
