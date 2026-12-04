// Block position fold (engine.md §e.4, §e.6, §e.7, §k): DST weeks, the Sunday
// 23:00 boundary, overdue and early tests, and deleting a test log.
process.env.TZ = "Europe/London";

import test from "node:test";
import assert from "node:assert/strict";

const { positionAt, settingsAt } = await import("../../js/gen/position.js");
const { weekIdAt, planDateKey, weeksBetween, addWeeks } = await import("../../js/gen/dates.js");

const PL = { tier: "intermediate", blockWeeks: 6, daysPerWeek: 4, preferredWeekdays: [0, 1, 3, 4], templateSet: "standard" };
const state = (events) => ({ program: "powerlifting", events, swaps: [], layoutOverrides: {} });
const start = (weekId) => ({ type: "start", at: `${weekId}T08:00:00.000Z`, weekId });
const testLog = (id, date) => ({ id, date, programKey: "powerlifting", isTest: true, slot: "squat", exercise: "back-squat", setDetails: [{ weight: 150, reps: 1, rir: 1 }] });
const pos = (st, logs, date, settings = PL) => positionAt(st, logs, date, { settings });

test("DST: a block crossing the October change keeps whole weeks", () => {
  const st = state([start("2026-10-19")]);
  assert.equal(pos(st, [], "2026-10-25").weekIndex, 0, "Sunday 25 Oct is still week 1");
  assert.equal(pos(st, [], new Date(2026, 9, 25, 22, 59)).weekIndex, 0);
  assert.equal(pos(st, [], new Date(2026, 9, 25, 23, 0)).weekIndex, 1, "Sunday 23:00 starts the next week");
  assert.equal(pos(st, [], "2026-10-26").weekIndex, 1);
  assert.equal(weeksBetween("2026-10-19", "2026-11-23"), 5);
});

test("DST: the March change and the Sunday 23:00 boundary", () => {
  const st = state([start("2026-03-23")]);
  assert.equal(pos(st, [], new Date(2026, 2, 29, 22, 30)).weekIndex, 0);
  assert.equal(pos(st, [], new Date(2026, 2, 29, 23, 30)).weekIndex, 1);
  assert.equal(weekIdAt(new Date(2026, 2, 29, 23, 30)), "2026-03-30");
  assert.equal(planDateKey(new Date(2026, 2, 29, 23, 30)), "2026-03-30", "Today shows Monday from 23:00");
  assert.equal(planDateKey(new Date(2026, 2, 29, 22, 59)), "2026-03-29");
  assert.equal(addWeeks("2026-03-23", 1), "2026-03-30");
});

test("synced block: X week, overdue for two weeks, then an implied testSkipped", () => {
  const st = state([start("2026-10-19")]);
  const x = pos(st, [], "2026-11-23");
  assert.equal(x.weekIndex, 5);
  assert.equal(x.weekType, "X");
  assert.equal(x.overdue, false);
  assert.equal(pos(st, [], "2026-11-30").overdue, true);
  assert.equal(pos(st, [], "2026-12-07").overdueWeeks, 2);
  const next = pos(st, [], "2026-12-14");
  assert.equal(next.weekIndex, 0);
  assert.equal(next.startWeekId, "2026-12-14");
  assert.equal(next.impliedEvents[0].type, "testSkipped");
});

test("a test logged in the X week starts the next block; deleting it restores the position", () => {
  const st = state([start("2026-10-19")]);
  const logs = [testLog("t1", "2026-11-25")];
  const after = pos(st, logs, "2026-11-30");
  assert.equal(after.weekIndex, 0);
  assert.equal(after.block, 1);
  assert.equal(after.blockId, "powerlifting:2026-11-30");
  const deleted = pos(st, [], "2026-11-30");
  assert.equal(deleted.weekIndex, 5, "back to the X week");
  assert.equal(deleted.overdue, true);
  assert.equal(deleted.block, 0);
});

