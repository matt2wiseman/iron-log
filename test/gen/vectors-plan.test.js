// engine-vectors.json: load table, phase allocation, week plans, block plans,
// week boundary, default layouts and move validation. Vectors were computed
// with TZ=Europe/London, which is set before the engine is imported.
process.env.TZ = "Europe/London";

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const V = JSON.parse(fs.readFileSync(new URL("../../docs/spec/engine-vectors.json", import.meta.url), "utf8"));
const { loadPct, e1rm } = await import("../../js/gen/loadtable.js");
const { distributeWeeks, buildWeekPlan } = await import("../../js/gen/phases.js");
const { planBlock } = await import("../../js/gen/planner.js");
const { weekIdAt } = await import("../../js/gen/dates.js");
const S = await import("../../js/gen/scheduler.js");
const W = S.WEEKDAYS;
const r4 = (x) => Math.round(x * 10000) / 10000;
const r1 = (x) => Math.round(x * 10) / 10;
const plain = (x) => JSON.parse(JSON.stringify(x));

test("loadTable: every reps x RIR cell", () => {
  let n = 0;
  for (const [reps, row] of Object.entries(V.loadTable.repsByRir))
    for (const [rir, pct] of Object.entries(row)) { assert.equal(r4(loadPct(+reps, +rir)), pct, `${reps} @ RIR ${rir}`); n++; }
  assert.equal(n, 12 * 9);
});

test("loadTable: e1rm examples", () => {
  for (const x of V.loadTable.e1rmExamples) {
    assert.equal(r4(loadPct(x.reps, x.rir)), x.pct);
    assert.equal(r1(e1rm(x.kg, x.reps, x.rir)), x.e1rm);
  }
});

test("distributeWeeks", () => {
  for (const x of V.distributeWeeks) assert.deepEqual(distributeWeeks(x.shares, x.total), x.result, JSON.stringify(x));
});

test("buildWeekPlan", () => {
  for (const [w, plan] of Object.entries(V.buildWeekPlan)) assert.equal(buildWeekPlan(+w), plan);
});

test("blockPlans: all 112 program x tier x length (x race) plans", () => {
  assert.equal(V.blockPlans.length, 112);
  for (const e of V.blockPlans) {
    const got = plain(planBlock({ tier: e.tier, blockWeeks: e.blockWeeks, race: e.race }, e.program, e.startWeekId));
    assert.equal(typeof got.description, "string");
    delete got.description;
    assert.deepEqual(got, e, `${e.program} ${e.tier} ${e.blockWeeks}${e.race ? " race" : ""}`);
  }
});

test("weekBoundary: Sunday 23:00 and DST", () => {
  for (const x of V.weekBoundary) assert.equal(weekIdAt(new Date(x.local)), x.weekId, x.local);
});

const parseLayout = (rows) => rows.map((s) => { const x = s.split(": ")[1]; return x === "-" ? [] : x.split(" + "); });
const showLayout = (L) => L.map((d, i) => `${W[i]}: ${d.join(" + ") || "-"}`);

test("defaultLayout vectors", () => {
  for (const e of V.defaultLayout) {
    const r = S.defaultLayout(e.program, e.tier, e.days, e.preferredWeekdays.map((d) => W.indexOf(d)));
    assert.equal(r.templateId, e.templateId);
    assert.deepEqual(showLayout(r.layout), e.layout, e.program);
    assert.deepEqual(r.blocked.map((i) => i.ruleId), e.blocked);
    assert.deepEqual([...new Set(r.warned.map((i) => i.ruleId))], e.warned);
  }
});

test("validateMove vectors (5 scenarios, 30 targets)", () => {
  let n = 0;
  const pick = (i) => ({ ruleId: i.ruleId, severity: i.severity, a: i.a, b: i.b, days: i.days.map((d) => W[d]), weekType: i.weekType, message: i.message });
  for (const e of V.validateMove) {
    const r = S.validateMove(parseLayout(e.layout), { day: W.indexOf(e.from) }, { program: e.program, tier: e.tier });
    assert.equal(r.from.day, W.indexOf(e.from));
    for (const t of e.targets) {
      const g = r.targets.find((x) => W[x.day] === t.day);
      const where = `${e.program} ${e.from} -> ${t.day}`;
      assert.equal(g.action, t.action, where);
      assert.equal(g.ok, t.ok, where);
      for (const k of ["blocked", "warned", "resolved"]) assert.deepEqual(plain(g[k].map(pick)), t[k], `${where} ${k}`);
      n++;
    }
  }
  assert.equal(n, 30);
});
