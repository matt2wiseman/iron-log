// The runtime data modules in js/gen/data match docs/spec/program-data and the
// research library, and the ported rules agree with the spec validator.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const V = await import("../../docs/spec/validate-program-data.mjs");
const { buildAll } = await import("../../scripts/build-runtime-data.mjs");
const data = await import("../../js/gen/data/index.js");
const { expandLibrary } = await import("../../js/gen/library.js");
const A = await import("../../js/gen/adjacency.js");
const { defaultData } = await import("../../js/gen/context.js");
const spec = V.loadAll();

test("generated modules are up to date (build-runtime-data --check)", () => {
  for (const [name, text] of Object.entries(buildAll())) {
    assert.equal(fs.readFileSync(new URL(`../../js/gen/data/${name}`, import.meta.url), "utf8"), text, `js/gen/data/${name} is stale: run node scripts/build-runtime-data.mjs`);
  }
});

test("programs, rules and loads equal the spec JSON", () => {
  for (const k of V.PROGRAM_KEYS) assert.deepEqual(data.programs[k], spec.programs[k], k);
  assert.deepEqual(data.rules, spec.rules);
  assert.deepEqual(data.loads, spec.loads);
});

test("the compact library expands back to the research library's engine fields", () => {
  const lib = expandLibrary(data.libraryRaw);
  const full = spec.library;
  assert.equal(lib.exercises.length, full.exercises.length);
  const fields = ["id", "name", "pattern", "equipment", "gear", "tierMin", "tierMax", "focus", "loadMode", "bodyweight", "addedLoad", "perSide", "repUnit", "increment", "fatigueTags", "estimateMax", "testType"];
  for (const e of full.exercises) {
    const r = lib.byId[e.id];
    assert.ok(r, e.id);
    for (const f of fields) if (e[f] !== undefined) assert.deepEqual(r[f], e[f], `${e.id}.${f}`);
  }
  for (const [from, list] of Object.entries(full.substitutions)) {
    assert.deepEqual(lib.substitutions[from].map((s) => s.id), list.map((s) => s.id), from);
    list.forEach((s, i) => assert.equal(lib.substitutions[from][i].reason, s.reason));
  }
  assert.deepEqual(lib.ratios.map((r) => [r.from, r.to, r.ratio, r.confidence, r.useAs ?? null]), full.ratios.map((r) => [r.from, r.to, r.ratio, r.confidence, r.useAs ?? null]));
  assert.deepEqual(lib.legacyNames, full.legacyNames);
  assert.deepEqual(lib.programRules, full.programRules);
});

test("ported rules agree with the validator on every program x tier x day count", () => {
  const ours = defaultData();
  const lib = spec.library;
  lib.byId = Object.fromEntries(lib.exercises.map((e) => [e.id, e]));
  let n = 0;
  for (const k of V.PROGRAM_KEYS) for (const tier of V.tiersOf(spec.programs[k])) {
    const sets = [undefined, ...Object.keys(spec.programs[k].templateSets || {}).filter((s) => s !== "standard")];
    for (const set of sets) {
      const tpls = set ? spec.programs[k].templateSets[set].templates : spec.programs[k].tiers[tier].templates;
      for (const days of Object.keys(tpls || {}).map(Number)) {
        const opts = set ? { templateSet: set } : {};
        const tv = V.templateFor(spec.programs[k], tier, days, set);
        if (!tv) continue;
        const lay = V.templateLayout(tv);
        const want = V.evaluateLayout(spec.programs[k], spec.rules, lib, tier, tv, lay, opts);
        const got = A.evaluateLayout(ours.programs[k], ours.rules, ours.library, tier, A.templateFor(ours.programs[k], tier, days, set), lay, opts);
        assert.deepEqual(JSON.parse(JSON.stringify(got)), JSON.parse(JSON.stringify(want)), `${k} ${tier} ${days} ${set || ""}`);
        n++;
      }
    }
  }
  assert.ok(n > 60, `${n} layouts compared`);
});
