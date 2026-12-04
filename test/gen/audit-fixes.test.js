// Regression tests for docs/qa/programming-audit.md: one test (or more) per
// finding, named by its id.
process.env.TZ = "Europe/London";

import test from "node:test";
import assert from "node:assert/strict";

const G = await import("../../js/gen/index.js");
const D = G.defaultData();
const { weekCtx } = await import("../../js/gen/prescribe.js");
const { candidateId } = await import("../../js/gen/sessions.js");

const START = "2027-01-04"; // a Monday
const AT = `${START}T08:00:00.000Z`;
const MALE_TMS = { "back-squat": 160, "bench-press": 115, deadlift: 200, "strict-press": 70 };

// Program state + profile for one program, as the audit harness built them.
function setup(program, tier, { days = null, L = null, tms = MALE_TMS, sex = "male", bw = 85, runGoal = null, hyrox = null } = {}) {
  const settings = G.defaultProgramSettings(program, tier, { sex });
  if (days) {
    settings.daysPerWeek = days;
    const tpl = D.programs[program].templates[D.programs[program].tiers[settings.tier].templates[days]];
    settings.preferredWeekdays = [...new Set(tpl.entries.map((e) => e.day))].sort((a, b) => a - b);
  }
  if (L) settings.blockWeeks = L;
  if (hyrox) settings.hyrox = { ...settings.hyrox, ...hyrox };
  const profile = { ...G.defaultProfile(), bodyweightKg: bw, sex, activeProgram: program, programs: { [program]: settings }, runGoal };
  const state = G.newProgramState(program, { now: AT, tms });
  return { settings, profile, state };
}
const daysOf = (weekIdx) => Array.from({ length: 7 }, (_, d) => G.addDays(G.addWeeks(START, weekIdx), d));
const partsOn = (cfg, logs, date) => G.sessionsForDate(cfg.state, cfg.profile, null, logs, date).sessions.flatMap((s) => s.parts.map((p) => ({ ...p, date })));
const weekParts = (cfg, logs, w) => daysOf(w).flatMap((d) => partsOn(cfg, logs, d));
// Log every lift part of a week exactly as prescribed.
function logWeek(cfg, logs, w, { program, fail = () => false } = {}) {
  for (const p of weekParts(cfg, logs, w)) {
    const rx = p.prescription;
    if (p.kind !== "lift" || p.isTest || rx.kg == null) continue;
    const reps = Array.isArray(rx.reps) ? rx.reps[0] : rx.reps;
    const sets = Array.from({ length: rx.sets }, (_, i) => ({ weight: rx.kg, reps: fail(p) && i === rx.sets - 1 ? reps - 2 : reps }));
    logs.push({ id: `l${logs.length}`, date: p.date, programKey: program, type: "strength", lift: p.lift, slot: p.lift, exercise: p.exercise, role: p.role, weekType: rx.deload ? "D" : undefined, setDetails: sets });
  }
}

test("S1: the beginner volume (T2) track has its own weight, not the heavy day's", () => {
  const cfg = setup("powerlifting", "beginner", { days: 3, L: 6 });
  const logs = [];
  for (let w = 0; w < 4; w++) logWeek(cfg, logs, w, { program: "powerlifting" });
  for (const p of weekParts(cfg, logs, 3)) {
    if (p.lift !== "squat" || p.kind !== "lift") continue;
    if (p.role === "volume") assert.ok(p.prescription.kg <= 0.75 * 160, `volume squat ${p.prescription.text} stays near TM x pct(13)`);
  }
  const heavy = weekParts(cfg, logs, 3).find((p) => p.lift === "squat" && p.role === "heavy").prescription.kg;
  const vol = weekParts(cfg, logs, 3).find((p) => p.lift === "squat" && p.role === "volume").prescription.kg;
  assert.ok(vol < heavy * 0.9, `volume ${vol} well under heavy ${heavy}`);
});

test("S1: with no max, the volume track starts from the heavy track's weight (about x0.8)", () => {
  const cfg = setup("powerlifting", "beginner", { days: 3, L: 6, tms: {} });
  const logs = [{ id: "h1", date: START, programKey: "powerlifting", type: "strength", lift: "squat", exercise: "back-squat", role: "heavy", setDetails: [{ weight: 100, reps: 5 }, { weight: 100, reps: 5 }, { weight: 100, reps: 5 }] }];
  const vol = partsOn(cfg, logs, G.addDays(START, 4)).find((p) => p.lift === "squat" && p.role === "volume");
  assert.ok(vol.prescription.kg >= 80 && vol.prescription.kg <= 90, `${vol.prescription.text}: 100 x pct(10 + 3) / pct(5 + 3) = 87.4`);
  assert.ok(!vol.prescription.find);
});

test("S2: a test far from the max waits for confirmation; the log still ends the block", () => {
  const state = { events: [{ type: "tmSet", at: AT, exercise: "back-squat", kg: 160, source: "user" }] };
  const log = (weight, extra = {}) => ({ id: "t", date: "2027-01-06", exercise: "back-squat", isTest: true, role: "test", testProtocol: "e1rmTopSingle", setDetails: [{ weight, reps: 1, rir: 1 }], ...extra });
  const typo = G.trainingMaxes(state, [log(1500)], "2027-01-10")["back-squat"];
  assert.equal(typo.kg, 160, "1500 for 150 does not set the max");
  assert.equal(typo.pendingConfirm.logId, "t");
  assert.equal(typo.pendingConfirm.kg, 1570.7);
  assert.equal(typo.pendingConfirm.pct, 882);
  assert.equal(G.trainingMaxes(state, [log(1500, { tmConfirmed: true })], "2027-01-10")["back-squat"].kg, 1570.7, "Use it sets it");
  const bad = G.trainingMaxes(state, [log(130, { setDetails: [{ weight: 130, reps: 1, rir: 0 }] })], "2027-01-10")["back-squat"];
  assert.equal(bad.kg, 160, "a bad day (-19%) asks first");
  assert.equal(bad.pendingConfirm.pct, -19);
  const ok = G.trainingMaxes(state, [log(160)], "2027-01-10")["back-squat"];
  assert.equal(ok.kg, 167.5, "+5% needs no confirmation");
  assert.equal(ok.pendingConfirm, undefined);
  // The block position still moves on: the log is saved either way.
  const cfg = setup("powerlifting", "intermediate", { days: 4, L: 4 });
  const xDay = daysOf(3).find((d) => partsOn(cfg, [], d).some((p) => p.isTest && p.lift === "squat"));
  const t = { ...log(1500), date: xDay, programKey: "powerlifting", lift: "squat", slot: "squat" };
  assert.equal(G.sessionsForDate(cfg.state, cfg.profile, null, [t], G.addWeeks(START, 4)).weekIndex, 0);
});

