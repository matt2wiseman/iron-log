// Intro to Lifting: the 8-week course (docs/spec/program-data/intro.json).
import test from "node:test";
import assert from "node:assert/strict";

const G = await import("../../js/gen/index.js");
const LB = await import("../../js/engine/logbook.js");
const { ensureProgram } = await import("../../js/programs.js");
const { syncGymSwaps } = await import("../../js/gym.js");

const SETS = ["standard", "cardio", "running"];
const START = "2027-01-04";   // a Monday
const LIB = G.defaultData().library, INTRO = G.defaultData().programs.intro;

function setup(set = "standard", { days = null, now = `${START}T09:00:00`, equipment = null } = {}) {
  let settings = G.defaultProgramSettings("intro", "beginner", { templateSet: set });
  if (days) settings = { ...settings, daysPerWeek: days, preferredWeekdays: G.suggestWeekdays("intro", "beginner", days, [], { templateSet: set, limit: 1 })[0] };
  const profile = { ...G.defaultProfile(), activeProgram: "intro", bodyweightKg: 72, equipment, programs: { intro: settings } };
  let state = G.newProgramState("intro", { now: new Date(now), weekdays: settings.preferredWeekdays });
  if (equipment) state = syncGymSwaps(state, profile, { at: new Date(now).toISOString() }).state;
  return { settings, profile, state };
}
const FIRST = { "back-squat": 30, "bench-press": 25, deadlift: 40, "strict-press": 20 };

// Log every planned set from `from` up to (not including) `until`.
// `reps(part, date)` may return the reps done, or null to skip the part.
function train(u, logs, from, until, reps = () => undefined) {
  for (let d = from; d < until; d = G.addDays(d, 1)) {
    const day = G.sessionsForDate(u.state, u.profile, undefined, logs, d);
    for (const x of day.sessions) for (const p of x.parts) {
      if (p.kind !== "lift" && p.kind !== "accessory") continue;
      const done = reps(p, d);
      if (done === null) continue;
      const rx = p.prescription, planned = Array.isArray(rx.reps) ? rx.reps[1] : rx.reps;
      const sets = Array.from({ length: rx.sets }, () => ({ reps: done ?? planned ?? 12, weight: rx.kg ?? FIRST[p.exercise] ?? 10 }));
      logs = LB.logSets({ logs }, LB.cardFor(day, x, p), sets, { now: new Date(`${d}T10:00:00`), date: d }).logs;
    }
  }
  return logs;
}
const parts = (u, logs, date) => G.sessionsForDate(u.state, u.profile, undefined, logs, date).sessions.flatMap((x) => x.parts);
const week = (n, day = 0) => G.addDays(START, (n - 1) * 7 + day);
const liftOf = (u, logs, date, exercise) => parts(u, logs, date).find((p) => p.exercise === exercise)?.prescription;
const pos = (u, logs, date) => G.positionAt(u.state, logs, date, { settings: u.settings });

test("every version and day count plans eight weeks that end in the four tests", () => {
  for (const set of SETS) {
    const { options } = G.validDayCounts("intro", "beginner", { templateSet: set });
    assert.ok(options.length >= 2, set);
    assert.equal(options.filter((o) => o.recommended).length, 1, set);
    for (const o of options) {
      const u = setup(set, { days: o.n }), tested = new Set();
      for (let w = 1; w <= 8; w++) for (let d = 0; d < 7; d++) for (const p of parts(u, [], week(w, d))) if (p.isTest) { assert.equal(w, 8); tested.add(p.exercise); }
      assert.deepEqual([...tested].sort(), ["back-squat", "bench-press", "deadlift", "strict-press"], `${set} ${o.n} days`);
    }
  }
});

test("each version includes only what it says", () => {
  const kinds = (set) => { const u = setup(set), out = new Set(); for (let d = 0; d < 7; d++) for (const p of parts(u, [], week(2, d))) out.add(p.kind); return out; };
  assert.ok(!kinds("standard").has("conditioning") && !kinds("standard").has("run"));
  assert.ok(kinds("cardio").has("conditioning") && !kinds("cardio").has("run"));
  assert.ok(kinds("running").has("conditioning") && kinds("running").has("run"));
});

