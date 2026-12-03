// sessionsForDate, planText, the scheduler UX helpers and the profile model.
process.env.TZ = "Europe/London";

import test from "node:test";
import assert from "node:assert/strict";

const G = await import("../../js/gen/index.js");
const { candidateId } = await import("../../js/gen/sessions.js");
const D = G.defaultData();

const at = "2026-11-30T09:00:00.000Z";
const tmSet = (exercise, kg) => ({ type: "tmSet", at, exercise, kg, source: "user" });
const PL = { tier: "intermediate", blockWeeks: 6, daysPerWeek: 4, preferredWeekdays: [0, 1, 3, 4], templateSet: "standard", loadSet: "men" };
const plProfile = { ...G.defaultProfile(), bodyweightKg: 85, sex: "male", activeProgram: "powerlifting", programs: { powerlifting: PL } };
const plState = (extra = {}) => ({ program: "powerlifting", events: [{ type: "start", at, weekId: "2026-11-30" }, tmSet("back-squat", 140), tmSet("bench-press", 100), tmSet("deadlift", 180), tmSet("strict-press", 60)], swaps: [], layoutOverrides: {}, ...extra });
const firstLift = (day, lift) => day.sessions.flatMap((s) => s.parts).find((p) => p.lift === lift);

test("sessionsForDate: a build week with loads from the training max", () => {
  const day = G.sessionsForDate(plState(), plProfile, null, [], "2026-11-30");
  assert.equal(day.weekType, "W");
  assert.equal(day.weekIndex, 0);
  assert.equal(day.rest, false);
  const sq = firstLift(day, "squat");
  assert.equal(sq.exercise, "back-squat");
  assert.match(sq.slotId, /^powerlifting:[A-Za-z0-9]+:[A-Za-z0-9]+$/, "slot ids carry no weekday");
  assert.ok(sq.prescription.kg > 0 && sq.prescription.kg < 140);
  assert.equal(sq.prescription.kg % 2.5, 0, "rounded to the plate step");
});

test("Sunday 23:00 shows Monday's plan; rest days keep their notes", () => {
  const late = G.sessionsForDate(plState(), plProfile, null, [], new Date(2026, 10, 29, 23, 30));
  assert.equal(late.date, "2026-11-30");
  const early = G.sessionsForDate(plState(), plProfile, null, [], new Date(2026, 10, 29, 22, 30));
  assert.equal(early.date, "2026-11-29");
  const rest = G.sessionsForDate(plState(), plProfile, null, [], "2026-12-02", { dayNotes: { Wednesday: "Mobility 10 min" } });
  assert.equal(rest.rest, true);
  assert.equal(rest.notes, "Mobility 10 min");
});

test("planText: notes first, (planned) lines, plain ASCII", () => {
  const txt = G.planText(plState(), plProfile, null, [], "2026-11-30", { dayNotes: { Monday: "Hip airplanes – 2 x 5", Tuesday: "x" } });
  const lines = txt.split("\n");
  assert.match(lines[0], /^Monday Workout - /);
  assert.equal(lines[1], "Powerlifting - Week 1 of 6");
  assert.equal(lines[3], "Warm-up & rehab:");
  assert.equal(lines[4], "Hip airplanes - 2 x 5");
  assert.match(txt, /\nBack Squat - 4 x 6 @ \d+(\.\d)?kg \(RIR [\d.]+\) \(planned\)/);
  assert.ok(/^[\x00-\x7F]*$/.test(txt));
  assert.match(G.planText(plState(), plProfile, null, [], "2026-12-02"), /\n\nRest day$/);
});

test("deleting a test log restores the training max and the block position", () => {
  // +20% on a 140 max: confirmed with "Use it" (audit S2), so it sets the max.
  const test1 = { id: "t1", date: "2027-01-06", programKey: "powerlifting", isTest: true, type: "strength", slot: "squat", exercise: "back-squat", role: "test", testProtocol: "e1rmTopSingle", setDetails: [{ weight: 160, reps: 1, rir: 1 }], tmConfirmed: true };
  const withTest = G.sessionsForDate(plState(), plProfile, null, [test1], "2027-01-11");
  const without = G.sessionsForDate(plState(), plProfile, null, [], "2027-01-11");
  assert.equal(withTest.weekIndex, 0, "the test ended the block");
  assert.equal(without.weekIndex, 5, "without it the X week is overdue");
  assert.equal(without.overdue, true);
  assert.equal(G.trainingMaxes(plState(), [test1], "2027-01-11")["back-squat"].kg, 167.5, "160 x 1 @ RIR 1");
  assert.equal(G.trainingMaxes(plState(), [], "2027-01-11")["back-squat"].kg, 140);
  assert.ok(firstLift(withTest, "squat").prescription.kg > firstLift(G.sessionsForDate(plState(), plProfile, null, [], "2026-11-30"), "squat").prescription.kg);
});