test("S2: a single logged with no RPE reads as the prescribed RPE 9, an AMRAP as RIR 0", () => {
  const state = { events: [{ type: "tmSet", at: AT, exercise: "back-squat", kg: 160, source: "user" }] };
  const single = { id: "s", date: "2027-01-06", exercise: "back-squat", isTest: true, testProtocol: "e1rmTopSingle", setDetails: [{ weight: 150, reps: 1 }] };
  assert.equal(G.trainingMaxes(state, [single], "2027-01-10")["back-squat"].kg, 157.1);
  const amrap = { ...single, testProtocol: "amrap", setDetails: [{ weight: 130, reps: 5 }] };
  assert.equal(G.trainingMaxes(state, [amrap], "2027-01-10")["back-squat"].kg, Math.round(130 / G.loadPct(5, 0) * 10) / 10);
});

test("S2: weights over 500 kg are rejected where sets are typed", async () => {
  const { checkWeight, readSets } = await import("../../js/engine/inputs.js");
  assert.ok(checkWeight("1500").error);
  assert.equal(checkWeight("500").value, 500);
  assert.equal(readSets([{ reps: "1", weight: "1500" }]).errors.length, 1);
});

test("S2: Use it marks the test log; editing the numbers asks again", async () => {
  const LB = await import("../../js/engine/logbook.js");
  const logs = [{ id: "t", isTest: true, date: AT, exercise: "back-squat", setDetails: [{ weight: 1500, reps: 1 }] }, { id: "x", date: AT }];
  const ok = LB.confirmTestMax({ logs, journal: [] }, "t");
  assert.equal(ok.logs[0].tmConfirmed, true);
  assert.equal(ok.logs[1], logs[1]);
  assert.equal(LB.confirmTestMax({ logs, journal: [] }, "x"), null, "only test logs");
  const card = { kind: "lift", exercise: "back-squat", isTest: true, sets: 1, reps: 1 };
  const edited = LB.updateSetLog({ logs: ok.logs, journal: [] }, "t", card, [{ weight: 150, reps: 1 }], { now: new Date(AT) });
  assert.equal(edited.logs[0].tmConfirmed, undefined);
});

test("S3: Hyrox wall balls use the division's ball and target; station loads are not rounded", () => {
  const wallBalls = (sex, division) => {
    const cfg = setup("hyrox", "elite", { days: 7, L: 8, sex, hyrox: division ? { division } : null });
    return [0, 1, 2].flatMap((w) => weekParts(cfg, [], w)).filter((p) => /Wall Ball/.test(p.prescription.text ?? "")).map((p) => p.prescription.text);
  };
  const men = wallBalls("male", "menOpen");
  assert.ok(men.length);
  for (const txt of men) { assert.match(txt, /@ 6kg/); assert.doesNotMatch(txt, /10kg|4kg m/); }
  assert.ok(men.some((txt) => /6kg to 3 m/.test(txt)), men.join(" | "));
  const women = wallBalls("female", "womenOpen");
  assert.ok(women.every((txt) => /@ 4kg/.test(txt)) && women.some((txt) => /4kg to 2\.7 m/.test(txt)), women.join(" | "));
  assert.ok(wallBalls("male", "menPro").every((txt) => /@ 9kg/.test(txt)));
  // Sled at 100% is the rulebook load (152 kg), not rounded to 150.
  const cfg = setup("hyrox", "intermediate", { days: 4, L: 6, hyrox: { division: "menOpen" } });
  const sled = weekParts(cfg, [], 2).find((p) => /Sled Push/.test(p.prescription.text ?? ""));
  assert.match(sled.prescription.text, /@ 152kg/);
});

test("C3: CrossFit barbell loads step by 2.5 kg; wall balls are the real 9 kg ball", () => {
  const cfg = setup("crossfit", "intermediate", { days: 5, L: 8 });
  const texts = [0, 1, 2, 3, 4, 5].flatMap((w) => weekParts(cfg, [], w)).filter((p) => p.kind === "conditioning").map((p) => p.prescription.text);
  for (const txt of texts) for (const m of txt.matchAll(/(Thruster|Power Clean|Deadlift) @ ([\d.]+)kg/g)) assert.equal(+m[2] % 2.5, 0, txt);
  assert.ok(texts.some((txt) => /Wall Ball @ 9kg/.test(txt)), "intermediate men's wall ball");
  assert.ok(!texts.some((txt) => /Wall Ball @ 10kg/.test(txt)));
});

test("S4: Hyrox race week is placed by days to the race; nothing hard in the last 48 h", () => {
  const race = "2027-02-13"; // a Saturday, 6 weeks out
  const cfg = setup("hyrox", "intermediate", { days: 4, L: 6, hyrox: { raceDate: race } });
  const day = (d) => G.sessionsForDate(cfg.state, cfg.profile, null, [], G.addDays(race, d));
  const texts = [];
  for (let d = -5; d <= 1; d++) {
    const r = day(d);
    assert.equal(r.weekType, "R");
    const parts = r.sessions.flatMap((s) => s.parts);
    assert.ok(parts.every((p) => p.kind !== "lift"), `no lifts on ${r.date}`);
    texts.push(...parts.map((p) => p.prescription.text));
  }
  assert.equal(new Set(texts).size, texts.length, "each day has its own text");
  assert.ok(texts.every((t) => !/day 1 - /.test(t)), "the whole-week paragraph is gone");
  assert.match(day(-5).sessions[0].parts[0].prescription.text, /30 min easy .*4 x 1 min/);
  assert.match(day(-3).sessions[0].parts[0].prescription.text, /20 Wall Balls @ 6kg and 2 x 12.5 m Sled Push @ 152kg/);
  assert.ok(day(-2).rest, "48 h out: rest");
  assert.match(day(-1).sessions[0].parts[0].prescription.text, /^Rest, or 15 min easy/);
  assert.equal(day(0).sessions[0].label, "Race day");
  assert.equal(day(1).sessions[0].label, "Recovery");
  assert.equal(day(2).weekType, "W", "the next block starts the Monday after");
});

test("S4: a race early in the week clears the weekend before it", () => {
  const race = "2027-02-16"; // a Tuesday
  const cfg = setup("hyrox", "elite", { days: 7, L: 6, hyrox: { raceDate: race } });
  for (const d of [-2, -1]) {
    const r = G.sessionsForDate(cfg.state, cfg.profile, null, [], G.addDays(race, d));
    const parts = r.sessions.flatMap((s) => s.parts);
    assert.ok(parts.every((p) => p.kind !== "lift" && !/race pace|threshold|Sled|Wall Ball/i.test(p.prescription.text.replace(/^Rest, or 15 min easy.*$/, ""))), `${r.date}: ${parts.map((p) => p.prescription.text)}`);
  }
  const touch = G.sessionsForDate(cfg.state, cfg.profile, null, [], G.addDays(race, -3));
  assert.match(touch.sessions[0].parts[0].prescription.text, /Wall Balls @ 6kg/);
});

// Beginner LP logs for one track: [weight, reps per set] per session, 2-3 days apart.
const lpLogs = (exercise, sessions, { role = "heavy", from = START } = {}) => sessions.map(([w, reps], i) =>
  ({ id: `${exercise}${i}`, date: G.addDays(from, i * 3), exercise, role, setDetails: reps.map((r) => ({ weight: w, reps: r })) }));

