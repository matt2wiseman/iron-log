// Training-week boundary: Sunday 23:00 local for everything.
// Dates are built with local constructors, so this runs in any time zone.
import test from "node:test";
import assert from "node:assert/strict";
import { weekBoundary, isThisTrainingWeek, todayName, localDateKey } from "../js/engine/dates.js";
import { weekIdAt, planDateKey } from "../js/gen/index.js";

const at = (d, h = 12, m = 0) => new Date(2026, 11, d, h, m);   // December 2026; Dec 6 and 13 are Sundays
const iso = d => d.toISOString();

test("weekBoundary: Sunday 12:00, Sunday 23:30 and Monday", () => {
  assert.equal(weekBoundary(at(6, 12)).getTime(), new Date(2026, 10, 29, 23).getTime(), "Sunday noon is still last week");
  assert.equal(weekBoundary(at(6, 22, 59)).getTime(), new Date(2026, 10, 29, 23).getTime());
  assert.equal(weekBoundary(at(6, 23, 0)).getTime(), new Date(2026, 11, 6, 23).getTime(), "23:00 starts the new week");
  assert.equal(weekBoundary(at(6, 23, 30)).getTime(), new Date(2026, 11, 6, 23).getTime());
  assert.equal(weekBoundary(at(7, 8)).getTime(), new Date(2026, 11, 6, 23).getTime(), "Monday");
  assert.equal(weekBoundary(at(12, 23, 59)).getTime(), new Date(2026, 11, 6, 23).getTime(), "Saturday night");
});

test("isThisTrainingWeek uses the same boundary", () => {
  const sundayMorningLog = iso(at(6, 9));
  assert.equal(isThisTrainingWeek(sundayMorningLog, at(6, 12)), true, "Sunday's log counts toward the week that is ending");
  assert.equal(isThisTrainingWeek(sundayMorningLog, at(6, 23, 30)), false, "...and rolls off at 23:00");
  assert.equal(isThisTrainingWeek(iso(at(6, 23, 10)), at(7, 8)), true);
  assert.equal(isThisTrainingWeek(iso(at(4, 10)), at(7, 8)), false);
});

test("the screens' week boundary and the program engine's week ids agree", () => {
  // Hourly for two weeks: a moment is in the screens' training week exactly
  // when the engine puts it in the same week id as "now".
  for(let h = 0; h < 24 * 14; h++){
    const t = new Date(2026, 10, 29, h);
    const boundary = weekBoundary(t);
    const startId = weekIdAt(new Date(boundary.getTime() + 60e3));
    assert.equal(weekIdAt(t), startId, `${t}`);
    assert.equal(weekIdAt(new Date(boundary.getTime() - 60e3)) < startId, true, `${t} previous week`);
  }
  assert.equal(planDateKey(at(6, 22, 59)), "2026-12-06", "Sunday before 23:00 shows Sunday");
  assert.equal(planDateKey(at(6, 23, 0)), "2026-12-07", "from 23:00 Today shows Monday");
  assert.equal(weekIdAt(at(6, 23, 0)), "2026-12-07");
});

test("todayName and localDateKey use local time", () => {
  assert.equal(todayName(at(6, 23, 30)), "Sunday");
  assert.equal(todayName(at(7, 0, 5)), "Monday");
  assert.equal(localDateKey(at(7, 0, 5)), "2026-12-07");
});