test("the X week puts tests on the planned days and lists what is not tested", () => {
  const x = [0, 1, 2, 3, 4, 5, 6].map((d) => G.sessionsForDate(plState(), plProfile, null, [], G.addDays("2027-01-04", d)));
  assert.ok(x.every((d) => d.weekType === "X"));
  const tested = x.flatMap((d) => d.sessions.flatMap((s) => s.parts.filter((p) => p.isTest).map((p) => p.lift)));
  assert.deepEqual([...new Set(tested)].sort(), ["bench", "deadlift", "squat"], "each lift's first heavy part becomes its test");
  assert.ok(x.flatMap((d) => d.sessions.flatMap((s) => s.parts)).filter((p) => p.isTest).every((p) => p.slotId.endsWith(":test")));
});

test("decision 2: a hyrox test week may skip a test; it gets priority next block", () => {
  const settings = { tier: "intermediate", blockWeeks: 4, daysPerWeek: 5, templateSet: "standard", preferredWeekdays: [0, 1, 2, 3, 4], hyrox: { division: "menOpen", raceDate: null, goalSec: null } };
  const st = { program: "hyrox", events: [{ type: "start", at, weekId: "2026-11-30" }], swaps: [], layoutOverrides: {} };
  const day = G.sessionsForDate(st, { programs: { hyrox: settings } }, null, [], "2026-12-21");
  assert.equal(day.weekType, "X");
  assert.ok(day.notTestedThisBlock.some((c) => c.id === "lift:hinge"));
  assert.ok(day.notTestedThisBlock.every((c) => c.because), "each skip names the rule");
  // A synced program where the priority changes the outcome.
  const p = D.programs.crossfitClass, lay = G.defaultLayout("crossfitClass", "intermediate", 4).layout;
  const tpl = G.templateForProgram(p, "intermediate", 4);
  const b0 = G.testWeekPlan(p, D.rules, D.library, "intermediate", tpl, lay, { block: 0 });
  const b1 = G.testWeekPlan(p, D.rules, D.library, "intermediate", tpl, lay, { block: 1 });
  assert.deepEqual(b0.skipped.map(candidateId), ["lift:hinge"]);
  assert.deepEqual(b1.priority, ["lift:hinge"]);
  assert.ok(b1.tested.some((c) => candidateId(c) === "lift:hinge"), "last block's skip is tested now");
});

test("swaps: program swap everywhere, today swap on one date only", () => {
  const swaps = [{ id: "s1", scope: "program", key: "squat", exercise: "front-squat", origin: "user", at }];
  const st = plState({ swaps, events: [...plState().events, tmSet("front-squat", 115)] });
  const sq = firstLift(G.sessionsForDate(st, plProfile, null, [], "2026-11-30"), "squat");
  assert.equal(sq.exercise, "front-squat");
  assert.deepEqual(sq.swapped, { from: "back-squat", swapId: "s1", scope: "program" });
  const today = plState({ swaps: [{ id: "s2", scope: "today", key: "squat", date: "2026-11-30", exercise: "safety-bar-squat", origin: "user", at }] });
  assert.equal(firstLift(G.sessionsForDate(today, plProfile, null, [], "2026-11-30"), "squat").exercise, "safety-bar-squat");
  assert.equal(firstLift(G.sessionsForDate(today, plProfile, null, [], "2026-12-07"), "squat").exercise, "back-squat");
});

test("migrated classic CrossFit: staggered lift clocks and the template offer (decision 1)", () => {
  const out = G.migrate({ settings: { programKey: "crossfit", blockWeeks: 6 }, slotState: { crossfit: { bench: { startDate: "2026-11-22T00:00:00.000Z" } } }, oneRMs: { bench: 92.5 } }, { now: new Date("2026-12-02T18:30:00Z") });
  const st = out.programStates.crossfitClass;
  const day = G.sessionsForDate(st, out.profile, null, [], "2026-12-01");
  assert.equal(day.sessions[0].sessionKey, "classicTue");
  assert.equal(firstLift(day, "bench").exercise, "bench-press");
  assert.equal(firstLift(day, "bench").prescription.kg > 0, true, "the migrated bench max carries over");
  assert.equal(G.checkLayout(G.dayLayoutFor(st, out.profile.programs.crossfitClass), { program: "crossfitClass", tier: "intermediate", templateSet: "classic" }).every((i) => i.level === "warn"), true, "classic rules are warn-only");
  const offer = G.templateOffer(out.profile, st);
  assert.equal(offer.id, "standardTemplates");
  const dismissed = G.dismissOffer(st, { now: new Date("2026-12-03T10:00:00Z") });
  assert.equal(G.templateOffer(out.profile, dismissed), null);
  const acc = G.acceptTemplateOffer(st, out.profile, { now: new Date("2026-12-03T10:00:00Z") });
  assert.equal(acc.profile.programs.crossfitClass.templateSet, "standard");
  assert.equal(acc.profile.programs.crossfitClass.daysPerWeek, 3);
  assert.equal(G.templateOffer(acc.profile, acc.state), null);
});