test("P3: barbell squat, deadlift and hip thrust load in 2.5 kg steps", () => {
  const lib = D.library.byId;
  for (const id of ["back-squat", "deadlift", "hip-thrust", "sumo-deadlift", "pause-back-squat"]) assert.equal(lib[id].increment, 2.5, id);
  assert.equal(lib["snatch"]?.increment ?? 1, 1, "snatches keep 1 kg");
  const cfg = setup("powerlifting", "beginner", { days: 3, L: 6, tms: { "back-squat": 100 }, sex: "female" });
  const sq = weekParts(cfg, [], 0).find((p) => p.lift === "squat" && p.role === "heavy");
  assert.equal(sq.prescription.kg, 77.5, "100 x pct(5 + 3) = 81 rounds down to 77.5, not 75");
  const adv = setup("powerlifting", "advanced", { days: 4, L: 8 });
  const top = (w) => weekParts(adv, [], w).find((p) => p.lift === "squat" && p.role === "heavy").prescription.top.kg;
  assert.notEqual(top(0), top(1), "RIR 3 and RIR 2 top sets are different weights");
});

test("P2: after the first miss, beginner LP keeps climbing by the smaller increment", () => {
  const block = D.programs.powerlifting.blocks.linearT1;
  const next = (s) => G.nextLoad("back-squat", lpLogs("back-squat", s), { block, lift: "squat" });
  assert.equal(next([[100, [5, 5, 5]]]).weight, 105);
  assert.equal(next([[100, [5, 5, 5]], [105, [5, 5, 4]]]).weight, 105, "miss 1: repeat");
  assert.equal(next([[100, [5, 5, 5]], [105, [5, 5, 4]], [105, [5, 5, 5]]]).weight, 107.5, "then +2.5, not stuck at 105");
  assert.equal(next([[100, [5, 5, 5]], [105, [5, 5, 4]], [105, [5, 5, 5]], [107.5, [5, 5, 5]]]).weight, 110);
  // Bench "later" increment is 1.25 kg (research B1): 61.25, not stuck at 60.
  const bench = G.nextLoad("bench-press", lpLogs("bench-press", [[60, [5, 5, 4]], [60, [5, 5, 5]]]), { block, lift: "bench" });
  assert.equal(bench.weight, 61.25);
});

test("P2: two misses on the final stage give an AMRAP retest, then a reset to 90%", () => {
  const block = D.programs.powerlifting.blocks.linearT1;
  const s = [[100, [5, 5, 4]], [100, [5, 5, 4]], [107.5, [3, 3, 3, 2]], [107.5, [3, 3, 3, 2]], [112.5, [2, 2, 2, 2, 2, 1]], [112.5, [2, 2, 2, 2, 2, 1]]];
  const cfg = setup("powerlifting", "beginner", { days: 3, L: 6, tms: {} });
  const logs = lpLogs("back-squat", s);
  const day = G.addDays(START, 21);
  const sq = partsOn(cfg, logs, day).find((p) => p.lift === "squat" && p.role === "heavy");
  assert.equal(sq.prescription.retest, true);
  assert.equal(sq.prescription.sets, 1);
  assert.match(sq.prescription.text, /^Retest: 1 set of as many good reps as possible @ 112.5kg/);
  assert.ok(!sq.isTest, "a retest is training, not the block test");
  const after = G.nextLoad("back-squat", [...logs, { id: "r", date: day, exercise: "back-squat", role: "heavy", setDetails: [{ weight: 112.5, reps: 4 }] }], { block, lift: "squat" });
  const e1 = 112.5 / G.loadPct(4, 0);
  assert.equal(after.weight, Math.floor(0.9 * e1 * G.loadPct(5, 3) / 2.5) * 2.5);
  assert.equal(after.outcome, "down");
});

test("P2: an easy early session (last set +5 reps) adds two increments; deadlift uses its own stages", () => {
  const block = D.programs.powerlifting.blocks.linearT1;
  assert.equal(G.nextLoad("back-squat", lpLogs("back-squat", [[60, [5, 5, 10]]]), { block, lift: "squat" }).weight, 70);
  const late = lpLogs("back-squat", [[60, [5, 5, 5]], [65, [5, 5, 10]]], { from: START }).map((l, i) => (i ? { ...l, date: G.addDays(START, 28) } : l));
  assert.equal(G.nextLoad("back-squat", late, { block, lift: "squat" }).weight, 70, "after 3 weeks: one increment");
  const cfg = setup("powerlifting", "beginner", { days: 3, L: 6 });
  const dl = weekParts(cfg, [], 0).find((p) => p.lift === "deadlift" && p.role === "heavy");
  assert.equal(dl.prescription.sets, 2, "deadlift LP is 2 x 5 (lp.liftOverrides)");
});

test("P1: a test done exactly as shown keeps the max, in every program", () => {
  const tms = { ...MALE_TMS, "front-squat": 135, "power-clean": 100, "push-press": 85, "romanian-deadlift": 150, "trap-bar-deadlift": 210 };
  let checked = 0;
  for (const program of ["powerlifting", "strength", "crossfit", "hyrox", "hybrid", "crossfitClass"]) {
    for (const tier of ["intermediate", "advanced"]) {
      const cfg = setup(program, tier, { tms });
      const L = cfg.settings.blockWeeks;
      const tests = [];
      for (let w = 0; w < L && !tests.length; w++) tests.push(...weekParts(cfg, [], w).filter((p) => p.isTest && p.kind === "lift" && p.prescription.kg > 0 && p.prescription.loadMode !== "addedLoad"));
      const logs = tests.map((p, i) => ({ id: `t${i}`, date: p.date, programKey: program, exercise: p.exercise, isTest: true, role: "test", testProtocol: p.prescription.testProtocol,
        setDetails: [{ weight: p.prescription.kg, reps: p.prescription.testProtocol === "amrap" ? 5 : p.prescription.reps }] })).filter((l) => l.testProtocol !== "amrap");
      const after = G.trainingMaxes(cfg.state, logs, G.addWeeks(START, L + 1));
      for (const l of logs) {
        if (!(l.exercise in tms)) continue;   // an estimated max (M2) becomes a real one
        assert.equal(after[l.exercise].kg, tms[l.exercise], `${program} ${tier} ${l.exercise} ${l.testProtocol} @ ${l.setDetails[0].weight}`);
        checked++;
      }
    }
  }
  assert.ok(checked >= 10, `${checked} tests checked`);
  // Beating the target still raises it; missing it still lowers it.
  const state = { events: [{ type: "tmSet", at: AT, exercise: "back-squat", kg: 160, source: "user" }] };
  const one = (weight) => G.trainingMaxes(state, [{ id: "t", date: "2027-01-06", exercise: "back-squat", isTest: true, testProtocol: "e1rmTopSingle", setDetails: [{ weight, reps: 1 }] }], "2027-01-10")["back-squat"].kg;
  assert.equal(one(152.5), 160, "160 x 95.5% = 152.8, shown as 152.5");
  assert.ok(one(157.5) > 160);
  assert.ok(one(147.5) < 160);
});

