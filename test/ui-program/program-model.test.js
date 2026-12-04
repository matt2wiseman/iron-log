// Program tab helpers (js/ui/program-model.js): words, the week's chips and
// move targets, block status, plan-change previews and undo.
process.env.TZ = "Europe/London";

import test from "node:test";
import assert from "node:assert/strict";

const G = await import("../../js/gen/index.js");
const M = await import("../../js/ui/program-model.js");
const D = G.defaultData();

test("dates and day lists read plainly", () => {
  assert.equal(M.fmtDateKey("2026-12-07"), "Mon 7 Dec");
  assert.equal(M.fmtDateKey("2027-01-03"), "Sun 3 Jan");
  assert.equal(M.fmtDateKey(undefined), "No date");
  assert.equal(M.dayListShort([4, 0, 2, 0]), "Mon Wed Fri");
  assert.equal(M.dayRun([0, 1]), "Mon, Tue");
  assert.equal(M.dayRun([2, 3, 4, 5]), "Wed-Sat");
  assert.equal(M.andList(["a", "b", "c"]), "a, b and c");
});

test("week view: titles and at most two plain-word chips per day", () => {
  for(const [pk, tier, n] of [["powerlifting", "intermediate", 4], ["hyrox", "intermediate", 5], ["crossfit", "advanced", 5], ["hybrid", "intermediate", 6], ["strength", "beginner", 3]]){
    const layout = G.defaultLayout(pk, tier, n).layout;
    const v = M.weekView(pk, { tier, layout });
    assert.equal(v.length, 7);
    v.forEach((d, i) => {
      assert.equal(!!d.title, layout[i].length > 0, `${pk} day ${i}`);
      assert.ok(d.chips.length <= 2);
      for(const c of d.chips) assert.ok(c && !/undefined|NaN/.test(c));
    });
  }
  const pl = M.weekView("powerlifting", { tier: "intermediate", layout: G.defaultLayout("powerlifting", "intermediate", 4).layout });
  assert.deepEqual(pl[0].chips, ["Heavy legs"]);
  assert.deepEqual(pl[1].chips, ["Heavy upper"]);
});