test("suggestWeekdays: block-free sets, most overlap first", () => {
  const blocked = G.defaultLayout("crossfit", "beginner", 2, [0, 1]);
  assert.ok(blocked.blocked.length > 0, "Mon+Tue cannot avoid A01 for a beginner");
  const sug = G.suggestWeekdays("crossfit", "beginner", 2, [0, 1]);
  assert.ok(sug.length > 0);
  for (const s of sug) {
    assert.equal(s.length, 2);
    assert.equal(G.defaultLayout("crossfit", "beginner", 2, s).blocked.length, 0);
    assert.ok(s.includes(0) || s.includes(1), "keeps one of the chosen days");
  }
  assert.ok(!sug.some((s) => s.join() === "0,1"));
});

test("validateMove: blocked and warned reasons", () => {
  const lay = G.templateLayout(G.templateForProgram(D.programs.powerlifting, "intermediate", 4));
  const r = G.validateMove(lay, { day: 0 }, { program: "powerlifting", tier: "intermediate" });
  const wed = r.targets.find((t) => t.day === 2);
  assert.equal(wed.action, "move");
  assert.equal(wed.ok, false);
  const a01 = wed.blocked.find((i) => i.ruleId === "A01");
  assert.ok(a01);
  assert.equal(a01.message, "Two heavy lower-body sessions on back-to-back days");
  assert.equal(a01.short, "Two heavy lower-body sessions");
  assert.deepEqual(wed.layout[2], lay[0]);
  const hy = G.templateLayout(G.templateForProgram(D.programs.hybrid, "advanced", 5));
  const w = G.validateMove(hy, { day: 4 }, { program: "hybrid", tier: "advanced" }).targets.find((t) => t.day === 0);
  assert.equal(w.ok, true);
  assert.ok(w.warned.some((i) => i.ruleId === "A01" && i.severity === "warn"));
  const key = G.validateMove(hy, { key: hy[0][0] }, { program: "hybrid", tier: "advanced", days: 5 });
  assert.ok(key.targets.every((t) => ["move", "swap", "join"].includes(t.action)));
});

test("fatigue chips, day counts, unit options", () => {
  assert.deepEqual(G.dayFatigueChips(new Set(["testHinge", "testLower", "heavyLower", "heavyHinge", "gripVolume"])), ["testHinge"]);
  assert.deepEqual(G.dayFatigueChips(["heavyLower", "hardRun", "longRun"]), ["heavyLower", "hardRun"]);
  const dc = G.validDayCounts("crossfit", "beginner");
  assert.deepEqual(dc.options.map((o) => o.n), [2, 3, 4]);
  assert.equal(dc.options.find((o) => o.recommended).n, 3);
  assert.equal(G.unitOptions("row-erg").default, "cal");
  assert.equal(G.unitOptions("back-squat").default, "reps");
});

test("profile: estimates are flagged (decision 3); plan changes are dated", () => {
  assert.equal(G.suggestLevel({ bodyweightKg: 80, sex: "male" }, { "back-squat": 150, "bench-press": 100, deadlift: 180 }).level, "advanced");
  const lv = G.suggestLevel({ bodyweightKg: 80, sex: "male" }, { "back-squat": 120, "bench-press": 80, deadlift: 150 });
  assert.equal(lv.level, "intermediate");
  assert.equal(lv.estimated, true);
  assert.match(lv.reason, /x bodyweight/);
  assert.equal(G.suggestLevel({ bodyweightKg: null }, { "back-squat": 150 }).needsBodyweight, true);
  const sm = G.startingMax({ bodyweightKg: 80, sex: "male" }, "beginner", "back-squat");
  assert.deepEqual(sm, { exercise: "back-squat", kg: 60, estimated: true, basis: "0.75 x bodyweight" });
  const now = new Date("2026-12-03T10:00:00Z");
  const prev = G.previewPlanChange(plState(), plProfile, { type: "blockLength", weeks: 4 }, { now });
  assert.equal(prev.effectiveWeekId, "2026-12-07");
  const { state, profile } = G.applyPlanChange(plState(), plProfile, { type: "blockLength", weeks: 4 }, { now });
  assert.equal(profile.programs.powerlifting.blockWeeks, 4);
  assert.equal(G.positionAt(state, [], "2026-11-30", { settings: profile.programs.powerlifting }).blockWeeks, 6, "this week keeps the old length");
  assert.equal(G.positionAt(state, [], "2026-12-14", { settings: profile.programs.powerlifting }).weekType, "W");
  assert.equal(G.positionAt(state, [], "2026-12-21", { settings: profile.programs.powerlifting }).weekType, "X");
});