test("dumbbells for two weeks, then the bar for 8s, then 5s", () => {
  const u = setup();
  assert.ok(!parts(u, [], week(1)).some((p) => p.exercise === "back-squat"));
  assert.ok(parts(u, [], week(2)).some((p) => p.exercise === "goblet-squat"));
  const w3 = liftOf(u, [], week(3), "back-squat");
  assert.deepEqual([w3.sets, w3.reps, w3.kg, w3.find], [3, 8, null, true]);
  assert.match(w3.style, /empty bar/);
  const logs = train(u, [], START, week(5));
  const w5 = liftOf(u, logs, week(5), "back-squat");
  assert.deepEqual([w5.sets, w5.reps], [3, 5]);
  assert.ok(w5.kg >= 40, `never lighter than a normal step from 37.5 (${w5.kg})`);
});

test("the weight goes up after a hit, stays after a miss and drops after two", () => {
  const u = setup();
  let logs = train(u, [], START, week(3, 1));
  assert.equal(liftOf(u, logs, week(3, 4), "back-squat").kg, 32.5);
  logs = train(u, logs, week(3, 1), week(3, 5), (p) => (p.exercise === "back-squat" ? 6 : undefined));
  const same = liftOf(u, logs, week(4), "back-squat");
  assert.deepEqual([same.kg, same.outcome], [32.5, "same"]);
  logs = train(u, logs, week(4), week(4, 1), (p) => (p.exercise === "back-squat" ? 6 : undefined));
  const down = liftOf(u, logs, week(4, 4), "back-squat");
  assert.deepEqual([down.kg, down.outcome], [27.5, "down"]);
});

test("a weight is never below an empty bar, and always loads with common plates", () => {
  const u = setup();
  let logs = train(u, [], START, week(8));
  for (const id of Object.keys(FIRST)) for (let w = 3; w <= 8; w++) for (const d of [0, 2, 4]) {
    const rx = liftOf(u, logs.filter((l) => l.planDate < week(w, d)), week(w, d), id);
    if (rx?.kg != null) assert.ok(rx.kg >= 20 && rx.kg % 2.5 === 0, `${id} ${rx.kg}`);
  }
});

test("old maxes don't set a course's weights", () => {
  const u = setup();
  u.state = { ...u.state, events: [...u.state.events, { type: "tmSet", at: `${START}T09:00:00.000Z`, exercise: "back-squat", kg: 180 }] };
  assert.equal(liftOf(u, [], week(3), "back-squat").kg, null);
});

test("after the tests, weeks 5 to 8 run again a little under the tested weight", () => {
  const u = setup();
  const logs = train(u, [], START, week(9));
  const p = pos(u, logs, week(9));
  assert.deepEqual([p.courseWeek, p.weekIndex, p.courseDone], [5, 4, true]);
  const tested = logs.find((l) => l.isTest && l.exercise === "back-squat").weight;
  const next = liftOf(u, logs, week(9), "back-squat").kg;
  assert.ok(next < tested && next >= tested * 0.85, `${next} after testing ${tested}`);
});

test("missing the tests is not finishing", () => {
  const u = setup();
  const logs = train(u, [], START, week(9), (p) => (p.isTest ? null : undefined));
  assert.ok(!pos(u, logs, week(9)).courseDone);
});

test("starting mid-week gives week 1 again in full from Monday", () => {
  const u = setup("running", { now: "2027-01-07T10:00:00" });
  assert.equal(pos(u, [], "2027-01-08").courseWeek, 1);
  assert.equal(pos(u, [], "2027-01-11").courseWeek, 1);
  assert.equal(pos(u, [], "2027-01-18").courseWeek, 2);
  assert.equal(pos(setup(), [], "2027-01-11").courseWeek, 2, "a Monday start doesn't repeat it");
});