test("P1: the shown single is rounded to the nearest plate step and says to go up if it moves fast", () => {
  const cfg = setup("powerlifting", "intermediate", { days: 4, L: 8 });
  const t = weekParts(cfg, [], 7).find((p) => p.isTest && p.lift === "squat");
  assert.equal(t.prescription.kg, 152.5);
  assert.match(t.prescription.text, /about 152.5kg \(go heavier if it moves fast\)/);
});

test("P4: the taper cuts volume and sets the top single from block.taper", () => {
  const sq = (cfg, w) => weekParts(cfg, [], w).find((p) => p.lift === "squat" && p.role === "heavy" && p.kind === "lift").prescription;
  const adv = setup("powerlifting", "advanced", { days: 4, L: 8 });
  const w6 = sq(adv, 5), t = sq(adv, 6);
  assert.equal(t.taper, true);
  assert.equal(t.top.rir, 2, "single at RPE 8");
  assert.ok(t.backoff.sets < w6.backoff.sets, `${t.text} vs ${w6.text}`);
  assert.notEqual(t.text, w6.text);
  const elite = setup("powerlifting", "elite", { days: 4, L: 10 });
  assert.deepEqual([sq(elite, 7).top.rir, sq(elite, 8).top.rir], [1.5, 2.5], "elite TT: RPE 8.5, then the RPE 7.5 opener");
  assert.ok(sq(elite, 8).top.kg < sq(elite, 7).top.kg);
});

test("P5: the intermediate peak is a single at RPE 8 then doubles, different each week", () => {
  const cfg = setup("powerlifting", "intermediate", { days: 4, L: 8 });
  const heavy = (w) => weekParts(cfg, [], w).find((p) => p.lift === "squat" && p.role === "heavy").prescription;
  const [a, b] = [heavy(5), heavy(6)];
  assert.equal(a.top.reps, 1);
  assert.deepEqual([a.backoff.sets, a.backoff.reps, a.backoff.rir], [4, 2, 2.5]);
  assert.equal(b.backoff.rir, 1.5);
  assert.ok(b.backoff.kg > a.backoff.kg);
  assert.ok(Math.abs(a.backoff.kg - 160 * G.loadPct(2, 2.5)) <= 2.5, `${a.backoff.kg} ~ 89%`);
  for (const p of weekParts(cfg, [], 5)) if (p.role === "medium") assert.ok(p.prescription.reps >= 2, `medium ${p.name}: ${p.prescription.text}`);
});

test("S7: a deload is never heavier than the build week before it", () => {
  for (const [program, tier, days, L] of [["hybrid", "intermediate", 4, 8], ["powerlifting", "advanced", 4, 8], ["strength", "intermediate", 4, 8], ["crossfit", "advanced", 5, 8], ["hyrox", "advanced", 5, 8], ["hybrid", "advanced", 5, 12]]) {
    const cfg = setup(program, tier, { days, L, tms: { ...MALE_TMS, "front-squat": 135 } });
    let prev = null;
    for (let w = 0; w < L; w++) {
      const parts = weekParts(cfg, [], w).filter((p) => p.kind === "lift" && p.prescription.kg != null);
      if (prev && parts.some((p) => p.prescription.deload)) {
        for (const p of parts) {
          const before = prev.find((q) => q.slotId === p.slotId && q.date === G.addDays(p.date, -7));
          if (!before) continue;
          const kgB = before.prescription.backoff?.kg ?? before.prescription.kg;
          assert.ok(p.prescription.kg <= kgB, `${program} ${tier} wk${w + 1} ${p.name}: ${p.prescription.text} vs ${before.prescription.text}`);
          assert.ok(p.prescription.rir == null || before.prescription.rir == null || p.prescription.rir >= (before.prescription.backoff?.rir ?? before.prescription.rir));
        }
      }
      prev = parts;
    }
  }
  const cfg = setup("powerlifting", "intermediate", { days: 4, L: 8 });
  const d = weekParts(cfg, [], 3).find((p) => p.lift === "squat" && p.role === "heavy").prescription;
  const w3 = weekParts(cfg, [], 2).find((p) => p.lift === "squat" && p.role === "heavy").prescription;
  assert.equal(d.sets, Math.round(w3.sets * 0.5), "about half the sets");
});

// Log LP weeks like the app's cards: the week type on every log.
function logWeekUi(cfg, logs, w, program) {
  for (const p of weekParts(cfg, logs, w)) {
    const rx = p.prescription;
    if (p.kind !== "lift" || p.isTest || rx.kg == null) continue;
    const day = G.sessionsForDate(cfg.state, cfg.profile, null, logs, p.date);
    logs.push({ id: `l${logs.length}`, date: p.date, programKey: program, type: "strength", lift: p.lift, exercise: p.exercise, role: p.role,
      weekType: rx.deload ? "D" : rx.taper ? "T" : day.weekType, setDetails: Array.from({ length: rx.sets }, () => ({ weight: rx.kg, reps: rx.reps })) });
  }
}

test("S5: the beginner AMRAP test is the current LP weight plus one increment", () => {
  const cfg = setup("powerlifting", "beginner", { days: 3, L: 6, tms: { "back-squat": 100, "bench-press": 60, deadlift: 125 }, sex: "female" });
  const logs = [];
  for (let w = 0; w < 5; w++) logWeekUi(cfg, logs, w, "powerlifting");
  const lastSq = logs.filter((l) => l.exercise === "back-squat" && l.role === "heavy").pop().setDetails[0].weight;
  const t = weekParts(cfg, logs, 5).find((p) => p.isTest && p.lift === "squat");
  assert.equal(t.prescription.testProtocol, "amrap");
  assert.equal(t.prescription.kg, lastSq + 5, `${t.prescription.text} after 3 x 5 @ ${lastSq}`);
  const fresh = setup("powerlifting", "beginner", { days: 3, L: 6, tms: {} });
  const one = [{ id: "a", date: START, exercise: "back-squat", role: "heavy", weekType: "W", setDetails: [75, 75, 75].map((weight) => ({ weight, reps: 5 })) }];
  assert.equal(weekParts(fresh, one, 5).find((p) => p.isTest && p.lift === "squat").prescription.kg, 80, "80 kg after 3 x 5 @ 75");
});

test("S6: CrossFit, hybrid and Hyrox strength blocks end at RIR 1 or more and start at RIR 3 or less", () => {
  for (const program of ["crossfit", "crossfitClass", "hybrid", "hyrox"]) for (const tier of ["beginner", "intermediate", "advanced", "elite"]) {
    const cfg = setup(program, tier, { L: 8, tms: { ...MALE_TMS, "front-squat": 135, "push-press": 90 } });
    for (let w = 0; w < 8; w++) for (const p of weekParts(cfg, [], w)) {
      const rx = p.prescription;
      if (p.kind !== "lift" || rx.isTest || rx.deload || rx.light || rx.taper || rx.rir == null || rx.model === "percent") continue;
      // Hybrid beginners: heavy work 3 -> 2, never below 2 (hybrid research).
      assert.ok(rx.rir >= (tier === "beginner" && program === "hybrid" && p.role === "heavy" ? 2 : 1), `${program} ${tier} wk${w + 1} ${p.name}: ${rx.text}`);
      if (w === 0 && p.role === "heavy") assert.ok(rx.rir <= 4, `${program} ${tier} ${p.name} starts at ${rx.rir}`);
    }
  }
  const cf = setup("crossfit", "intermediate", { days: 4, L: 8 });
  const press = weekParts(cf, [], 0).find((p) => /Strict Press/.test(p.name) && p.kind === "lift");
  if (press) assert.ok(press.prescription.rir <= 3, press.prescription.text);
});

