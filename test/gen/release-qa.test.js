// Regression tests for bugs found in release QA (docs/qa/release-qa.md).
process.env.TZ = "Australia/Brisbane";

import test from "node:test";
import assert from "node:assert/strict";

const G = await import("../../js/gen/index.js");
const LB = await import("../../js/engine/logbook.js");
const D = G.defaultData();

const START = "2026-12-07"; // a Monday
function cfClass(tier, days, tms = { "back-squat": 70, "front-squat": 60, "strict-press": 35, deadlift: 90 }) {
  const program = "crossfitClass";
  const settings = G.defaultProgramSettings(program, tier, { sex: "female" });
  settings.daysPerWeek = days;
  const tpl = D.programs[program].templates[D.programs[program].tiers[tier].templates[days]];
  settings.preferredWeekdays = [...new Set(tpl.entries.map((e) => e.day))].sort((a, b) => a - b);
  const profile = { ...G.defaultProfile(), bodyweightKg: 62, sex: "female", activeProgram: program, programs: { [program]: settings } };
  const state = G.newProgramState(program, { now: `${START}T08:00:00.000Z`, tms });
  return { settings, profile, state };
}
const weekDays = (w) => Array.from({ length: 7 }, (_, d) => G.addDays(G.addWeeks(START, w), d));

test("CF Class 2 days: every lift on its own clock gets a check-in in its test week", () => {
  for (const tier of ["beginner", "intermediate"]) {
    const cfg = cfClass(tier, 2);
    const tested = new Set(), testWeeks = new Set();
    for (let w = 0; w < 10; w++) {
      const pos = G.positionAt(cfg.state, [], G.addWeeks(START, w), { settings: cfg.settings });
      for (const l of pos.testLifts || []) testWeeks.add(l);
      for (const d of weekDays(w)) for (const s of G.sessionsForDate(cfg.state, cfg.profile, null, [], d).sessions) for (const p of s.parts) if (p.isTest) tested.add(p.lift);
    }
    assert.ok(testWeeks.has("press") && testWeeks.has("oly1"), `${tier}: ${[...testWeeks]}`);
    for (const lift of testWeeks) assert.ok(tested.has(lift), `${tier}: ${lift} reaches its test week but no session holds its check-in`);
  }
});

test("CF Class beginner LP keeps climbing in weeks where another lift is testing", () => {
  const cfg = cfClass("beginner", 2);
  let logs = [];
  const squatKg = [];
  for (let w = 0; w < 6; w++) {
    for (const date of weekDays(w)) {
      const day = G.sessionsForDate(cfg.state, cfg.profile, null, logs, date);
      for (const s of day.sessions) for (const p of s.parts) {
        if (p.kind !== "lift" || p.isTest || p.prescription.kg == null) continue;
        const card = LB.cardFor(day, s, p);
        const reps = Array.isArray(card.reps) ? card.reps[0] : card.reps;
        const sets = Array.from({ length: card.sets || 3 }, () => ({ reps, weight: p.prescription.kg }));
        logs = LB.logSets({ logs, journal: [] }, card, sets, { now: new Date(`${date}T18:00:00+10:00`), day: G.weekdayOf(date), date }).logs;
        if (p.lift === "squat") squatKg.push(p.prescription.kg);
      }
    }
  }
  // Every session was logged as prescribed: the squat goes up every week,
  // including weeks where the hinge, press or Olympic slot is in its test week.
  for (let i = 1; i < squatKg.length; i++) assert.ok(squatKg[i] > squatKg[i - 1], `squat ${squatKg.join(" -> ")}`);
  assert.ok(logs.filter((l) => l.lift === "squat").every((l) => l.weekType === "W"), "squat logs carry the squat's own week type");
});

test("A beginner rep-max check-in is never lighter than the LP weight it follows", () => {
  const cfg = cfClass("beginner", 2);
  let logs = [];
  const seen = [];
  for (let w = 0; w < 10; w++) {
    for (const date of weekDays(w)) {
      const day = G.sessionsForDate(cfg.state, cfg.profile, null, logs, date);
      for (const s of day.sessions) for (const p of s.parts) {
        const rx = p.prescription;
        if (p.kind !== "lift" || p.lift !== "hinge" || rx.kg == null) continue;
        const card = LB.cardFor(day, s, p);
        if (p.isTest) {
          const lastLp = seen.filter((x) => !x.test).at(-1);
          if (lastLp) assert.ok(rx.kg > lastLp.kg, `check-in ${rx.text} after LP ${lastLp.kg} kg`);
          seen.push({ test: true, kg: rx.kg });
          logs = LB.logSets({ logs, journal: [] }, card, [{ reps: rx.reps, weight: rx.kg }], { now: new Date(`${date}T18:00:00+10:00`), date }).logs;
          continue;
        }
        seen.push({ kg: rx.kg });
        const reps = Array.isArray(card.reps) ? card.reps[0] : card.reps;
        logs = LB.logSets({ logs, journal: [] }, card, Array.from({ length: rx.sets }, () => ({ reps, weight: rx.kg })), { now: new Date(`${date}T18:00:00+10:00`), date }).logs;
      }
    }
  }
  assert.ok(seen.filter((x) => x.test).length >= 2, JSON.stringify(seen));
});

test("A planned lift with no max carries the estimate it is loaded from, for the Lifts tab", () => {
  const program = "hybrid", tier = "advanced";
  const settings = G.defaultProgramSettings(program, tier, { sex: "male" });
  settings.daysPerWeek = 7;
  settings.preferredWeekdays = [0, 1, 2, 3, 4, 5, 6];
  const profile = { ...G.defaultProfile(), bodyweightKg: 84, sex: "male", activeProgram: program, programs: { [program]: settings } };
  const state = G.newProgramState(program, { now: `${START}T08:00:00.000Z`, tms: { "front-squat": 115, "bench-press": 100, deadlift: 170 } });
  const parts = weekDays(0).flatMap((d) => G.sessionsForDate(state, profile, null, [], d).sessions.flatMap((s) => s.parts));
  const clean = parts.find((p) => p.exercise === "clean" && p.prescription.kg > 0);
  assert.ok(clean, "the clean is loaded");
  assert.equal(clean.prescription.estimateFrom, "front-squat");
  assert.ok(clean.prescription.estimateKg > 0);
  // A lift with its own max carries no estimate.
  assert.ok(parts.filter((p) => p.exercise === "front-squat").every((p) => p.prescription.estimateKg == null));
});
