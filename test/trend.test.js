// The exercise chart's numbers (js/engine/trend.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { estimateSet, metricsFor, trendPoints, recentBest, niceTicks, UNKNOWN_RIR } from "../js/engine/trend.js";
import * as G from "../js/gen/index.js";

const near = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} is not ${b}`);
const log = (date, sets, extra = {}) => ({ id: date, date: `${date}T18:00:00.000Z`, type: "strength", exercise: "bench-press", setDetails: sets, ...extra });
const set = (weight, reps) => ({ weight, reps });

test("an estimate counts the reps the plan asked to leave in the tank", () => {
  const asked = { reps: 5, rir: 2, kg: 100 };
  near(estimateSet(set(100, 5), { asked }), G.e1rm(100, 5, 2));
  assert.ok(estimateSet(set(100, 5), { asked }) > G.e1rm(100, 5, 0));
});
test("short of the target means nothing was left; past it uses the bigger count", () => {
  const asked = { reps: 5, rir: 2, kg: 100 };
  near(estimateSet(set(100, 4), { asked }), G.e1rm(100, 4, 0));
  near(estimateSet(set(100, 6), { asked }), G.e1rm(100, 7, 0));
  near(estimateSet(set(100, 9), { asked }), G.e1rm(100, 9, 0));
});
test("going heavier than the plan can't also claim the plan's reps in the tank", () => {
  const asked = { reps: 5, rir: 2, kg: 100 }, plan = G.e1rm(100, 5, 2);
  near(estimateSet(set(105, 5), { asked }), plan);                       // within what the plan assumed
  near(estimateSet(set(120, 5), { asked }), G.e1rm(120, 5, 0));          // proves more by itself
});
test("work the plan made lighter on purpose isn't read as lost strength", () => {
  near(estimateSet(set(95, 5), { asked: { reps: 5, rir: 2, kg: 95, factor: 0.95 } }), G.e1rm(100, 5, 2));
});
test("a rep range counts reps in reserve from the reps done", () => {
  near(estimateSet(set(24, 10), { asked: { reps: [8, 12], rir: 2 } }), G.e1rm(24, 12, 0));
});
test("no plan assumes two reps left; tests, long sets and empty bars", () => {
  near(estimateSet(set(100, 5)), G.e1rm(100, 5, UNKNOWN_RIR));
  near(estimateSet(set(100, 1), { test: { testProtocol: "true1RM" } }), 100);
  assert.equal(estimateSet(set(40, 15)), null);
  assert.equal(estimateSet(set(0, 8)), null);
  near(estimateSet({ weight: 100, reps: 5, rir: 0 }, { asked: { reps: 5, rir: 3 } }), G.e1rm(100, 5, 0));
});
test("the plan says when it made work lighter, and a set done as planned reads as the max", () => {
  const key = "hybrid", now = new Date(2026, 11, 7, 9), days = [0, 1, 2, 4, 5];
  const settings = { ...G.defaultProgramSettings(key), tier: "intermediate", daysPerWeek: 5, preferredWeekdays: days, blockWeeks: 8 };
  const profile = { ...G.defaultProfile(), activeProgram: key, programs: { [key]: settings }, runGoal: { distanceM: 10000, timeSec: 2700 } };
  const state = G.newProgramState(key, { now, weekdays: days });
  for(const exercise of ["bench-press", "deadlift"]) state.events = [...(state.events || []), { type: "tmSet", exercise, kg: 200, at: now.toISOString(), source: "user" }];
  let lighter = 0, checked = 0;
  for(let i = 0; i < 28; i++) for(const s of G.sessionsForDate(state, profile, null, [], G.addDays("2026-12-07", i), {}).sessions) for(const p of s.parts){
    const rx = p.prescription || {};
    if(!["bench-press", "deadlift"].includes(p.exercise) || !(rx.kg > 0) || typeof rx.rir !== "number" || rx.reps > 12) continue;
    checked++;
    if(rx.loadFactor) lighter++;
    near(estimateSet(set(rx.kg, rx.reps), { asked: { reps: rx.reps, rir: rx.rir, kg: rx.kg, factor: rx.loadFactor } }), 200, 5);
  }
  assert.ok(checked >= 8 && lighter >= 1, `${checked} checked, ${lighter} lighter`);
});

test("what can be charted depends on what was logged", () => {
  assert.deepEqual(metricsFor([log("2026-12-01", [set(60, 5)])]), ["max", "weight", "volume"]);
  assert.deepEqual(metricsFor([log("2026-12-01", [set(60, 5)])], { estimate: false }), ["weight", "volume"]);
  assert.deepEqual(metricsFor([log("2026-12-01", [set(0, 12)])]), ["reps"]);
  assert.deepEqual(metricsFor([log("2026-12-01", [set(22, 40)], { repUnit: "m" })]), ["weight", "metres"]);
  assert.deepEqual(metricsFor([{ type: "run", km: 5, sec: 1500, date: "2026-12-01" }]), ["pace", "km"]);
  assert.deepEqual(metricsFor([{ type: "conditioning", result: "7 rounds", date: "2026-12-01" }]), []);
  assert.deepEqual(metricsFor([]), []);
});
test("one point per session, oldest first, from the best set", () => {
  const logs = [log("2026-12-08", [set(70, 5), set(75, 3)]), log("2026-12-01", [set(60, 5), set(60, 5)])];
  assert.deepEqual(trendPoints(logs, "weight").map(p => [p.id, p.value]), [["2026-12-01", 60], ["2026-12-08", 75]]);
  assert.deepEqual(trendPoints(logs, "volume").map(p => p.value), [600, 575]);
  assert.equal(trendPoints(logs, "max").length, 2);
});
test("an added-load lift estimates the added weight, and needs a bodyweight", () => {
  const logs = [log("2026-12-01", [set(20, 5)])];
  assert.deepEqual(trendPoints(logs, "max", { added: true }), []);
  const [p] = trendPoints(logs, "max", { added: true, bodyweightKg: 80, askedFor: () => ({ reps: 5, rir: 2, kg: 20 }) });
  near(p.value, G.e1rm(100, 5, 2) - 80, 0.26);
});
test("the recent estimate only looks at the last four weeks", () => {
  const pts = [{ date: "2026-12-04", value: 120 }, { date: "2026-12-05", value: 100 }, { date: "2026-12-20", value: 95 }];
  assert.equal(recentBest(pts, new Date("2027-01-01T12:00:00")).value, 100);
  assert.equal(recentBest(pts, new Date("2027-02-01T12:00:00")), null);
  assert.equal(recentBest([{ date: "2026-12-20", value: 300 }, { date: "2026-12-21", value: 280 }], new Date("2027-01-01T12:00:00"), "pace").value, 280);
});
test("axis ticks are clean and cover the data", () => {
  for(const [lo, hi, o] of [[87.3, 95.4, {}], [0, 3000, {}], [9, 10, { whole: true }], [246, 395, { time: true }], [20, 20.5, {}]]){
    const k = niceTicks(lo, hi, o);
    assert.ok(k[0] <= lo && k[k.length - 1] >= hi && k.length >= 2 && k.length <= 6, JSON.stringify(k));
    if(o.whole) assert.ok(k.every(Number.isInteger));
  }
});
