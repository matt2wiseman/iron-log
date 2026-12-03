// Plan changes and saved layouts for the Program tab (engine.md §e.6, §g.2):
// settings in force per week, effective weeks, week-only layouts and
// pausing a program on a switch.
process.env.TZ = "Europe/London";

import test from "node:test";
import assert from "node:assert/strict";

const G = await import("../../js/gen/index.js");

const at = "2026-11-30T09:00:00.000Z";
const now = new Date("2026-12-03T10:00:00Z");          // Thursday of week 2026-11-30
const PL = { tier: "intermediate", blockWeeks: 6, daysPerWeek: 4, preferredWeekdays: [0, 1, 3, 4], templateSet: "standard", loadSet: "men" };
const profileWith = (s = PL) => ({ ...G.defaultProfile(), bodyweightKg: 85, sex: "male", activeProgram: "powerlifting", programs: { powerlifting: s } });
const plState = (extra = {}) => ({ program: "powerlifting", events: [{ type: "start", at, weekId: "2026-11-16" }], swaps: [], layoutOverrides: {}, ...extra });
const daysOf = (day) => day.sessions.map((x) => x.entryKey);
const week = (st, profile, weekId) => [0, 1, 2, 3, 4, 5, 6].map((i) => G.sessionsForDate(st, profile, null, [], G.addDays(weekId, i)));

test("settingsAt: the profile is current, so moved days win over an older days event", () => {
  const ev = { type: "days", at: "2026-11-01T09:00:00.000Z", weekId: "2026-11-02", days: 4, preferredWeekdays: [0, 1, 3, 4], prev: { daysPerWeek: 3, preferredWeekdays: [0, 2, 4] } };
  const st = plState({ events: [...plState().events, ev] });
  const moved = G.saveLayout(st, profileWith(), [["plD4a"], [], ["plD4b"], ["plD4c"], ["plD4d"], [], []].map((d) => d));
  assert.deepEqual(moved.profile.programs.powerlifting.preferredWeekdays, [0, 2, 3, 4]);
  const s = G.settingsAt(moved.profile.programs.powerlifting, moved.state.events, "2026-11-30");
  assert.deepEqual(s.preferredWeekdays, [0, 2, 3, 4], "the profile, not the old event");
  assert.equal(G.settingsAt(moved.profile.programs.powerlifting, moved.state.events, "2026-10-26").daysPerWeek, 3, "weeks before the event read its prev");
  // A reset goes back to the default layout on the days in use, and Today agrees.
  const r = G.resetLayout(moved.state, moved.profile);
  const today = G.sessionsForDate(r.state, moved.profile, null, [], "2026-12-02");
  assert.deepEqual(G.dayLayoutFor(r.state, s)[2], r.layout[2]);
  assert.equal(today.rest, r.layout[2].length === 0);
});

test("applyPlanChange days: weekdays that don't fit the count fall back to the template's days", () => {
  const up = G.applyPlanChange(plState(), profileWith(), { type: "days", days: 5 }, { now });
  assert.equal(up.profile.programs.powerlifting.daysPerWeek, 5);
  assert.equal(up.profile.programs.powerlifting.preferredWeekdays.length, 5, "not a slice of the old 4 days");
  assert.doesNotThrow(() => week(up.state, up.profile, "2026-12-07"));
  const given = G.applyPlanChange(plState(), profileWith(), { type: "days", days: 3, preferredWeekdays: [4, 0, 2] }, { now });
  assert.deepEqual(given.profile.programs.powerlifting.preferredWeekdays, [0, 2, 4]);
  const bad = G.applyPlanChange(plState(), profileWith(), { type: "days", days: 3, preferredWeekdays: [0, 0, 2] }, { now });
  assert.equal(new Set(bad.profile.programs.powerlifting.preferredWeekdays).size, 3);
});

test("change.weekId picks the effective week, never earlier than this week", () => {
  const later = G.applyPlanChange(plState(), profileWith(), { type: "tier", tier: "advanced", weekId: "2026-12-21" }, { now });
  const ev = later.state.events.at(-1);
  assert.equal(ev.weekId, "2026-12-21");
  const s = later.profile.programs.powerlifting;
  assert.equal(G.settingsAt(s, later.state.events, "2026-12-14").tier, "intermediate");
  assert.equal(G.settingsAt(s, later.state.events, "2026-12-21").tier, "advanced");
  const early = G.applyPlanChange(plState(), profileWith(), { type: "tier", tier: "advanced", weekId: "2026-11-02" }, { now });
  assert.equal(early.state.events.at(-1).weekId, "2026-11-30");
  const logs = [{ id: "a", date: "2026-11-30T18:00:00.000Z", programKey: "powerlifting", exerciseId: "powerlifting:plD4a:lift1" }];
  const thisWeek = G.applyPlanChange(plState(), profileWith(), { type: "days", days: 3, weekId: "2026-11-30" }, { now, logs });
  assert.equal(thisWeek.state.events.at(-1).weekId, "2026-11-30", "\"This week\" even with logs");
  assert.equal(G.previewPlanChange(plState(), profileWith(), { type: "days", days: 3 }, { now, logs }).effectiveWeekId, "2026-12-07");
});