test("P9: beginner LP deloads and goes light in test weeks; light logs do not reset the track", () => {
  const cfg = setup("powerlifting", "beginner", { days: 3, L: 12, tms: { "back-squat": 100, "bench-press": 60, deadlift: 125 }, sex: "female" });
  const logs = [];
  const sq = (w) => weekParts(cfg, logs, w).find((p) => p.lift === "squat" && p.role === "heavy").prescription;
  for (let w = 0; w < 6; w++) logWeekUi(cfg, logs, w, "powerlifting");
  const w6 = logs.filter((l) => l.exercise === "back-squat" && l.role === "heavy").pop().setDetails[0].weight;
  const d = sq(6);
  assert.equal(d.deload, true);
  assert.ok(d.kg < w6 && d.sets < 3, `deload ${d.text} after ${w6}`);
  logWeekUi(cfg, logs, 6, "powerlifting");
  assert.equal(sq(7).kg, w6 + 5, "LP resumes from the last build session");
  const six = setup("powerlifting", "beginner", { days: 3, L: 6, tms: { "back-squat": 100, "bench-press": 60, deadlift: 125 }, sex: "female" });
  const x = weekParts(six, [], 5).filter((p) => p.kind === "lift" && !p.isTest);
  assert.ok(x.length && x.every((p) => p.prescription.light && p.prescription.sets <= 2), x.map((p) => p.prescription.text).join(" | "));
});

test("P6: hybrid run volume follows the goal, the beginner long run grows, and blocks carry over", () => {
  const minutes = (tier, days, L, distanceM, weeks) => {
    const cfg = setup("hybrid", tier, { days, L, runGoal: { distanceM, timeSec: distanceM * 0.27 } });
    // The block's tests, logged, so the next block starts.
    const logs = weekParts(cfg, [], L - 1).filter((p) => p.isTest).map((p, i) => (p.kind === "run"
      ? { id: `tt${i}`, date: p.date, programKey: "hybrid", type: "run", isTest: true, exercise: "run", km: p.prescription.km, sec: p.prescription.km * 270, testProtocol: "timeTrial" }
      : { id: `tt${i}`, date: p.date, programKey: "hybrid", isTest: true, role: "test", exercise: p.exercise, testProtocol: p.prescription.testProtocol, setDetails: [{ weight: p.prescription.kg || 60, reps: 1 }] }));
    return weeks.map((w) => {
      let tot = 0, long = 0;
      for (const p of weekParts(cfg, logs, w)) if (p.kind === "run") { tot += p.prescription.minutes || 0; if (p.prescription.run === "longRun") long = p.prescription.minutes; }
      return { tot, long };
    });
  };
  const [k5, k10, half] = [5000, 10000, 21097.5].map((d) => minutes("intermediate", 4, 8, d, [0, 6, 8]));
  assert.ok(k5[1].tot < k10[1].tot && k10[1].tot < half[1].tot, `5k ${k5[1].tot} < 10k ${k10[1].tot} < half ${half[1].tot}`);
  assert.ok(half[1].long > k10[1].long && k5[1].long < k10[1].long);
  assert.ok(k10[2].tot >= 0.8 * k10[1].tot, `next block starts at ${k10[2].tot}, not back at ${k10[0].tot}`);
  assert.ok(k10[2].tot > k10[0].tot);
  const beg = minutes("beginner", 3, 8, 10000, [0, 1, 2, 4, 5, 6]).map((x) => x.long).filter((x) => x > 0);
  assert.ok(beg[beg.length - 1] > beg[0], `beginner long run grows: ${beg}`);
  assert.ok(beg.every((m, i) => !i || m <= beg[i - 1] * 1.2 + 1e-9 || m - beg[i - 1] <= 5), `at most +5 min or 20%: ${beg}`);
});