test("move targets: ok, warn and blocked rows with the spec's words", () => {
  const layout = G.defaultLayout("powerlifting", "intermediate", 4).layout;     // Mon Tue Thu Fri
  const r = G.validateMove(layout, { day: 0 }, { program: "powerlifting", tier: "intermediate" });
  const p = D.programs.powerlifting, template = G.templateForProgram(p, "intermediate", 4);
  const view = M.weekView("powerlifting", { tier: "intermediate", layout });
  const tv = Object.fromEntries(r.targets.map(t => [t.day, M.targetView(t, { program: p, template, targetTitle: view[t.day].title })]));
  assert.equal(tv[5].state, "ok");
  assert.equal(tv[5].label, "Move here");
  assert.equal(tv[5].line, "");
  assert.equal(tv[1].label, "Swap days");
  assert.match(tv[1].line, /^Swap with /);
  assert.equal(tv[2].state, "block");
  assert.equal(tv[2].label, "Can't");
  assert.match(tv[2].line, /^Can't go here: Two heavy lower-body sessions \(Wed, Thu\)/);
  assert.match(tv[2].issues[0].long, /on Wednesday and .* on Thursday\.$/);
  // A test week counts only the test week's own rules.
  const t2 = M.targetView(r.targets.find(t => t.day === 2), { testWeek: true, program: p, template });
  assert.ok(t2.issues.every(i => i), "no crash");
});

test("accepted warnings: the person's, not the recommended layout's own", () => {
  const rec = [{ ruleId: "W05", severity: "warn", days: [5, 6], message: "x" }];
  const cur = [...rec, { ruleId: "A03", severity: "warn", a: "a", b: "b", days: [1, 2], message: "y" }, { ruleId: "A01", severity: "block", days: [0, 1], message: "z" }];
  assert.deepEqual(M.acceptedWarnings(cur, rec).map(i => i.ruleId), ["A03"]);
});

test("block status line and the next block's start", () => {
  const pos = (weekIndex, weekType, layout = "WWWDWX") => ({ staggered: false, weekIndex, weekType, layout, blockWeeks: layout.length, startWeekId: "2026-11-16" });
  assert.equal(M.blockStatus(pos(0, "W")), "Test in 5 weeks.");
  assert.equal(M.blockStatus(pos(3, "D")), "Deload week now. Test in week 6.");
  assert.equal(M.blockStatus(pos(4, "W")), "Test next week.");
  assert.equal(M.blockStatus(pos(5, "X")), "Test week.");
  assert.equal(M.blockStatus({ ...pos(5, "X"), overdue: true }), "Test week overdue. Log your tests this week or skip the test on Today.");
  assert.equal(M.nextBlockWeek(pos(2, "W"), "2026-11-30"), "2026-12-28");
  assert.equal(M.nextBlockWeek(pos(5, "X"), "2026-12-21"), "2026-12-28");
});

const lines = pv => pv.groups.flatMap(g => [g.title, ...g.lines]).join("\n");

test("block length preview: from next Monday, test week, already past", () => {
  const p = D.programs.powerlifting;
  const mid = { staggered: false, weekIndex: 1, weekType: "W", layout: "WWWDWX", blockWeeks: 6, startWeekId: "2026-11-23" };
  const a = M.blockLengthPreview({ program: p, tier: "intermediate", pos: mid, thisWeek: "2026-11-30", n: 8 });
  assert.equal(a.heading, "Make blocks 8 weeks?");
  assert.match(lines(a), /From Mon 7 Dec/);
  assert.match(lines(a), /You stay on week 2\. Deload moves to week \d, test to week 8\./);
  assert.match(lines(a), /Stays the same\nEverything you've logged/);
  const b = M.blockLengthPreview({ program: p, tier: "intermediate", pos: { ...mid, weekIndex: 4 }, thisWeek: "2026-11-30", n: 4 });
  assert.match(lines(b), /You're already on week 5, so next week becomes your test week\./);
  assert.match(lines(b), /From your next block\nYour next block is /);
  const c = M.blockLengthPreview({ program: p, tier: "intermediate", pos: { ...mid, weekIndex: 5, weekType: "X" }, thisWeek: "2026-11-30", n: 8 });
  assert.match(lines(c), /This is your test week, so this block finishes as planned\./);
  for(const pv of [a, b, c]) assert.doesNotMatch(lines(pv), /undefined|NaN|\{/);
});

test("level preview: next block or a new block next Monday; beginner both ways", () => {
  const p = D.programs.powerlifting;
  const mid = { staggered: false, weekIndex: 1, weekType: "W", layout: "WWWDWX", blockWeeks: 6, startWeekId: "2026-11-23" };
  const cur = { tier: "intermediate", blockWeeks: 6 };
  const next = M.levelPreview({ program: p, cur, level: "advanced", pos: mid, thisWeek: "2026-11-30" });
  assert.equal(next.weekId, "2027-01-04");
  assert.equal(next.start, null);
  assert.deepEqual(next.options.map(o => o.id), ["next", "now"]);
  assert.match(lines(next), /starts with your next block on Mon 4 Jan/);
  const now = M.levelPreview({ program: p, cur, level: "advanced", pos: mid, thisWeek: "2026-11-30", opt: "now" });
  assert.equal(now.weekId, "2026-12-07");
  assert.equal(now.start, "2026-12-07");
  assert.match(lines(now), /A new block starts at week 1 on Mon 7 Dec, at Advanced\./);
  const up = M.levelPreview({ program: p, cur: { tier: "beginner", blockWeeks: 6 }, level: "intermediate", pos: null, thisWeek: "2026-11-30" });
  assert.equal(up.heading, "Move up to Intermediate?");
  assert.equal(up.start, "2026-12-07");
  const down = M.levelPreview({ program: p, cur, level: "beginner", pos: mid, thisWeek: "2026-11-30" });
  assert.equal(down.heading, "Switch to Beginner?");
  assert.match(lines(down), /add a little weight each session/);
  for(const pv of [next, now, up, down]) assert.doesNotMatch(lines(pv), /undefined|NaN|\{/);
});

test("days preview lists the new week and what drops", () => {
  const oldLayout = G.defaultLayout("powerlifting", "intermediate", 4).layout;
  const newLayout = G.defaultLayout("powerlifting", "intermediate", 3).layout;
  const pv = M.daysPreview({ cur: { daysPerWeek: 4 }, pos: { staggered: false, weekIndex: 1, blockWeeks: 6 }, thisWeek: "2026-11-30", n: 3, days: M.layoutDays(newLayout),
    oldView: M.weekView("powerlifting", { tier: "intermediate", layout: oldLayout }), oldLayout,
    newView: M.weekView("powerlifting", { tier: "intermediate", layout: newLayout }), newLayout, custom: true, weekId: "2026-12-07" });
  assert.equal(pv.heading, "Train 3 days a week?");
  assert.equal(pv.confirm, "Change to 3 days");
  assert.match(lines(pv), /From Mon 7 Dec\nYour week: Mon .*\./);
  assert.match(lines(pv), /Your custom day order goes back/);
  assert.match(lines(pv), /You stay on week 2 of 6\./);
});

test("revertChange removes what one action added and keeps later changes", () => {
  const e0 = { type: "start", at: "2026-11-16T09:00:00Z" };
  const before = { profile: { activeProgram: "powerlifting", x: 1, programs: { powerlifting: { tier: "intermediate" } } },
    programStates: { powerlifting: { events: [e0], swaps: [], layoutOverrides: { a: 1 } } } };
  const ev = { type: "tier", at: "2026-12-03T10:00:00Z", tier: "advanced" };
  const after = { profile: { ...before.profile, programs: { powerlifting: { tier: "advanced" } } },
    programStates: { powerlifting: { ...before.programStates.powerlifting, events: [e0, ev], layoutOverrides: {} } } };
  const tm = { type: "tmSet", at: "2026-12-03T10:05:00Z", exercise: "squat", kg: 150 };
  const current = { profile: { ...after.profile, x: 2 }, programStates: { powerlifting: { ...after.programStates.powerlifting, events: [e0, ev, tm], swaps: [{ s: 1 }] } } };
  const r = M.revertChange(current, before, after);
  assert.deepEqual(r.programStates.powerlifting.events, [e0, tm]);
  assert.deepEqual(r.programStates.powerlifting.swaps, [{ s: 1 }]);
  assert.deepEqual(r.programStates.powerlifting.layoutOverrides, { a: 1 });
  assert.equal(r.profile.programs.powerlifting.tier, "intermediate");
  assert.equal(r.profile.x, 2, "a field the action didn't touch keeps its later value");
  // A program the action created goes away again.
  const created = { profile: { ...before.profile, activeProgram: "hyrox", programs: { ...before.profile.programs, hyrox: { tier: "beginner" } } },
    programStates: { ...before.programStates, hyrox: { events: [] } } };
  const r2 = M.revertChange(created, before, created);
  assert.equal(r2.profile.activeProgram, "powerlifting");
  assert.equal(r2.profile.programs.hyrox, undefined);
  assert.equal(r2.programStates.hyrox, undefined);
});

test("a clash reported from both sides reads once, earlier day first", () => {
  const p = D.programs.powerlifting;
  const i1 = { ruleId: "A01", severity: "warn", a: "pl4a", b: "pl4c", days: [4, 5], message: "Two heavy lower-body sessions on back-to-back days", short: "Two heavy lower-body sessions" };
  const i2 = { ...i1, a: "pl4c", b: "pl4a", days: [5, 4] };
  const tv = M.targetView({ day: 5, action: "swap", blocked: [], warned: [i1, i2] }, { program: p });
  assert.equal(tv.issues.length, 1);
  assert.equal(M.issueWords(i2, { program: p }).short, "Two heavy lower-body sessions (Fri, Sat).");
  assert.match(M.issueWords(i2, { program: p }).long, /on Friday and .* on Saturday\.$/);
  assert.equal(M.issueWords({ ...i1, days: [6, 0] }).short, "Two heavy lower-body sessions (Sun, Mon).", "the week's wrap stays Sunday first");
});
