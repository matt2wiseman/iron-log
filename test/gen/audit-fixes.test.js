// Regression tests for docs/qa/programming-audit.md: one test (or more) per
// finding, named by its id.
process.env.TZ = "Europe/London";

import test from "node:test";
import assert from "node:assert/strict";

const G = await import("../../js/gen/index.js");
const D = G.defaultData();

const START = "2027-01-04"; // a Monday
const AT = `${START}T08:00:00.000Z`;
const MALE_TMS = { "back-squat": 160, "bench-press": 115, deadlift: 200, "strict-press": 70 };

// Program state + profile for one program, as the audit harness built them.
function setup(program, tier, { days = null, L = null, tms = MALE_TMS, sex = "male", bw = 85, runGoal = null, hyrox = null } = {}) {
  const settings = G.defaultProgramSettings(program, tier, { sex });
  if (days) {
    settings.daysPerWeek = days;
    const tpl = D.programs[program].templates[D.programs[program].tiers[settings.tier].templates[days]];
    settings.preferredWeekdays = [...new Set(tpl.entries.map((e) => e.day))].sort((a, b) => a - b);
  }
  if (L) settings.blockWeeks = L;
  if (hyrox) settings.hyrox = { ...settings.hyrox, ...hyrox };
  const profile = { ...G.defaultProfile(), bodyweightKg: bw, sex, activeProgram: program, programs: { [program]: settings }, runGoal };
  const state = G.newProgramState(program, { now: AT, tms });
  return { settings, profile, state };
}
const daysOf = (weekIdx) => Array.from({ length: 7 }, (_, d) => G.addDays(G.addWeeks(START, weekIdx), d));
const partsOn = (cfg, logs, date) => G.sessionsForDate(cfg.state, cfg.profile, null, logs, date).sessions.flatMap((s) => s.parts.map((p) => ({ ...p, date })));
const weekParts = (cfg, logs, w) => daysOf(w).flatMap((d) => partsOn(cfg, logs, d));
// Log every lift part of a week exactly as prescribed.
function logWeek(cfg, logs, w, { program, fail = () => false } = {}) {
  for (const p of weekParts(cfg, logs, w)) {
    const rx = p.prescription;
    if (p.kind !== "lift" || p.isTest || rx.kg == null) continue;
    const reps = Array.isArray(rx.reps) ? rx.reps[0] : rx.reps;
    const sets = Array.from({ length: rx.sets }, (_, i) => ({ weight: rx.kg, reps: fail(p) && i === rx.sets - 1 ? reps - 2 : reps }));
    logs.push({ id: `l${logs.length}`, date: p.date, programKey: program, type: "strength", lift: p.lift, slot: p.lift, exercise: p.exercise, role: p.role, weekType: rx.deload ? "D" : undefined, setDetails: sets });
  }
}

test("S1: the beginner volume (T2) track has its own weight, not the heavy day's", () => {
  const cfg = setup("powerlifting", "beginner", { days: 3, L: 6 });
  const logs = [];
  for (let w = 0; w < 4; w++) logWeek(cfg, logs, w, { program: "powerlifting" });
  for (const p of weekParts(cfg, logs, 3)) {
    if (p.lift !== "squat" || p.kind !== "lift") continue;
    if (p.role === "volume") assert.ok(p.prescription.kg <= 0.75 * 160, `volume squat ${p.prescription.text} stays near TM x pct(13)`);
  }
  const heavy = weekParts(cfg, logs, 3).find((p) => p.lift === "squat" && p.role === "heavy").prescription.kg;
  const vol = weekParts(cfg, logs, 3).find((p) => p.lift === "squat" && p.role === "volume").prescription.kg;
  assert.ok(vol < heavy * 0.9, `volume ${vol} well under heavy ${heavy}`);
});

test("S1: with no max, the volume track starts from the heavy track's weight (about x0.8)", () => {
  const cfg = setup("powerlifting", "beginner", { days: 3, L: 6, tms: {} });
  const logs = [{ id: "h1", date: START, programKey: "powerlifting", type: "strength", lift: "squat", exercise: "back-squat", role: "heavy", setDetails: [{ weight: 100, reps: 5 }, { weight: 100, reps: 5 }, { weight: 100, reps: 5 }] }];
  const vol = partsOn(cfg, logs, G.addDays(START, 4)).find((p) => p.lift === "squat" && p.role === "volume");
  assert.ok(vol.prescription.kg >= 80 && vol.prescription.kg <= 90, `${vol.prescription.text}: 100 x pct(10 + 3) / pct(5 + 3) = 87.4`);
  assert.ok(!vol.prescription.find);
});
