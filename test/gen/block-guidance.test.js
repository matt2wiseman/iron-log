// Recommended block length per level (advice only; 4-12 weeks stay allowed).
import test from "node:test";
import assert from "node:assert/strict";

const G = await import("../../js/gen/index.js");
const { PROGRAM_STRINGS } = await import("../../js/ui/strings-program.js");
const D = G.defaultData();

test("each block level has a recommended range inside 4-12; beginners have none", () => {
  for (const key of Object.keys(D.programs)) {
    assert.equal(G.recommendedBlockWeeks(key, "beginner"), null, key);
    let prevMin = 0;
    for (const tier of ["intermediate", "advanced", "elite"]) {
      const r = G.recommendedBlockWeeks(key, tier);
      assert.ok(r.min >= 4 && r.max <= 12 && r.min < r.max, `${key} ${tier}`);
      assert.ok(r.suggested >= r.min && r.suggested <= r.max, `${key} ${tier} suggested ${r.suggested}`);
      assert.ok(r.min >= prevMin, "longer blocks as the level goes up");
      prevMin = r.min;
      // Where the program has its own default, the range agrees with it.
      const def = D.programs[key].tiers[tier]?.defaultBlockWeeks;
      if (def != null) assert.equal(r.suggested, def, `${key} ${tier} default ${def} is in the range`);
    }
  }
  assert.deepEqual(G.recommendedBlockWeeks("powerlifting", "intermediate"), { min: 6, max: 8, suggested: 8 });
});

test("the guidance line reads as advice", () => {
  const line = PROGRAM_STRINGS["plan.block.recommended"].replace("{level}", "intermediate").replace("{min}", 6).replace("{max}", 8);
  assert.equal(line, "Recommended for intermediate: 6-8 weeks.");
});

test("beginners have no block length in any program's default settings view", () => {
  // A course (Intro to Lifting) is the exception: it counts its weeks and ends in a test.
  for (const key of Object.keys(D.programs)) assert.equal(G.isLinear(G.defaultProgramSettings(key, "beginner")), !D.programs[key].course, key);
  for (const key of Object.keys(D.programs)) assert.equal(G.isLinear(G.defaultProgramSettings(key, "intermediate")), false, key);
});
