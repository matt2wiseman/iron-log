// Typed-number validation and reading set rows. Logging them is in
// logbook.test.js.
import test from "node:test";
import assert from "node:assert/strict";
import { parseDecimal, checkReps, checkWeight, checkOneRM, rowsToLog, readSets, LIMITS } from "../js/engine/inputs.js";

test("parseDecimal rejects malformed numbers instead of converting them", () => {
  for(const [raw, v] of [["12", 12], ["12.5", 12.5], [".5", 0.5], ["0.5", 0.5], ["12.", 12], ["12,5", 12.5], [" 7 ", 7]]){
    assert.deepEqual(parseDecimal(raw), { empty: false, value: v, valid: true }, raw);
  }
  for(const raw of ["12.5.5", "1e3", "abc", "-5", "5kg", "1..2", "."]) assert.equal(parseDecimal(raw).valid, false, raw);
  assert.equal(parseDecimal("").empty, true);
  assert.equal(parseDecimal(undefined).empty, true);
});

test("reps: whole numbers 1-100, unless metres or seconds", () => {
  assert.deepEqual(checkReps("5"), { value: 5 });
  assert.deepEqual(checkReps(""), { value: null });
  assert.match(checkReps("0").error, /between 1 and 100/);
  assert.match(checkReps("101").error, /between 1 and 100/);
  assert.match(checkReps("5.5").error, /whole number/);
  assert.match(checkReps("12.5.5").error, /isn't a number/);
  assert.deepEqual(checkReps("40", "m"), { value: 40 });
  assert.deepEqual(checkReps("200", "m"), { value: 200 }, "a 200 m carry is fine");
  assert.deepEqual(checkReps("32.5", "s"), { value: 32.5 });
  assert.match(checkReps(String(LIMITS.unitMax + 1), "m").error, /metres/);
});

test("weight 0-500 kg and 1RMs 0-500", () => {
  assert.deepEqual(checkWeight(""), { value: 0 });
  assert.deepEqual(checkWeight("0"), { value: 0 });
  assert.deepEqual(checkWeight("500"), { value: 500 });
  assert.match(checkWeight("500.5").error, /500 kg or less/);
  assert.match(checkWeight("12.5.5").error, /isn't a weight/);
  assert.deepEqual(checkOneRM("142.5"), { value: 142.5 });
  assert.match(checkOneRM("1425").error, /500 kg or less/);
  assert.match(checkOneRM("1,2,3").error, /isn't a number/);
});

test("rowsToLog: only ticked rows when some (not all) are ticked", () => {
  assert.deepEqual(rowsToLog(4, []), [0, 1, 2, 3]);
  assert.deepEqual(rowsToLog(4, [true, false, true, false]), [0, 2]);
  assert.deepEqual(rowsToLog(4, [true, true, true, true]), [0, 1, 2, 3]);
  assert.deepEqual(rowsToLog(3, null), [0, 1, 2]);
});

test("readSets: errors name the set; empty Log says so", () => {
  const rows = [{ reps: "5", weight: "100" }, { reps: "5", weight: "12.5.5" }, { reps: "", weight: "" }];
  const r = readSets(rows);
  assert.deepEqual(r.errors, [{ row: 1, field: "weight", message: "Set 2: \"12.5.5\" isn't a weight" }]);
  assert.deepEqual(readSets([{ reps: "5", weight: "100" }, { reps: "", weight: "" }]).sets, [{ reps: 5, weight: 100 }]);
  assert.match(readSets([{ reps: "", weight: "" }]).errors[0].message, /at least one set/);
  const ticked = readSets([{ reps: "5", weight: "100" }, { reps: "", weight: "" }], { ticks: [false, true] });
  assert.match(ticked.errors[0].message, /ticked sets have no reps/);
  assert.deepEqual(readSets([{ reps: "8" }], {}).sets, [{ reps: 8, weight: 0 }], "bodyweight rows have no weight field");
});


test("readSets: a blank weight is an error where a weight is needed; 0 is accepted (REVIEW)", () => {
  const r = readSets([{ reps: "5", weight: "" }, { reps: "5", weight: "0" }, { reps: "", weight: "" }], { weightRequired: true });
  assert.deepEqual(r.errors.map(e => [e.row, e.field]), [[0, "weight"]]);
  assert.match(r.errors[0].message, /^Set 1: enter the weight/);
  assert.deepEqual(readSets([{ reps: "5", weight: "0" }], { weightRequired: true }).sets, [{ reps: 5, weight: 0 }]);
  assert.deepEqual(readSets([{ reps: "8" }], { weightRequired: true }).sets, [{ reps: 8, weight: 0 }], "bodyweight rows have no weight field");
  assert.deepEqual(readSets([{ reps: "5", weight: "" }]).sets, [{ reps: 5, weight: 0 }], "added-load rows: blank is bodyweight only");
});
