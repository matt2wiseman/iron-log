// Training-week boundary: Sunday 23:00 local for everything.
// Dates are built with local constructors, so this runs in any time zone.
import test from "node:test";
import assert from "node:assert/strict";
import { weekBoundary, weekAnchor, storedAnchor, addWeeks, weeksBetween, isThisTrainingWeek, todayName,
         localDateKey, startOfWeekSunday } from "../js/engine/dates.js";
import { cyclePosition, seedProgramSlots, realignSlotsAfterTests } from "../js/engine/cycle.js";
import { buildDaySessions } from "../js/engine/sessions.js";
import { PROGRAMS } from "../js/engine/data.js";

const at = (d, h = 12, m = 0) => new Date(2026, 11, d, h, m);   // December 2026; Dec 6 and 13 are Sundays
const iso = d => d.toISOString();
const anchorNov29 = iso(new Date(2026, 10, 29));                 // Sunday 00:00, as the app stores it

test("weekBoundary: Sunday 12:00, Sunday 23:30 and Monday", () => {
  assert.equal(weekBoundary(at(6, 12)).getTime(), new Date(2026, 10, 29, 23).getTime(), "Sunday noon is still last week");
  assert.equal(weekBoundary(at(6, 22, 59)).getTime(), new Date(2026, 10, 29, 23).getTime());
  assert.equal(weekBoundary(at(6, 23, 0)).getTime(), new Date(2026, 11, 6, 23).getTime(), "23:00 starts the new week");
  assert.equal(weekBoundary(at(6, 23, 30)).getTime(), new Date(2026, 11, 6, 23).getTime());
  assert.equal(weekBoundary(at(7, 8)).getTime(), new Date(2026, 11, 6, 23).getTime(), "Monday");
  assert.equal(weekBoundary(at(12, 23, 59)).getTime(), new Date(2026, 11, 6, 23).getTime(), "Saturday night");
});

test("weekAnchor names the Sunday the training week started on", () => {
  assert.equal(weekAnchor(at(6, 12)).getTime(), new Date(2026, 10, 29).getTime());
  assert.equal(weekAnchor(at(6, 23, 30)).getTime(), new Date(2026, 11, 6).getTime());
  assert.equal(weekAnchor(at(7, 8)).getTime(), new Date(2026, 11, 6).getTime());
  assert.equal(storedAnchor(anchorNov29).getTime(), new Date(2026, 10, 29).getTime());
  // An older, non-anchor stored date maps to its calendar week as before.
  assert.equal(storedAnchor(iso(new Date(2026, 11, 2, 15))).getTime(), new Date(2026, 10, 29).getTime());
  assert.equal(addWeeks(new Date(2026, 10, 29), 2).getTime(), new Date(2026, 11, 13).getTime());
  assert.equal(weeksBetween(new Date(2026, 10, 29), new Date(2026, 11, 13)), 2);
});

test("isThisTrainingWeek uses the same boundary", () => {
  const sundayMorningLog = iso(at(6, 9));
  assert.equal(isThisTrainingWeek(sundayMorningLog, at(6, 12)), true, "Sunday's log counts toward the week that is ending");
  assert.equal(isThisTrainingWeek(sundayMorningLog, at(6, 23, 30)), false, "...and rolls off at 23:00");
  assert.equal(isThisTrainingWeek(iso(at(6, 23, 10)), at(7, 8)), true);
  assert.equal(isThisTrainingWeek(iso(at(4, 10)), at(7, 8)), false);
});

test("cycle position: Sunday before 23:00 stays in the current week", () => {
  const prog = PROGRAMS.powerlifting;
  const slots = { __cycle: { startDate: anchorNov29, lastTestLogId: null } };
  const wk = now => cyclePosition(prog, null, slots, 6, now).weekInBlock;
  assert.equal(wk(at(2)), 1, "Wednesday");
  assert.equal(wk(at(6, 12)), 1, "Sunday 12:00 is still week 1 (was week 2 before the fix)");
  assert.equal(wk(at(6, 23, 30)), 2, "Sunday 23:30 is week 2");
  assert.equal(wk(at(7, 8)), 2, "Monday");
});

test("existing week numbers are unchanged outside the Sunday 00:00-23:00 window", () => {
  // The old rule: weeks counted from Sunday 00:00 calendar weeks.
  const oldWeek = (startISO, now) => Math.round((startOfWeekSunday(now) - startOfWeekSunday(new Date(startISO))) / (7*864e5)) + 1;
  const prog = PROGRAMS.powerlifting;
  const starts = [anchorNov29, iso(new Date(2026, 10, 8)), iso(new Date(2026, 10, 18, 15, 30))];
  for(const start of starts){
    const slots = { __cycle: { startDate: start } };
    for(let h = 0; h < 24*14; h++){
      const now = new Date(2026, 11, 7, h);           // two weeks from Monday Dec 7, hourly
      const sunday = now.getDay() === 0 && now.getHours() < 23;
      const got = cyclePosition(prog, null, slots, 10, now).weekInBlock;
      const expected = Math.min(10, oldWeek(start, now) - (sunday ? 1 : 0));
      assert.equal(got, expected, `${start} at ${now}`);
    }
  }
});

test("staggered lift day: a Sunday test is part of the week that is ending", () => {
  const prog = PROGRAMS.crossfit;
  // Seed on Wednesday Dec 2: deadlift sits at week 5 of 6; its test week begins Sunday Dec 6 23:00.
  const seeded = seedProgramSlots({}, "crossfit", 6, at(2)).slotState;
  const fri = now => buildDaySessions(prog, "Friday", seeded.crossfit, 6, now)[0];
  assert.equal(fri(at(6, 12)).weekInBlock, 5);
  assert.equal(fri(at(6, 12)).role, "heavy");
  assert.equal(fri(at(6, 23, 30)).role, "test");
  // A test logged on Sunday afternoon belongs to week 5's training week, so
  // it restarts the cycle from the following week.
  const logs = [{ id: "t", date: iso(at(13, 15)), isTest: true, programKey: "crossfit", slot: "deadlift" }];
  const r = realignSlotsAfterTests(seeded, logs, prog, 6);
  assert.equal(r.slotState.crossfit.deadlift.testedWeek, iso(new Date(2026, 11, 6)));
  assert.equal(r.slotState.crossfit.deadlift.startDate, iso(new Date(2026, 11, 13)));
  assert.deepEqual(cyclePosition(prog, "deadlift", r.slotState.crossfit, 6, at(13, 16)),
    { weekInBlock: 6, totalWeeks: 6, complete: false, testWeek: true, justTested: true });
  assert.equal(cyclePosition(prog, "deadlift", r.slotState.crossfit, 6, at(13, 23, 30)).weekInBlock, 1);
});

test("todayName and localDateKey use local time", () => {
  assert.equal(todayName(at(6, 23, 30)), "Sunday");
  assert.equal(todayName(at(7, 0, 5)), "Monday");
  assert.equal(localDateKey(at(7, 0, 5)), "2026-12-07");
});