test("a test logged early turns that week into the X week (§k.3)", () => {
  const st = state([start("2026-10-19")]);
  const logs = [testLog("t1", "2026-11-04")];
  const early = pos(st, logs, "2026-11-04");
  assert.equal(early.weekType, "X");
  assert.equal(early.testedEarly, true);
  assert.equal(pos(st, logs, "2026-11-09").weekIndex, 0);
  assert.equal(pos(st, [], "2026-11-09").weekIndex, 3, "without the test the block runs on");
});

test("setWeek wins over what came before; a later start re-anchors", () => {
  const st = state([start("2026-10-19"), { type: "setWeek", at: "2026-11-10T09:00:00.000Z", weekId: "2026-11-09", weekIndex: 1 }]);
  assert.equal(pos(st, [], "2026-11-09").weekIndex, 1);
  assert.equal(pos(st, [], "2026-11-09").startWeekId, "2026-11-02");
  assert.equal(pos(st, [], "2026-11-02").weekIndex, 2, "weeks before the setWeek keep the old clock");
});

test("block length change mid-block applies from next Monday (§e.6)", () => {
  const ev = [start("2026-10-19"), { type: "blockLength", at: "2026-10-28T10:00:00.000Z", weeks: 4, prev: { blockWeeks: 6 } }];
  const settings = { ...PL, blockWeeks: 4 };
  assert.equal(settingsAt(settings, ev, "2026-10-26").blockWeeks, 6);
  assert.equal(settingsAt(settings, ev, "2026-11-02").blockWeeks, 4);
  const st = state(ev);
  assert.equal(pos(st, [], "2026-10-26", settings).blockWeeks, 6);
  assert.equal(pos(st, [], "2026-11-02", settings).weekIndex, 2);
  assert.equal(pos(st, [], "2026-11-09", settings).weekType, "X");
});

test("hyrox race date turns the block into a race block ending in R", () => {
  const settings = { tier: "intermediate", blockWeeks: 6, daysPerWeek: 5, templateSet: "standard", hyrox: { division: "menOpen", raceDate: "2027-01-30", goalSec: null } };
  const st = { program: "hyrox", events: [start("2026-11-30")], swaps: [], layoutOverrides: {} };
  const p = positionAt(st, [], "2026-11-30", { settings });
  assert.equal(p.race, true);
  assert.equal(p.blockWeeks, 9);
  assert.equal(positionAt(st, [], "2027-01-25", { settings }).weekType, "R");
  assert.equal(positionAt(st, [], "2027-02-01", { settings }).weekIndex, 0);
  assert.equal(positionAt(st, [], "2027-02-01", { settings }).race, false);
});

test("clearing a race date the day after the race changes no week, past or future (ux 7.3 post-race card)", async () => {
  const { applyPlanChange } = await import("../../js/gen/profile.js");
  const settings = { tier: "intermediate", blockWeeks: 6, daysPerWeek: 5, templateSet: "standard", hyrox: { division: "menOpen", raceDate: "2027-01-30", goalSec: null } };
  const st = { program: "hyrox", events: [start("2026-11-30")], swaps: [], layoutOverrides: {} };
  const profile = { programs: { hyrox: settings } };
  // Race Saturday 30 Jan; the card's Got it clears the date on Sunday 31 Jan.
  const r = applyPlanChange(st, profile, { type: "raceDate", date: null }, { now: new Date("2027-01-31T10:00:00Z"), logs: [] });
  assert.equal(r.profile.programs.hyrox.hyrox.raceDate, null);
  const sig = p => p && `${p.weekIndex}/${p.blockWeeks}/${p.weekType}/${p.race}`;
  for (let w = "2026-11-30"; w <= "2027-04-26"; w = addWeeks(w, 1)) {
    assert.equal(sig(positionAt(r.state, [], w, { settings: r.profile.programs.hyrox })), sig(positionAt(st, [], w, { settings })), w);
  }
});
