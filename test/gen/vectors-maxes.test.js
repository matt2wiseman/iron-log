// engine-vectors.json: paces, training-max fold and swap estimates.
process.env.TZ = "Europe/London";

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const V = JSON.parse(fs.readFileSync(new URL("../../docs/spec/engine-vectors.json", import.meta.url), "utf8"));
const { paces, vdotFrom, raceTime, fillPaceTokens, latestTimeTrial } = await import("../../js/gen/paces.js");
const { trainingMaxFold, trainingMaxes, personalRecords } = await import("../../js/gen/tm.js");
const { resolveSwapEstimate, resolveSwap, swapCandidates } = await import("../../js/gen/swaps.js");
const plain = (x) => JSON.parse(JSON.stringify(x));
const strip = ({ confirm, source, ...rest }) => rest;

test("paces vectors", () => {
  const goals = { "5k 22:30": { distanceM: 5000, timeSec: 1350 }, "half 1:45:00": { distanceM: 21097.5, timeSec: 6300 } };
  for (const min of [40, 45, 50, 55, 60]) goals[`10k ${min}:00`] = { distanceM: 10000, timeSec: min * 60 };
  for (const [k, g] of Object.entries(goals)) assert.deepEqual(plain(strip(paces(g))), V.paces[k], k);
  for (const c of V.paces.conversions) {
    const vd = vdotFrom(c.from.m, c.from.sec);
    assert.equal(Math.round(vd * 100) / 100, c.vdot);
    assert.equal(Math.round(raceTime(vd, 5000)), c["5k"]);
    assert.equal(Math.round(raceTime(vd, 10000)), c["10k"]);
    assert.equal(Math.round(raceTime(vd, 21097.5)), c.half);
  }
});

test("paces: a time trial wins over the goal; a big drop asks to confirm; bad input is rejected", () => {
  const goal = { distanceM: 10000, timeSec: 2700 };
  const tt = latestTimeTrial([{ id: "r1", type: "run", isTest: true, date: "2026-11-01", km: 5, sec: 1500 }, { id: "x", type: "run", date: "2026-11-02", km: 5, sec: 1200 }]);
  assert.equal(tt.id, "r1");
  const p = paces(goal, tt, { currentVdot: 45.3 });
  assert.equal(p.source, "timeTrial");
  assert.equal(p.confirm, true);
  assert.equal(paces({ distanceM: 10000, timeSec: 600 }).rejected, true);
  assert.equal(paces(goal, { distanceM: 1000, timeSec: 200 }).source, "goal", "1 km is not a valid time trial");
  assert.equal(paces(goal, null, { hyroxGoalSec: 5400 }).HR, Math.round(5400 * 0.52 / 8));
  assert.equal(fillPaceTokens("20 min @ {T}", paces(goal)), `20 min @ ${paces(goal).text.T}`);
});

test("trainingMax vector: fold result and trail", () => {
  const t = V.trainingMax;
  const seed = [{ type: "tmSet", date: "2026-11-01", kg: t.seed, id: "seed" }];
  const r = trainingMaxFold(t.exercise, seed, t.logs, { half: t.bodyHalf });
  assert.deepEqual({ tm: r.tm, trail: r.trail }, t.result);
});

test("trainingMax vector: deleting the test log re-runs the fold", () => {
  const t = V.trainingMax;
  const seed = [{ type: "tmSet", date: "2026-11-01", kg: t.seed, id: "seed" }];
  const r = trainingMaxFold(t.exercise, seed, t.logs.filter((l) => l.id !== "g"), { half: t.bodyHalf });
  assert.deepEqual({ tm: r.tm, trail: r.trail }, t.afterDeletingTest_g);
});

test("trainingMaxes: state events + logs; deleting the test restores the earlier max", () => {
  const t = V.trainingMax;
  const state = { events: [{ type: "tmSet", at: "2026-11-01T09:00:00.000Z", exercise: "back-squat", kg: 140, source: "user" }] };
  const all = trainingMaxes(state, t.logs);
  assert.equal(all["back-squat"].kg, t.result.tm);
  assert.equal(all["back-squat"].source, "training");
  const beforeTest = trainingMaxes(state, t.logs, "2026-11-19");
  assert.equal(beforeTest["back-squat"].kg, 145.3);
  const afterDelete = trainingMaxes(state, t.logs.filter((l) => l.id !== "g"), "2026-11-20");
  assert.equal(afterDelete["back-squat"].kg, 145.3, "the max before the deleted test comes back");
  const prs = personalRecords(t.logs);
  assert.ok(prs.some((p) => p.logId === "g"));
});

test("swapEstimates vectors", () => {
  for (const x of V.swapEstimates) assert.deepEqual(plain(resolveSwapEstimate(x.candidate, x.trainingMaxes)), x.result, x.candidate);
});

test("resolveSwap: powerlifting competition warning only for user swaps", () => {
  const slot = { program: "powerlifting", lift: "squat", kind: "lift", defaultExercise: "back-squat" };
  const tms = { "back-squat": 140 };
  assert.equal(resolveSwap(slot, "front-squat", {}, { tms }).warnings[0]?.code, "competitionLift");
  assert.equal(resolveSwap(slot, "front-squat", {}, { tms }, { origin: "migration" }).warnings.length, 0);
  assert.equal(resolveSwap(slot, "safety-bar-squat", {}, { tms }).warnings.length, 0);
  assert.equal(resolveSwap(slot, "front-squat", {}, { tms }).estimate.kg, 119);
  const c = swapCandidates(slot, { level: "beginner", gym: [], tms });
  assert.ok(c.rows.length > 3);
  assert.deepEqual(c.rows.filter((r) => !r.hidden).map((r) => r.id), ["air-squat"], "no equipment leaves bodyweight squats");
  assert.ok(swapCandidates(slot, { level: "beginner", gym: ["dumbbell"], tms }).rows.some((r) => r.id === "goblet-squat" && !r.hidden));
  assert.ok(swapCandidates(slot, { level: "elite", tms }).rows.some((r) => !r.hidden), "null equipment = full gym");
});
