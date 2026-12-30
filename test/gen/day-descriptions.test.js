// One line per program x level x day count, from the template's sessions
// (onboarding step 4 and the Program days sheet).
import test from "node:test";
import assert from "node:assert/strict";

const G = await import("../../js/gen/index.js");
const D = G.defaultData();
const TIERS = ["beginner", "intermediate", "advanced", "elite"];
// Every program at every level it has, and every version of a course.
const PLANS = Object.keys(D.programs).flatMap((key) => TIERS.filter((t) => D.programs[key].tiers[t]).flatMap((t) =>
  [undefined, ...(D.programs[key].course ? Object.keys(D.programs[key].templateSets) : [])].map((set) => [key, t, set])));

test("every offered day count has its own line, built from the template", () => {
  let n = 0;
  for (const [key, tier, templateSet] of PLANS) {
    const dc = G.validDayCounts(key, tier, { templateSet });
    for (const o of dc.options) {
      const line = G.describeDays(key, tier, o.n, { templateSet });
      assert.equal(o.description, line, `${key} ${tier} ${o.n}`);
      assert.match(line, new RegExp(`^${o.n} days: \\d+ [a-zA-Z ]+(, \\d+ [a-zA-Z ]+)*$`), line);
      assert.doesNotMatch(line, /undefined|NaN|null/);
      // The counts add up to the sessions in the template (a session can add two items).
      const tpl = D.programs[key].templates[(templateSet ? D.programs[key].templateSets[templateSet] : D.programs[key].tiers[tier]).templates[o.n]];
      const items = tpl.entries.reduce((a, e) => a + G.sessionItems(D.programs[key], e.session).length, 0);
      const sum = [...line.split(": ")[1].matchAll(/(\d+) [a-zA-Z]/g)].reduce((a, m) => a + Number(m[1]), 0);
      assert.equal(sum, items, line);
      n++;
    }
  }
  assert.ok(n >= 60, `${n} lines`);
});

test("the lines say what the week holds", () => {
  assert.equal(G.describeDays("strength", "intermediate", 4), "4 days: 2 lower, 2 upper");
  assert.equal(G.describeDays("powerlifting", "intermediate", 3), "3 days: 2 lower, 1 upper");
  assert.equal(G.describeDays("hybrid", "intermediate", 5), "5 days: 2 lower, 2 upper, 3 runs");
  assert.equal(G.describeDays("hyrox", "intermediate", 4), "4 days: 2 lower, 2 runs, 1 compromised run, 1 station session");
  assert.equal(G.describeDays("crossfit", "beginner", 3), "3 days: 2 lower, 1 upper, 3 metcons");
  assert.equal(G.describeDays("crossfitClass", "intermediate", 6, { templateSet: "classic" }), "6 days: 2 lower, 2 upper, 1 Olympic, 1 metcon");
  assert.equal(G.describeDays("powerlifting", "beginner", 7), null);
});

test("lines differ between day counts of the same plan", () => {
  for (const [key, tier, templateSet] of PLANS) {
    const lines = G.validDayCounts(key, tier, { templateSet }).options.map((o) => o.description.replace(/^\d+ days: /, ""));
    // Two counts may share a mix (e.g. a PM session added); the count itself still differs.
    assert.equal(new Set(G.validDayCounts(key, tier, { templateSet }).options.map((o) => o.description)).size, lines.length);
  }
});
