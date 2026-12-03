// "Everywhere" swaps change one exercise wherever it appears in the program,
// not every accessory with the same movement pattern; old pattern-keyed
// swaps are migrated so they still resolve.
process.env.TZ = "Europe/London";

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const G = await import("../../js/gen/index.js");
const { migrate } = await import("../../js/gen/migrate.js");

const at = "2026-11-30T09:00:00.000Z";
const P = G.defaultData().programs.hybrid;
const tpl = P.templates[P.tiers.beginner.templates[4]];
const settings = { ...G.defaultProgramSettings("hybrid", "beginner"), daysPerWeek: 4, preferredWeekdays: [...new Set(tpl.entries.map((e) => e.day))].sort() };
const profile = { ...G.defaultProfile(), bodyweightKg: 80, sex: "male", activeProgram: "hybrid", programs: { hybrid: settings } };
const state = (swaps) => ({ program: "hybrid", events: [{ type: "start", at, weekId: "2026-11-30" }], swaps, layoutOverrides: {} });

// Every accessory in the week: [date, default exercise, exercise done].
function accessories(st) {
  const out = [];
  for (let i = 0; i < 7; i++) {
    const date = G.addDays("2026-11-30", i);
    for (const x of G.sessionsForDate(st, profile, null, [], date).sessions)
      for (const p of x.parts) if (p.kind === "accessory") out.push([date, p.swapped ? p.swapped.from : p.exercise, p.exercise]);
  }
  return out;
}

test("swapKey: an accessory's Everywhere key is its exercise", () => {
  const part = { id: "acc1", kind: "accessory", pattern: "horizontalPull", exercise: "seated-cable-row" };
  assert.equal(G.swapKey(part, "program"), "ex:seated-cable-row");
  assert.equal(G.swapKey(part, "session", "hybStrB"), "hybStrB:acc1");
  assert.equal(G.swapKey({ kind: "lift", lift: "squat" }, "program"), "squat");
});

test("Everywhere swaps only that exercise, not others with the same pattern", () => {
  const base = accessories(state([]));
  assert.ok(base.some(([, def]) => def === "seated-cable-row") && base.some(([, def]) => def === "chest-supported-db-row"), "both rows are in the week");
  const sw = { id: "s1", scope: "program", key: "ex:seated-cable-row", from: "seated-cable-row", exercise: "barbell-row", origin: "user", at };
  const after = accessories(state([sw]));
  for (const [date, def, done] of after) {
    if (def === "seated-cable-row") assert.equal(done, "barbell-row", `${date}: swapped`);
    else assert.equal(done, base.find(([d, e]) => d === date && e === def)[2], `${date}: ${def} unchanged`);
  }
  assert.ok(after.some(([, def, done]) => def === "chest-supported-db-row" && done === "chest-supported-db-row"), "the other horizontal pull stays");
});

test("upgradeSwapKeys: an old pattern swap with `from` keeps to that exercise", () => {
  const old = { id: "s1", scope: "program", key: "pattern:horizontalPull", from: "seated-cable-row", exercise: "barbell-row", origin: "user", at };
  const up = G.upgradeSwapKeys([old], "hybrid");
  assert.deepEqual(up, [{ ...old, key: "ex:seated-cable-row" }]);
  // It resolves the same way through sessionsForDate without being migrated first.
  assert.deepEqual(accessories(state([old])), accessories(state(up)));
  assert.ok(accessories(state([old])).some(([, def, done]) => def === "chest-supported-db-row" && done === "chest-supported-db-row"));
});

test("upgradeSwapKeys: an old pattern swap without `from` still covers every exercise it covered", () => {
  const old = { id: "s9", scope: "program", key: "pattern:horizontalPull", exercise: "barbell-row", origin: "migration", at };
  const up = G.upgradeSwapKeys([old], "hybrid");
  assert.deepEqual(up.map((s) => [s.id, s.key, s.from, s.exercise]).sort(), [
    ["s9", "ex:seated-cable-row", "seated-cable-row", "barbell-row"],
    ["s9-2", "ex:chest-supported-db-row", "chest-supported-db-row", "barbell-row"],
  ].sort());
  for (const [, def, done] of accessories(state(up))) if (def === "seated-cable-row" || def === "chest-supported-db-row") assert.equal(done, "barbell-row");
});

test("upgradeSwapKeys leaves other swaps alone and returns the same objects when nothing changes", () => {
  const swaps = [{ id: "a", scope: "program", key: "squat", exercise: "front-squat", at }, { id: "b", scope: "session", key: "hybStrB:acc1", sessionKey: "hybStrB", exercise: "db-row", at }];
  assert.equal(G.upgradeSwapKeys(swaps, "hybrid"), swaps);
  const states = { hybrid: state(swaps) };
  assert.equal(G.upgradeProgramStateSwaps(states), states);
  const mixed = { hybrid: state([...swaps, { id: "c", scope: "program", key: "pattern:horizontalPull", from: "seated-cable-row", exercise: "barbell-row", at }]) };
  const up = G.upgradeProgramStateSwaps(mixed);
  assert.notEqual(up, mixed);
  assert.deepEqual(up.hybrid.swaps.map((s) => s.key), ["squat", "hybStrB:acc1", "ex:seated-cable-row"]);
  assert.equal(mixed.hybrid.swaps[2].key, "pattern:horizontalPull", "input not mutated");
});

test("the v1 upgrade writes the powerlifting pull-up swap under the new key", () => {
  const M = JSON.parse(fs.readFileSync(new URL("../../docs/spec/engine-vectors.json", import.meta.url), "utf8")).migration;
  const out = migrate(M.input, { now: new Date(M.now) });
  const sw = out.programStates.powerlifting.swaps.find((s) => s.id === "mig-vpull");
  assert.equal(sw.key, "ex:lat-pulldown");
  assert.equal(sw.exercise, "weighted-pull-up");
});