test("the run plan builds from 1-minute runs to 20 minutes, and shows no paces", () => {
  const u = setup("running");
  const run = (w) => { for (let d = 0; d < 7; d++) { const p = parts(u, [], week(w, d)).find((x) => x.kind === "run"); if (p) return p.prescription; } return null; };
  assert.match(run(1).text, /1 min/);
  assert.match(run(8).text, /20 min/);
  for (let w = 1; w <= 8; w++) { assert.equal(run(w).noPace, true); assert.doesNotMatch(run(w).text, /\/km/); }
});

test("changing version keeps the week and weights, and picks a day count it has", () => {
  const u = setup("standard", { days: 2 });
  const logs = train(u, [], START, week(4));
  const now = new Date(`${week(4)}T09:00:00`);
  const r = G.applyPlanChange(u.state, u.profile, { type: "templateSet", templateSet: "running" }, { now, logs });
  const s = r.profile.programs.intro;
  assert.deepEqual([s.templateSet, s.daysPerWeek, s.preferredWeekdays.length], ["running", 3, 3]);
  const v = { state: r.state, profile: r.profile, settings: s };
  assert.equal(pos(v, logs, week(4)).courseWeek, 4);
  const before = liftOf(u, logs, week(4), "back-squat")?.kg;
  let after = null; for (let d = 0; d < 7 && after == null; d++) after = liftOf(v, logs, week(4, d), "back-squat")?.kg ?? null;
  assert.equal(after, before);
  // With something logged this week, the change waits for Monday.
  const mid = train(u, logs, week(4), week(4, 1));
  assert.equal(G.effectiveWeekFor({ type: "templateSet" }, { now, logs: mid, program: "intro" }), week(5));
});

test("moving on carries the weekdays, the tested weights and a stand-in for pull-ups", () => {
  const u = setup("running");
  const logs = train(u, [], START, week(9));
  const now = new Date(`${week(9)}T09:00:00`);
  const r = ensureProgram({ profile: u.profile, programStates: { intro: u.state } }, "hybrid", { now });
  assert.deepEqual(r.profile.programs.hybrid.preferredWeekdays, u.settings.preferredWeekdays);
  assert.equal(r.profile.programs.hybrid.tier, "beginner");
  const v = { profile: { ...r.profile, activeProgram: "hybrid" }, state: r.programStates.hybrid };
  const all = []; for (let d = 0; d < 7; d++) all.push(...parts(v, logs, week(9, d)));
  assert.ok(!all.some((p) => p.exercise === "weighted-pull-up"), "no weighted pull-ups on day one");
  const pull = all.find((p) => p.exercise === "lat-pulldown");
  assert.equal(pull.swapped.from, "weighted-pull-up");
  assert.ok(!/dead hang|chin/i.test(pull.prescription.style || ""), "and not the pull-up's cue");
  const tested = logs.find((l) => l.isTest && l.exercise === "bench-press").weight;
  const bench = all.find((p) => p.exercise === "bench-press").prescription.kg;
  assert.ok(bench > tested * 0.6 && bench < tested, `bench ${bench} after a ${tested} kg 5RM`);
});

test("other programs don't get the pull-up stand-in", () => {
  const profile = { ...G.defaultProfile(), activeProgram: "strength", programs: { strength: G.defaultProgramSettings("strength", "beginner") } };
  const r = ensureProgram({ profile, programStates: {} }, "hybrid", { now: new Date(`${START}T09:00:00`) });
  assert.deepEqual(r.programStates.hybrid.swaps, []);
});

