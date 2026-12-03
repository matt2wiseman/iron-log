// suggestLevel (engine §d.11, ux §2 steps 2-3): the reason always names the
// level suggested, and training history is used (alone without maxes or sex,
// as a cap with them).
import test from "node:test";
import assert from "node:assert/strict";

const G = await import("../../js/gen/index.js");
const TIERS = ["beginner", "intermediate", "advanced", "elite"];
const LEVEL_WORD = new RegExp(`\\b(${TIERS.join("|")})\\b`, "g");
const lastLevelIn = (text) => (text.match(LEVEL_WORD) || []).pop() ?? null;

test("the reason never contradicts the suggestion (sweep)", () => {
  const ratios = [0.5, 0.8, 1, 1.2, 1.5, 1.8, 2.1, 2.6];
  let n = 0;
  for (const sex of ["male", "female", null]) for (const hist of [null, "lt1", "1to3", "3plus", "compete"])
    for (const sq of [null, ...ratios]) for (const bp of [null, ...ratios]) for (const dl of [null, 1, 2.4]) {
      const bw = 80;
      const maxes = {};
      if (sq) maxes["back-squat"] = sq * bw;
      if (bp) maxes["bench-press"] = bp * bw * 0.6;
      if (dl) maxes.deadlift = dl * bw;
      const r = G.suggestLevel({ bodyweightKg: bw, sex, trainingHistory: hist }, maxes);
      n++;
      assert.ok(TIERS.includes(r.level), JSON.stringify(r));
      assert.equal(typeof r.reason, "string");
      if (r.basis === "maxes") assert.equal(lastLevelIn(r.reason), r.level, `${r.reason} -> ${r.level}`);
      else if (r.basis === "history") assert.equal(r.level, G.HISTORY_LEVEL[hist]);
      else assert.equal(r.level, "beginner");
      // The history cap holds.
      if (hist) assert.ok(TIERS.indexOf(r.level) <= TIERS.indexOf(G.HISTORY_CAP[hist]), `${hist}: ${r.level}`);
    }
  assert.ok(n > 1000);
});

test("maxes decide, with a reason that matches", () => {
  const r = G.suggestLevel({ bodyweightKg: 80, sex: "male" }, { "back-squat": 150, "bench-press": 100, deadlift: 180 });
  assert.equal(r.level, "advanced");
  assert.equal(r.reason, "Your squat, bench and deadlift are 1.88, 1.25 and 2.25 x bodyweight: typical for advanced.");
  // Lifts that disagree: the median decides and the reason says it's the lifts together.
  const mixed = G.suggestLevel({ bodyweightKg: 80, sex: "male" }, { "back-squat": 200, "bench-press": 60 });
  assert.equal(mixed.level, "intermediate");
  assert.equal(mixed.reason, "Your squat and bench are 2.5 and 0.75 x bodyweight: together, typical for intermediate.");
  assert.doesNotMatch(mixed.reason, /elite|beginner/);
});

test("training history caps a suggestion from maxes, and says so", () => {
  const strong = { "back-squat": 150, "bench-press": 100, deadlift: 180 };
  const lt1 = G.suggestLevel({ bodyweightKg: 80, sex: "male", trainingHistory: "lt1" }, strong);
  assert.equal(lt1.level, "intermediate");
  assert.equal(lt1.capped, true);
  assert.equal(lt1.fromMaxes, "advanced");
  assert.match(lt1.reason, /less than a year, so we suggest intermediate for now\.$/);
  const elite = { "back-squat": 200, "bench-press": 140, deadlift: 220 };
  assert.equal(G.suggestLevel({ bodyweightKg: 80, sex: "male", trainingHistory: "1to3" }, elite).level, "advanced");
  assert.equal(G.suggestLevel({ bodyweightKg: 80, sex: "male", trainingHistory: "3plus" }, elite).level, "elite");
  // History never raises a suggestion from maxes.
  const weak = G.suggestLevel({ bodyweightKg: 80, sex: "male", trainingHistory: "compete" }, { "back-squat": 80 });
  assert.equal(weak.level, "beginner");
  assert.equal(weak.reason, "Your squat is 1 x bodyweight: typical for beginner. You compete.");
});

test("history alone: no maxes, no bodyweight, or no sex given", () => {
  assert.deepEqual(G.suggestLevel({ bodyweightKg: 82, sex: "male", trainingHistory: "1to3" }, {}),
    { level: "intermediate", basis: "history", estimated: true, reason: "You've trained for 1-3 years. Your bodyweight is 82 kg." });
  const noSex = G.suggestLevel({ bodyweightKg: 82, sex: null, trainingHistory: "3plus" }, { "back-squat": 200 });
  assert.equal(noSex.level, "advanced");
  assert.equal(noSex.basis, "history");
  const noBw = G.suggestLevel({ bodyweightKg: null, trainingHistory: "lt1" }, { "back-squat": 150 });
  assert.equal(noBw.level, "beginner");
  assert.equal(noBw.needsBodyweight, true);
  assert.equal(G.suggestLevel({}, {}).level, "beginner");
  assert.equal(G.suggestLevel({ bodyweightKg: null }, { "back-squat": 150 }).needsBodyweight, true);
});
