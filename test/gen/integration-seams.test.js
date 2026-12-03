// Small engine changes made for the app integration: same-day ordering in the
// training-max fold, a same-day time trial counting for paces, the TM context
// export, and the template bout (AM/PM) on each session.
process.env.TZ = "Europe/London";

import test from "node:test";
import assert from "node:assert/strict";

const G = await import("../../js/gen/index.js");

test("a max typed in after a same-day test wins; one typed before it loses", () => {
  const test1 = { id: "t", date: "2026-12-03T09:00:00.000Z", exercise: "back-squat", isTest: true, role: "test", setDetails: [{ reps: 1, weight: 150 }] };
  const seed = (at, kg) => ({ type: "tmSet", at, exercise: "back-squat", kg, source: "user" });
  const after = G.trainingMaxes({ events: [seed("2026-12-03T10:00:00.000Z", 145)] }, [test1], "2026-12-03");
  assert.equal(after["back-squat"].kg, 145);
  // A single logged with no RPE is the prescribed single at RPE 9 (audit S2): 150 / pct(1 + 1).
  const before = G.trainingMaxes({ events: [seed("2026-12-03T08:00:00.000Z", 145)] }, [test1], "2026-12-03");
  assert.equal(before["back-squat"].kg, 157.1);
  // A log stored with a bare date has no time: seeds stay first on that day.
  const bare = G.trainingMaxes({ events: [seed("2026-12-03T10:00:00.000Z", 145)] }, [{ ...test1, date: "2026-12-03" }], "2026-12-03");
  assert.equal(bare["back-squat"].kg, 157.1);
});

test("a time trial logged today counts for today's paces", () => {
  const tt = { id: "r", type: "run", isTest: true, date: "2026-12-03T08:00:00.000Z", km: 5, sec: 1260 };
  assert.equal(G.latestTimeTrial([tt], "2026-12-03")?.id, "r");
  assert.equal(G.latestTimeTrial([tt], "2026-12-02"), null);
});

test("tmCtxFor marks Olympic and weighted-calisthenics maxes as tests-only", () => {
  const ctx = G.tmCtxFor(G.defaultData().programs.hybrid);
  const any = Object.values(G.defaultData().programs.hybrid.blocks).find((b) => b.model === "percent" && b.exercise);
  if (any) assert.equal(ctx(any.exercise)?.testsOnly, true);
  assert.equal(ctx("not-an-exercise"), null);
});

test("sessions carry their template bout so Today can split AM and PM", () => {
  const D = G.defaultData();
  // Find a template with two visits on one day (double sessions).
  let found = null;
  for (const [key, p] of Object.entries(D.programs)) {
    for (const [tier, t] of Object.entries(p.tiers)) {
      for (const [days, id] of Object.entries(t.templates || {})) {
        const tpl = p.templates[id];
        const pm = tpl?.entries.find((e) => (e.visit ?? 1) === 2);
        if (pm && !found) found = { key, tier, days: +days, day: pm.day };
      }
    }
  }
  assert.ok(found, "some program has a PM session");
  const s = G.defaultProgramSettings(found.key, found.tier);
  s.daysPerWeek = found.days;
  const tpl = D.programs[found.key].templates[D.programs[found.key].tiers[found.tier].templates[found.days]];
  s.preferredWeekdays = [...new Set(tpl.entries.map((e) => e.day))].sort((a, b) => a - b);
  const profile = { ...G.defaultProfile(), activeProgram: found.key, programs: { [found.key]: s } };
  const state = G.newProgramState(found.key, { now: new Date(2026, 10, 30, 9) });
  // Look through the week for a day with two bouts.
  let seen = false;
  for (let d = 0; d < 7; d++) {
    const day = G.sessionsForDate(state, profile, null, [], G.addDays("2026-11-30", d));
    for (const x of day.sessions) assert.ok(x.boutVisit === 1 || x.boutVisit === 2, `bout of ${x.entryKey}`);
    if (new Set(day.sessions.map((x) => x.boutVisit)).size > 1) seen = true;
  }
  assert.ok(seen, `${found.key} ${found.tier} ${found.days} days has an AM and a PM bout on one day`);
});