test("a gym without weights gets reps to beat, not a weight to find", () => {
  const u = setup("standard", { equipment: ["band"] });
  const w3 = parts(u, [], week(3)).find((p) => p.lift === "bench");
  assert.equal(w3.exercise, "push-up");
  assert.equal(w3.prescription.loadMode, "bodyweight");
  assert.match(w3.prescription.text, /as many good reps as you can/);
  assert.doesNotMatch(w3.prescription.text, /weight/);
  const t = parts(u, [], week(8)).find((p) => p.lift === "bench" && p.isTest);
  assert.equal(t.prescription.text, "1 set of as many good reps as possible");
  // Nothing planned needs a barbell, in any program (Deadlift used to stay).
  for (const key of ["intro", "strength", "powerlifting"]) {
    const profile = { ...G.defaultProfile(), activeProgram: key, equipment: ["band"], programs: {} };
    const r = ensureProgram({ profile, programStates: {} }, key, { now: new Date(`${START}T09:00:00`), tier: "beginner" });
    for (let d = 0; d < 56; d++) for (const x of G.sessionsForDate(r.programStates[key], r.profile, undefined, [], G.addDays(START, d)).sessions)
      for (const p of x.parts) if (p.kind === "lift") assert.ok(G.hasEquipment(LIB.byId[p.exercise], G.expandEquipment(["band"])), `${key}: ${p.exercise}`);
  }
});

test("a swapped accessory loses the cue written for the original", () => {
  const u = setup();
  const own = parts(u, [], week(1)).find((p) => p.exercise === "goblet-squat");
  assert.match(own.prescription.style, /heels/);
  u.state = { ...u.state, swaps: [{ id: "s1", scope: "program", key: G.swapKey({ kind: "accessory", exercise: "goblet-squat" }, "program"), exercise: "leg-press", from: "goblet-squat", at: `${START}T09:00:00.000Z` }] };
  const p = parts(u, [], week(1)).find((x) => x.exercise === "leg-press");
  assert.ok(p, "swapped in");
  assert.equal(p.prescription.style, null);
});

test("every course phase, version and next program is defined", () => {
  const c = INTRO.course;
  for (let w = 1; w <= c.weeks; w++) assert.ok(G.coursePhase(INTRO, w)?.label, `week ${w}`);
  for (const set of SETS) for (const key of c.next[set]) assert.ok(G.defaultData().programs[key], `${set} -> ${key}`);
  for (const list of Object.values(c.handover)) for (const id of list) assert.ok(LIB.byId[id], id);
});

// ---------- Setup and storage ----------
const { repairData } = await import("../../js/store.js");
const { buildPlan, dayCounts, layoutPreview } = await import("../../js/ui/onboarding.js");

test("damaged course settings are repaired to a version and day count it has", () => {
  const good = G.defaultProgramSettings("intro", "beginner", { templateSet: "running" });
  const fix = (intro) => repairData({ profile: { schema: 2, activeProgram: "intro", programs: { intro } } }, { now: new Date(`${START}T09:00:00`) }).data.profile.programs.intro;
  assert.deepEqual(fix(good), good, "good settings are left alone");
  const bad = fix({ ...good, tier: "elite", blockWeeks: 5, course: undefined, templateSet: "swimming" });
  assert.deepEqual([bad.tier, bad.blockWeeks, bad.course, bad.templateSet], ["beginner", 8, true, "standard"]);
  assert.ok(bad.daysPerWeek <= 3 && bad.preferredWeekdays.length === bad.daysPerWeek);
  const days = fix({ ...good, daysPerWeek: 2 });
  assert.deepEqual([days.templateSet, days.daysPerWeek], ["running", good.daysPerWeek], "2 days isn't in the running version");
  assert.equal(fix({ ...good, preferredWeekdays: [1] }).preferredWeekdays.length, good.daysPerWeek);
});

test("setup builds each version of the course", () => {
  for (const introMode of SETS) {
    const d = { program: "intro", introMode, bodyweight: "70", sex: null, preset: "full" };
    const counts = dayCounts(d);
    d.days = counts.options.find((o) => o.recommended).n;
    const plan = buildPlan(d);
    assert.deepEqual([plan.key, plan.settings.templateSet, plan.settings.blockWeeks, plan.settings.course], ["intro", introMode, 8, true]);
    assert.equal(plan.settings.preferredWeekdays.length, d.days);
    assert.equal(plan.profile.runGoal, null, "no run goal invented for a new runner");
    d.weekdays = plan.settings.preferredWeekdays;
    assert.ok(layoutPreview(d).text.includes("Squat + bench"));
  }
});
