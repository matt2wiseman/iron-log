// Owner feedback (Dec 7): logging 3 of 4 sets lost set 4 with no way back;
// the run time field had no ":"; ticks should stay on a logged card.
import test from "node:test";
import assert from "node:assert/strict";
import { rowsToLog, readSets } from "../js/engine/inputs.js";
import { formatTimeDigits, parseTime } from "../js/engine/paces.js";
import { logsFor, bestSet, setText, exerciseSummary, otherNamed } from "../js/engine/history.js";
import * as LB from "../js/engine/logbook.js";

test("rowsToLog onlyTicked: Update saves just the ticked rows, logged or newly ticked", () => {
  assert.deepEqual(rowsToLog(4, ["logged", "logged", "logged", true], true), [0, 1, 2, 3]);
  assert.deepEqual(rowsToLog(4, ["logged", false, "logged", false], true), [0, 2]);
  assert.deepEqual(rowsToLog(4, [false, false, false, false], true), []);
  // Log (not onlyTicked) still logs every row when none or all are ticked.
  assert.deepEqual(rowsToLog(3, [false, false, false]), [0, 1, 2]);
});

test("readSets onlyTicked: adding set 4 back to a 3-set log", () => {
  const rows = [{ reps: "5", weight: "100" }, { reps: "5", weight: "100" }, { reps: "5", weight: "100" }, { reps: "5", weight: "100" }];
  const r = readSets(rows, { weightRequired: true, ticks: ["logged", "logged", "logged", true], onlyTicked: true });
  assert.equal(r.errors.length, 0);
  assert.equal(r.sets.length, 4);
  const none = readSets(rows, { weightRequired: true, ticks: [false, false, false, false], onlyTicked: true });
  assert.equal(none.sets.length, 0);
  assert.match(none.errors[0].message, /Tick the sets you did/);
});

test("logging 3 of 4 then updating with 4 keeps one entry with 4 sets", () => {
  const card = { key: "2026-12-07|sq", slotId: "sq", exercise: "back-squat", name: "Back Squat", kind: "lift", lift: "squat", planDate: "2026-12-07", reps: 5 };
  const ctx = { now: "2026-12-07T10:00:00Z", day: "Monday", date: "2026-12-07" };
  const set = { reps: 5, weight: 100 };
  const first = LB.logSets({ logs: [] }, card, [set, set, set], ctx);
  assert.equal(first.logs[0].setDetails.length, 3);
  const id = first.logs[0].id;
  const upd = LB.updateSetLog({ logs: first.logs }, id, card, [set, set, set, set], { ...ctx, now: "2026-12-07T10:05:00Z" });
  assert.equal(upd.logs.length, 1);
  assert.equal(upd.logs[0].setDetails.length, 4);
  assert.equal(upd.logs[0].id, id);
});

test("formatTimeDigits: colons go in as digits are typed on a number pad", () => {
  const typed = s => [...s].reduce((v, ch) => formatTimeDigits(v + ch), "");
  assert.equal(typed("4230"), "42:30");
  assert.equal(typed("10523"), "1:05:23");
  assert.equal(typed("42"), "42");
  assert.equal(formatTimeDigits("42:30"), "42:30");    // a full keyboard's ":" is kept in place
  assert.equal(formatTimeDigits("1:05:23"), "1:05:23");
  assert.equal(formatTimeDigits("42.30"), "42:30");
  assert.equal(formatTimeDigits("4:2"), "42");          // deleting back past a colon
  assert.equal(formatTimeDigits("1234567"), "12:34:56"); // six digits at most
  assert.equal(parseTime(typed("4230")), 42 * 60 + 30);
  assert.equal(parseTime(typed("10523")), 3600 + 5 * 60 + 23);
});

test("history: last and best set per exercise; named logs by card name", () => {
  const logs = [
    { id: "a", type: "accessory", exercise: "db-row", date: "2026-12-01T10:00:00Z", setDetails: [{ reps: 10, weight: 22.5 }, { reps: 8, weight: 25 }] },
    { id: "b", type: "accessory", exercise: "db-row", date: "2026-12-04T10:00:00Z", setDetails: [{ reps: 12, weight: 22.5 }] },
    { id: "c", type: "accessory", exercise: "plank", repUnit: "s", date: "2026-12-04T10:00:00Z", setDetails: [{ reps: 45, weight: 0 }, { reps: 60, weight: 0 }] },
    { id: "d", type: "run", exercise: "run", exerciseName: "Easy run", date: "2026-12-03T07:00:00Z", result: "8 km in 45:00" },
    { id: "e", type: "conditioning", exerciseName: "Row intervals", date: "2026-12-05T07:00:00Z", result: "6 x 500m" },
    { id: "f", type: "customWod", exerciseName: "Easy run", date: "2026-12-06T07:00:00Z" },
  ];
  assert.deepEqual(logsFor(logs, { exercise: "db-row" }).map(l => l.id), ["b", "a"]);
  assert.deepEqual(bestSet(logsFor(logs, { exercise: "db-row" })), { weight: 25, reps: 8, repUnit: null, date: "2026-12-01T10:00:00Z" });
  assert.equal(setText(bestSet(logsFor(logs, { exercise: "plank" }))), "60 s");
  assert.equal(setText({ weight: 10, reps: 6 }, { added: true }), "+10 kg x 6");
  assert.equal(setText({ weight: 0, reps: 1 }), "1 rep");
  const run = exerciseSummary(logs, { name: "Easy run", types: ["run", "conditioning"] });
  assert.equal(run.count, 1);
  assert.equal(run.last.id, "d");
  assert.equal(run.best, null);
  assert.equal(exerciseSummary(logs, { exercise: "nothing" }), null);
  assert.deepEqual(otherNamed(logs, ["run", "conditioning"], ["Easy run"]), ["Row intervals"]);
});

test("store keeps a logged tick on reload and still fixes junk", async () => {
  const { repairData } = await import("../js/store.js");
  const r = repairData({ setTicks: { weekId: "2026-12-07", ticks: { "2026-12-07|sq": ["logged", true, false], "x|y": ["logged", 1, "yes"] } } });
  assert.deepEqual(r.data.setTicks.ticks["2026-12-07|sq"], ["logged", true, false]);
  assert.deepEqual(r.data.setTicks.ticks["x|y"], ["logged", true, true]);
  assert.ok(!r.repairs.some(m => m.includes("2026-12-07|sq")));
});