test("saveLayout while a change waits for next Monday keeps this week's key and the new days", () => {
  const pending = G.applyPlanChange(plState(), profileWith(), { type: "days", days: 5, preferredWeekdays: [0, 1, 2, 3, 4] }, { now, logs: [{ date: "2026-11-30T18:00:00.000Z", programKey: "powerlifting" }] });
  const thisWeekSettings = G.settingsAt(pending.profile.programs.powerlifting, pending.state.events, "2026-11-30");
  assert.equal(thisWeekSettings.daysPerWeek, 4);
  const cur = G.dayLayoutFor(pending.state, thisWeekSettings);
  const swapped = G.swapDays(cur, 0, 2);
  const saved = G.saveLayout(pending.state, pending.profile, swapped, { settings: thisWeekSettings });
  assert.deepEqual(Object.keys(saved.state.layoutOverrides), ["intermediate:4:standard"]);
  assert.deepEqual(saved.profile.programs.powerlifting.preferredWeekdays, [0, 1, 2, 3, 4], "the pending 5-day plan keeps its days");
  assert.deepEqual(daysOf(G.sessionsForDate(saved.state, saved.profile, null, [], "2026-12-02")), swapped[2]);
  assert.equal(week(saved.state, saved.profile, "2026-12-07").filter((d) => !d.rest).length, 5);
});

test("week-only layouts (test week moves) apply to that week and are reset on their own", () => {
  const st = plState();
  const s = G.settingsAt(PL, st.events, "2026-11-30");
  const cur = G.dayLayoutFor(st, s);
  const from = cur.findIndex((d) => d.length), to = cur.findIndex((d) => !d.length);
  const moved = cur.map((d) => d.slice()); moved[to] = moved[from]; moved[from] = [];
  const old = G.saveLayout(st, profileWith(), moved, { weekId: "2026-11-23" });
  const saved = G.saveLayout(old.state, old.profile, moved, { weekId: "2026-11-30" });
  assert.deepEqual(Object.keys(saved.state.layoutOverrides), ["intermediate:4:standard@2026-11-30"], "earlier weeks' own layouts are dropped");
  assert.equal(saved.profile, old.profile, "preferred weekdays don't change for a one-week layout");
  assert.deepEqual(daysOf(G.sessionsForDate(saved.state, saved.profile, null, [], G.addDays("2026-11-30", to))), moved[to]);
  assert.deepEqual(daysOf(G.sessionsForDate(saved.state, saved.profile, null, [], G.addDays("2026-12-07", from))), cur[from], "next week is back to normal");
  const r = G.resetLayout(saved.state, saved.profile, { weekId: "2026-11-30" });
  assert.deepEqual(r.state.layoutOverrides, {});
  assert.deepEqual(r.layout, cur);
});

test("pause and resume: back within 4 weeks picks up at the paused week, later starts a new block", () => {
  const st = plState();
  const pos0 = G.positionAt(st, [], "2026-11-30", { settings: PL });
  assert.equal(pos0.weekIndex, 2);
  const paused = G.pauseProgram(st, { now, settings: PL });
  assert.equal(paused.events.at(-1).type, "paused");
  assert.equal(paused.events.at(-1).weekIndex, 2);
  const same = G.resumeProgram(paused, { now, settings: PL });
  assert.equal(same.kind, "same");
  assert.equal(G.positionAt(same.state, [], "2026-11-30", { settings: PL }).weekIndex, 2);
  const in3 = new Date("2026-12-23T10:00:00Z");
  const back = G.resumeProgram(paused, { now: in3, settings: PL });
  assert.equal(back.kind, "resume");
  assert.equal(back.weeksAway, 3);
  assert.equal(G.positionAt(back.state, [], "2026-12-21", { settings: PL }).weekIndex, 2, "picks up where it paused");
  assert.equal(G.resumeProgram(back.state, { now: in3, settings: PL }).kind, null, "resumed once");
  const late = G.resumeProgram(paused, { now: new Date("2027-01-20T10:00:00Z"), settings: PL });
  assert.equal(late.kind, "restart");
  const p = G.positionAt(late.state, [], "2027-01-18", { settings: PL });
  assert.equal(p.weekIndex, 0);
  assert.equal(p.startWeekId, "2027-01-18");
  assert.equal(G.resumeProgram(st, { now, settings: PL }).kind, null, "never paused: nothing to do");
});

test("pause and resume a program whose lifts run their own blocks", () => {
  const out = G.migrate({ settings: { programKey: "crossfit", blockWeeks: 6 }, slotState: { crossfit: { bench: { startDate: "2026-11-22T00:00:00.000Z" }, deadlift: { startDate: "2026-11-08T00:00:00.000Z" } } }, oneRMs: { bench: 92.5, deadlift: 160 } }, { now: new Date("2026-12-02T18:30:00Z") });
  const st = out.programStates.crossfitClass, s = out.profile.programs.crossfitClass;
  const before = G.positionAt(st, [], "2026-11-30", { settings: s });
  const paused = G.pauseProgram(st, { now, settings: s });
  assert.deepEqual(Object.keys(paused.events.at(-1).perLift).sort(), Object.keys(before.perLift).sort());
  const back = G.resumeProgram(paused, { now: new Date("2026-12-16T10:00:00Z"), settings: s });
  const after = G.positionAt(back.state, [], "2026-12-14", { settings: s });
  for (const lift of Object.keys(before.perLift)) assert.equal(after.perLift[lift].weekIndex, before.perLift[lift].weekIndex, lift);
});