test("P7: the Hyrox taper cuts sled volume", () => {
  const race = "2027-02-13";
  const cfg = setup("hyrox", "intermediate", { days: 4, L: 6, hyrox: { raceDate: race } });
  const sled = (w) => weekParts(cfg, [], w).find((p) => /Sled Push \(4 x/.test(p.prescription.text ?? ""));
  const t = sled(4), w = sled(3);
  assert.equal(G.sessionsForDate(cfg.state, cfg.profile, null, [], t.date).weekType, "T");
  const n = (p) => +/^(\d+) x 50 m/.exec(p.prescription.text)[1];
  assert.ok(n(t) < n(w), `${t.prescription.text} vs ${w.prescription.text}`);
});

test("P8: CrossFit test week: lighter metcons and an easy flush the day before a lower test", () => {
  const cfg = setup("crossfit", "intermediate", { days: 4, L: 8 });
  const x = daysOf(7);
  const lowerTest = x.findIndex((d) => partsOn(cfg, [], d).some((p) => p.isTest && ["squat", "hinge"].includes(p.lift)));
  assert.ok(lowerTest > 0);
  const before = partsOn(cfg, [], x[lowerTest - 1]).filter((p) => p.kind === "conditioning");
  assert.ok(before.every((p) => p.prescription.flush || !/For time|AMRAP|Thruster/.test(p.prescription.text)), before.map((p) => p.prescription.text).join(" | "));
  for (const d of x) for (const p of partsOn(cfg, [], d)) if (p.kind === "conditioning" && !p.isTest && !p.prescription.flush) assert.ok(p.prescription.volumeFactor < 1 || /deload|easy/i.test(p.prescription.text), p.prescription.text);
});

test("Beginner copy plan says check-in, not test week", () => {
  const cfg = setup("powerlifting", "beginner", { days: 3, L: 6 });
  const xDay = daysOf(5).find((d) => partsOn(cfg, [], d).some((p) => p.isTest));
  const text = G.planText(cfg.state, cfg.profile, null, [], xDay);
  assert.match(text, /Check-in week/);
  assert.doesNotMatch(text, /Week \d+ of \d+|Test week/);
  assert.doesNotMatch(G.planText(cfg.state, cfg.profile, null, [], START), /Week \d+ of/);
  const inter = setup("powerlifting", "intermediate", { days: 4, L: 8 });
  assert.match(G.planText(inter.state, inter.profile, null, [], START), /Week 1 of 8/);
});

test("M1 + C6: with no max, two find sessions that agree set an estimated max; find asks for RIR 3", async () => {
  const cfg = setup("strength", "intermediate", { days: 4, L: 8, tms: {} });
  const first = weekParts(cfg, [], 0).find((p) => p.lift === "squat" && p.role === "heavy");
  assert.equal(first.prescription.find, true);
  assert.match(first.prescription.text, /find your weight: stop with 3 reps in reserve/);
  const LB = await import("../../js/engine/logbook.js");
  const card = { kind: "lift", exercise: "back-squat", lift: "squat", role: "heavy", sets: first.prescription.sets, reps: first.prescription.reps, rx: first.prescription, slotId: first.slotId, planDate: first.date };
  const reps = Array.isArray(first.prescription.reps) ? first.prescription.reps[0] : first.prescription.reps;
  const set = (w) => Array.from({ length: first.prescription.sets }, () => ({ weight: w, reps }));
  let book = { logs: [], journal: [] };
  book = { ...book, ...LB.logSets(book, card, set(100), { now: new Date(`${first.date}T18:00:00Z`) }) };
  assert.equal(book.logs[0].findRir, 3);
  assert.equal(G.trainingMaxes(cfg.state, book.logs, G.addDays(first.date, 1))["back-squat"], undefined, "one session is not enough");
  const second = G.addDays(first.date, 7);
  book = { ...book, ...LB.logSets(book, { ...card, planDate: second }, set(102.5), { now: new Date(`${second}T18:00:00Z`) }) };
  const tm = G.trainingMaxes(cfg.state, book.logs, G.addDays(second, 1))["back-squat"];
  const e = (w) => w / G.loadPct(reps, 3);
  assert.equal(tm.kg, Math.round((e(100) + e(102.5)) / 2 * 10) / 10);
  assert.equal(tm.estimate, true);
  const next = weekParts(cfg, book.logs, 2).find((p) => p.lift === "squat" && p.role === "heavy");
  assert.ok(next.prescription.kg > 0 && next.prescription.estimated, next.prescription.text);
  // Disagreeing sessions (> 5% apart) keep finding.
  const far = [{ id: "a", date: START, exercise: "back-squat", role: "heavy", findRir: 3, setDetails: [{ weight: 100, reps: 5 }] }, { id: "b", date: G.addDays(START, 3), exercise: "back-squat", role: "heavy", findRir: 3, setDetails: [{ weight: 120, reps: 5 }] }];
  assert.equal(G.trainingMaxes(cfg.state, far, G.addDays(START, 4))["back-squat"], undefined);
});

test("M2: a variation with no max of its own gets an estimate from its parent lift", () => {
  const cfg = setup("powerlifting", "advanced", { days: 4, L: 8, tms: { "back-squat": 160, "bench-press": 115, deadlift: 200 } });
  const pause = weekParts(cfg, [], 0).find((p) => p.exercise === "pause-back-squat");
  assert.ok(pause, "advanced has a pause squat");
  assert.ok(pause.prescription.kg > 0 && !pause.prescription.find, pause.prescription.text);
  assert.equal(pause.prescription.estimated, true);
  assert.ok(pause.prescription.kg <= 0.88 * 160, "LIB ratio 0.88 x 160 = 140.8 as the max");
});

test("M7: an overdue test can be skipped; from the second overdue week it's a normal week with the test still open", () => {
  for (const tier of ["intermediate", "beginner"]) {
    const cfg = setup("powerlifting", tier, { days: 4, L: 4 });
    const X = G.addWeeks(START, 3), late1 = G.addWeeks(START, 4), late2 = G.addWeeks(START, 5);
    const day = (d, logs = [], st = cfg.state) => G.sessionsForDate(st, cfg.profile, null, logs, d);
    const layoutX = cfg.state && G.positionAt(cfg.state, [], X, { settings: cfg.settings });
    assert.equal(layoutX.weekType, "X", `${tier}: week 4 is the test (check-in) week`);
    // First overdue week: still the test week, overdue.
    const d1 = day(late1);
    assert.equal(d1.weekType, "X"); assert.equal(d1.overdueWeeks, 1); assert.ok(!d1.testOpen);
    // "Skip the test" that week: the next block starts the Monday after.
    const skipped = { ...cfg.state, events: [...cfg.state.events, { type: "testSkipped", at: `${late1}T09:00:00.000Z`, weekId: late1, source: "user" }] };
    const next = G.positionAt(skipped, [], late2, { settings: cfg.settings });
    assert.equal(next.weekIndex, 0); assert.equal(next.startWeekId, late2); assert.equal(next.block, 1);
    // The skipped week itself says so (Today drops the skip button).
    const ds = day(late1, [], skipped);
    assert.ok(ds.testSkipped && ds.weekType === "X", `${tier}: the skipped week is marked`);
    assert.match(G.planText(skipped, cfg.profile, null, [], late1), tier === "beginner" ? /Check-in week \(skipped\)/ : /\(Test week, skipped\)/);
    assert.ok(!day(late1).testSkipped);
    // Not skipped: the second overdue week trains as the last build week, test still open.
    const d2 = day(late2);
    assert.equal(d2.weekType, "W", `${tier}: training as normal`);
    assert.ok(d2.testOpen && d2.overdue);
    assert.ok(d2.sessions.flatMap((s) => s.parts).every((p) => !p.isTest), "no test parts in the plan itself");
    const lastBuild = G.positionAt(cfg.state, [], G.addWeeks(START, 2), { settings: cfg.settings });
    assert.equal(weekCtx(G.positionAt(cfg.state, [], late2, { settings: cfg.settings })).j, weekCtx(lastBuild).j, "same phase as the last build week");
    const open = G.stillToDo(cfg.state, cfg.profile, null, [], late2);
    assert.ok(open.length >= 3 && open.every((o) => o.open && o.part.isTest && o.fromDate >= late1 && o.fromDate < late2), `${tier}: last week's tests are loggable`);
    // Logging one this week: it stays on the day logged, drops off the others, and the next block starts after.
    const sq = open.find((o) => o.part.lift === "squat");
    const logs = [{ id: "t1", date: `${G.addDays(late2, 2)}T18:00:00.000Z`, planDate: G.addDays(late2, 2), programKey: "powerlifting", type: "strength", isTest: true,
      lift: "squat", slot: "squat", exercise: sq.part.exercise, exerciseId: sq.part.slotId, setDetails: [{ weight: 150, reps: 3 }] }];
    assert.ok(G.stillToDo(cfg.state, cfg.profile, null, logs, G.addDays(late2, 2)).some((o) => o.part.lift === "squat"));
    assert.ok(!G.stillToDo(cfg.state, cfg.profile, null, logs, G.addDays(late2, 3)).some((o) => o.part.lift === "squat"));
    const after = G.positionAt(cfg.state, logs, G.addWeeks(late2, 1), { settings: cfg.settings });
    assert.equal(after.weekIndex, 0); assert.equal(after.block, 1); assert.ok(!after.impliedEvents.length, "ended by the test, not an implied skip");
    // Beginner copy: check-in words.
    const text = G.planText(cfg.state, cfg.profile, null, [], late2);
    assert.match(text, tier === "beginner" ? /Check-in still open/ : /Week 4 of 4 \(test still open\)/);
  }
});

test("M7: Today words for the skip and the open test, test and check-in", async () => {
  const S = await import("../../js/ui/strings.js");
  for (const k of ["today.test.skip", "today.checkin.skip", "today.test.open", "today.checkin.open", "card.stillToDo.open", "card.stillToDo.openCheckin", "today.test.skipped", "today.checkin.skipped", "today.test.liftsSkipped", "today.checkin.liftsSkipped"]) assert.ok(S.t(k) && S.t(k) !== k, k);
  assert.equal(S.t("today.checkin.skip"), "Skip the check-in");
  for (const k of ["today.checkin.open", "today.checkin.overdue", "today.checkin.skipped", "today.checkin.liftsSkipped"]) assert.ok(!/test/i.test(S.t(k)), `no test words for beginners: ${k}`);
});

test("M3: a Hyrox lift whose test clashes in the layout is tested next block, its session moved", () => {
  for (const [tier, days] of [["elite", 5], ["elite", 6], ["elite", 7], ["advanced", 6], ["intermediate", 5], ["advanced", 5]]) {
    const p = D.programs.hyrox, lay = G.defaultLayout("hyrox", tier, days).layout, tpl = G.templateForProgram(p, tier, days);
    const b0 = G.testWeekPlan(p, D.rules, D.library, tier, tpl, lay, { block: 0 });
    const b1 = G.testWeekPlan(p, D.rules, D.library, tier, tpl, lay, { block: 1 });
    const tested = new Set([...b0.tested, ...b1.tested].map((c) => c.lift).filter(Boolean));
    for (const lift of ["squat", "hinge"]) assert.ok(tested.has(lift), `hyrox ${tier} ${days} days: ${lift} tested within two blocks`);
    for (const c of b0.skipped.filter((c) => c.kind === "lift")) assert.ok(b1.tested.some((t) => candidateId(t) === candidateId(c)), `${tier} ${days}: ${c.lift} skipped in block 0, tested in block 1`);
    const moved = b1.tested.find((c) => c.movedFrom != null);
    if (moved) assert.ok(b1.days[moved.day].some((x) => x.movedFrom === moved.movedFrom && x.testParts?.has(moved.part)), "the session sits on its new day");
  }
});

test("M4: deadlift setsDelta (one set fewer) and hybrid emphasisScale", () => {
  const cfg = setup("powerlifting", "intermediate", { days: 4, L: 6 });
  const wk = weekParts(cfg, [], 0);
  const sq = wk.find((p) => p.lift === "squat" && p.role === "heavy").prescription, dl = wk.find((p) => p.lift === "deadlift" && p.role === "heavy").prescription;
  assert.equal(dl.sets, sq.sets - 1, `plWeekly deadlift ${dl.text} vs squat ${sq.text}`);
  const P = D.programs.hybrid, b = P.blocks.hybridSquat;
  const { prescribeLift } = G;
  const pos = { weekIndex: 0, layout: "WWWX", block: 0, flags: {} };
  const part = { id: "lift1", kind: "lift", lift: "squat", role: "heavy" };
  const rx = (emphasis) => prescribeLift(part, { program: P, tier: "intermediate", pos, weekType: "W", logs: [], library: D.library, loads: D.loads, blockInfo: { block: b }, ex: D.library.byId["back-squat"], tm: 150, exerciseId: "back-squat", emphasis });
  assert.equal(rx(undefined).sets, rx("balanced").sets, "balanced is the default");
  assert.equal(rx("run").sets, Math.max(2, Math.round(rx("balanced").sets * b.emphasisScale.run)), "run emphasis: sets x 0.6, min 2");
});

test("M4: hybrid weekly quality minutes stay under the run tier's cap", () => {
  for (const [tier, days] of [["intermediate", 4], ["advanced", 5], ["elite", 6]]) {
    const cfg = setup("hybrid", tier, { days, L: 8, runGoal: { distanceM: 10000, timeSec: 2700 } });
    const cap = D.programs.hybrid.runTiers[cfg.settings.runTier || tier].run.maxQualityShareOfRunTime;
    for (const w of [0, 4, 6]) {
      const runs = weekParts(cfg, [], w).filter((p) => p.kind === "run" && !p.prescription.isTest);
      const q = runs.reduce((a, p) => a + p.prescription.qualityMin, 0), t = runs.reduce((a, p) => a + p.prescription.totalMin, 0);
      assert.ok(q <= cap * t + 0.5, `hybrid ${tier} ${days}d week ${w + 1}: ${q} of ${t} min at quality pace, cap ${cap}`);
    }
  }
});

test("M5: the default week meets the bottom of each tier's weekly hard-set range", async () => {
  const fs = await import("node:fs");
  const LIBM = Object.fromEntries(JSON.parse(fs.readFileSync(new URL("../../docs/research/exercise-library.json", import.meta.url))).exercises.map((e) => [e.id, e.muscles || []]));
  const setsOf = (rx) => (rx.top && rx.backoff ? 1 + rx.backoff.sets : rx.sets || 0);
  const hard = (p) => (p.kind === "lift" || p.kind === "accessory") && p.role !== "light" && !p.prescription.isTest && !(p.prescription.rir > 4);
  const PL = { squat: ["squat"], bench: ["horizontal-push"], hinge: ["hinge"], upperBackPull: ["horizontal-pull", "vertical-pull"] };
  const MUS = { chest: ["pecs", "upper-pecs"], back: ["lats", "upper-back"], quads: ["quads"], hamstrings: ["hamstrings"], sideDelts: ["side-delts"], biceps: ["biceps"], triceps: ["triceps"] };
  for (const program of ["powerlifting", "strength"]) for (const tier of ["beginner", "intermediate", "advanced", "elite"]) {
    if (program === "strength" && tier === "elite") continue;   // elite targets need specialization (not in v1)
    const P = D.programs[program], target = P.volumeTargets[tier];
    for (const days of G.validDayCounts(program, tier).options.map((o) => o.n)) {
      const cfg = setup(program, tier, { days, L: 8 });
      const parts = daysOf(0).flatMap((dt) => G.sessionsForDate(cfg.state, cfg.profile, null, [], dt).sessions.flatMap((s) => s.parts.map((p) => ({ ...p, session: s.sessionKey })))).filter(hard);
      const n = {};
      for (const p of parts) {
        if (program === "powerlifting") {
          const raw = P.sessions[p.session]?.parts.find((q) => q.id === p.partId);
          for (const [k, pats] of Object.entries(PL)) if (raw?.countsAs ? raw.countsAs === k : pats.includes(D.library.byId[p.exercise]?.pattern)) n[k] = (n[k] || 0) + setsOf(p.prescription);
        } else for (const [k, list] of Object.entries(MUS)) {
          const i = (LIBM[p.exercise] || []).findIndex((m) => list.includes(m));
          if (i >= 0) n[k] = (n[k] || 0) + setsOf(p.prescription) * (i === 0 ? 1 : 0.5);
        }
      }
      for (const k of Object.keys(program === "powerlifting" ? PL : MUS)) {
        const lo = program === "powerlifting" ? target[k][0] : target.default[0];
        assert.ok((n[k] || 0) >= lo, `${program} ${tier} ${days} days: ${k} ${n[k] || 0} hard sets, research minimum ${lo}`);
      }
    }
  }
});

test("M6: CrossFit 3/4-day weeks have Olympic work; Hyrox intermediate 3 days has two barbell lifts", () => {
  for (const [tier, days] of [["beginner", 3], ["beginner", 4], ["intermediate", 3], ["intermediate", 4], ["advanced", 4]]) {
    const cfg = setup("crossfit", tier, { days, L: 4 });
    assert.ok(weekParts(cfg, [], 0).some((p) => p.lift === "oly1"), `crossfit ${tier} ${days} days: an oly1 part`);
  }
  const cfg = setup("hyrox", "intermediate", { days: 3, L: 4 });
  const lifts = new Set(weekParts(cfg, [], 0).filter((p) => p.kind === "lift" && D.library.byId[p.exercise]?.equipment?.includes("barbell")).map((p) => p.lift));
  assert.ok(lifts.has("squat") && lifts.has("hinge"), `hyrox intermediate 3 days: ${[...lifts]}`);
});

test("C1, C2, C4, C5: EMOM calories, rep ranges, easy-set wording, labels from the parts there", () => {
  const texts = [];
  for (const [program, tier, days] of [["crossfit", "intermediate", 4], ["crossfitClass", "intermediate", 4], ["powerlifting", "advanced", 4], ["powerlifting", "intermediate", 5], ["powerlifting", "advanced", 6], ["hybrid", "intermediate", 4]]) {
    const cfg = setup(program, tier, { days, L: 6 });
    for (let w = 0; w < 6; w++) for (const dt of daysOf(w)) {
      const day = G.sessionsForDate(cfg.state, cfg.profile, null, [], dt);
      for (const s of day.sessions) {
        const lifts = s.parts.filter((p) => p.kind === "lift");
        // C5: a label naming a lift's variation or light day has that part.
        if (/light Squat/.test(s.label)) assert.ok(lifts.some((p) => p.lift === "squat" && p.role === "light"), `${program} ${tier}: "${s.label}" has a light squat`);
        if (/Hinge variation/.test(s.label)) assert.ok(lifts.some((p) => p.lift === "deadlift" || p.lift === "hinge"), `${program} ${tier}: "${s.label}" has a hinge`);
        if (/Bench light/.test(s.label)) assert.ok(lifts.some((p) => p.lift === "bench" && p.role === "light"), `${program} ${tier}: "${s.label}" has a light bench`);
        assert.ok(!/benchmark/.test(s.label) || s.parts.some((p) => p.kind === "conditioning"), `${program}: "${s.label}" has a benchmark part`);
        for (const p of s.parts) texts.push(`${p.name}: ${p.prescription.text || ""}`);
      }
    }
  }
  for (const t of texts) {
    assert.ok(!/\b\d+ \d+ cal\b/.test(t), `C1: ${t}`);
    for (const [, a, b] of t.matchAll(/\b\d+ x (\d+)-(\d+)\b/g)) assert.ok(+a <= +b, `C2: ${t}`);
    for (const [, r] of t.matchAll(/RIR (\d+(?:\.\d+)?)/g)) assert.ok(+r < 6, `C4: ${t}`);
  }
  assert.ok(texts.some((t) => /easy, technique sets/.test(t)), "C4: light sets say easy, technique sets");
  assert.equal(G.sessionLabel(D.programs.powerlifting.sessions.pl4d, "advanced"), "Bench variation");
  assert.equal(G.sessionLabel(D.programs.powerlifting.sessions.pl4d, "elite"), "Bench variation / light Squat");
});

test("P2: the fly rule reads logs as the app saves them (full timestamps), with no throw", () => {
  const block = D.programs.powerlifting.blocks.linearT1;
  // logbook.js saves date as an ISO timestamp and the planned day as planDate.
  const app = lpLogs("back-squat", [[60, [5, 5, 5]], [65, [5, 5, 10]]]).map((l) => ({ ...l, planDate: l.date, date: `${l.date}T18:00:00.000Z` }));
  assert.equal(G.nextLoad("back-squat", app, { block, lift: "squat" }).weight, 75, "early easy session: two increments");
  const cfg = setup("strength", "beginner", { days: 3, L: 6, tms: {} });
  const logs = app.map((l) => ({ ...l, programKey: "strength", type: "strength", lift: "squat", slot: "squat" }));
  assert.doesNotThrow(() => weekParts(cfg, logs, 1));
});

test("Left as is -> fixed: block RIR ladders are linear; week 2 is always harder than week 1 (release QA)", async () => {
  const { blockRir } = await import("../../js/gen/planner.js");
  // 3 -> 1 over 6 to 9 build weeks: starts at 3, ends at 1, never rises, week 2 at 2.5.
  for (let nW = 2; nW <= 10; nW++) {
    const r = Array.from({ length: nW }, (_, j) => blockRir({ start: 3, end: 1 }, j, nW));
    assert.equal(r[0], 3, `nW ${nW}`);
    assert.equal(r[nW - 1], 1, `nW ${nW}`);
    assert.ok(r[1] < r[0], `nW ${nW}: ${r}`);
    if (nW >= 5) assert.equal(r[1], 2.5, `nW ${nW}: ${r}`);
    for (let j = 1; j < nW; j++) assert.ok(r[j] <= r[j - 1], `nW ${nW}: ${r}`);
  }
  assert.deepEqual(Array.from({ length: 6 }, (_, j) => blockRir({ start: 3, end: 1 }, j, 6)), [3, 2.5, 2, 2, 1.5, 1]);
  // In the app: CrossFit and hybrid strength blocks with 6+ build weeks move on in week 2.
  for (const [program, tier] of [["crossfit", "intermediate"], ["crossfit", "advanced"], ["crossfitClass", "intermediate"], ["hybrid", "intermediate"], ["hybrid", "advanced"]]) {
    for (const L of [8, 10, 12]) {
      const cfg = setup(program, tier, { L, tms: { ...MALE_TMS, "front-squat": 135, "push-press": 90 } });
      const plan = G.planBlock({ tier, blockWeeks: L }, program, START);
      const builds = [...plan.layout].map((c, i) => c === "W" ? i : -1).filter((i) => i >= 0);
      if (builds.length < 6) continue;
      const heavy = (w) => weekParts(cfg, [], w).filter((p) => p.kind === "lift" && p.role === "heavy" && !p.isTest && p.prescription.model === "rirLoad");
      const w1 = heavy(builds[0]), w2 = heavy(builds[1]);
      assert.ok(w1.length, `${program} ${tier} ${L}: no heavy rirLoad lifts`);
      for (const p of w1) {
        const q = w2.find((x) => x.exercise === p.exercise && x.date === G.addDays(p.date, 7 * (builds[1] - builds[0])));
        if (!q) continue;
        assert.notEqual(q.prescription.text, p.prescription.text, `${program} ${tier} ${L}wk ${p.name}: week 2 repeats week 1 (${p.prescription.text})`);
      }
    }
  }
});
