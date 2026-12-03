// Migration (engine.md §i, amendments A1-A3) against engine-vectors.json.
process.env.TZ = "Europe/London";

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const M = JSON.parse(fs.readFileSync(new URL("../../docs/spec/engine-vectors.json", import.meta.url), "utf8")).migration;
const { migrate, runTierFrom10k, oldStartToWeekId } = await import("../../js/gen/migrate.js");
const { positionAt } = await import("../../js/gen/position.js");
const { trainingMaxes } = await import("../../js/gen/tm.js");
const plain = (x) => JSON.parse(JSON.stringify(x));
const run = (input = M.input) => migrate(input, { now: new Date(M.now) });

// The vector predates amendments A1-A3 (engine.md, top).
function amended(expected) {
  const e = plain(expected);
  delete e.profile.dayNotes;                                   // A1
  e.dayNotes = {};
  e.profile.runGoal = e.profile.programs.hybrid.run.goal;      // A2
  delete e.profile.programs.hybrid.run;
  e.profile.equipment = null;                                  // A3
  delete e.archive.note;
  // "Everywhere" accessory swaps are keyed by exercise, not pattern (fix-up pass).
  for (const st of Object.values(e.programStates)) for (const sw of st.swaps || [])
    if (sw.key === "pattern:verticalPull") Object.assign(sw, { key: "ex:lat-pulldown", from: "lat-pulldown" });
  return e;
}

test("migration vector: every output key", () => {
  const out = plain(run());
  const exp = amended(M.output);
  assert.deepEqual(out.archive.value, M.input, "archive keeps the input byte for byte");
  delete out.archive.value;
  assert.deepEqual(Object.keys(out).sort(), Object.keys(exp).sort());
  for (const k of Object.keys(exp)) assert.deepEqual(out[k], exp[k], k);
});

test("migration is pure and idempotent", () => {
  const input = plain(M.input);
  const a = run(input);
  assert.deepEqual(input, M.input, "input untouched");
  assert.equal(migrate(a, { now: new Date(M.now) }), a, "schema 2 comes back unchanged");
  assert.deepEqual(plain(run(input)), plain(a));
});

test("migration keeps a stored profile and day notes (A1-A3)", () => {
  const input = { ...plain(M.input), profile: { bodyweightKg: 82, sex: "female", equipment: [], runGoal: { distanceM: 5000, timeSec: 1500 }, gymPreset: "home" },
    dayNotes: { Monday: "Hip airplanes" } };
  const out = run(input);
  assert.equal(out.profile.bodyweightKg, 82);
  assert.deepEqual(out.profile.equipment, []);
  assert.equal(out.profile.gymPreset, "home");
  assert.deepEqual(out.profile.runGoal, { distanceM: 5000, timeSec: 1500 }, "a stored goal wins over settings.run10k");
  assert.equal(out.profile.programs.powerlifting.loadSet, "women");
  assert.deepEqual(out.dayNotes, { Monday: "Hip airplanes" });
  assert.equal(out.profile.dayNotes, undefined);
});

test("migration preserves week position", () => {
  const out = run();
  const at = (k) => positionAt(out.programStates[k], out.logs, M.nowWeekId, { settings: out.profile.programs[k] });
  const pl = at("powerlifting");
  assert.equal(pl.weekIndex, out.report.programs.powerlifting.position.weekIndex);
  assert.equal(pl.startWeekId, out.report.programs.powerlifting.position.startWeekId);
  const hy = at("hybrid");
  assert.equal(hy.weekIndex, out.report.programs.hybrid.position.weekIndex);
  assert.equal(hy.weekType, "X");
  const cf = at("crossfitClass");
  assert.equal(cf.staggered, true);
  for (const [lift, pos] of Object.entries(out.report.programs.crossfitClass.lifts)) {
    assert.equal(cf.perLift[lift].weekIndex, pos.weekIndex, lift);
    assert.equal(cf.perLift[lift].startWeekId, pos.startWeekId, lift);
  }
});

test("migration preserves maxes", () => {
  const out = run();
  const tms = trainingMaxes(out.programStates.powerlifting, [], M.now);
  for (const [ex, m] of Object.entries(out.report.maxesKept)) assert.equal(tms[ex].kg, m.kg, ex);
  assert.equal(tms["front-squat"].kg, 105);
  assert.equal(tms["back-squat"], undefined, "untouched default squat 120 is dropped");
});

test("run tier thresholds and old Sunday anchors", () => {
  assert.equal(runTierFrom10k(2279), "elite");
  assert.equal(runTierFrom10k(2280), "advanced");
  assert.equal(runTierFrom10k(2579), "advanced");
  assert.equal(runTierFrom10k(2580), "intermediate");
  assert.equal(runTierFrom10k(3299), "intermediate");
  assert.equal(runTierFrom10k(3300), "beginner");
  assert.equal(oldStartToWeekId("2026-10-24T23:00:00.000Z"), "2026-10-26", "BST Sunday 00:00");
  assert.equal(oldStartToWeekId("2026-11-15T00:00:00.000Z"), "2026-11-16", "GMT Sunday 00:00");
});
