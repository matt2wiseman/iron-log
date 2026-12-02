// Typed-number validation, ticked-row logging and editing accessory logs.
import test from "node:test";
import assert from "node:assert/strict";
import { parseDecimal, checkReps, checkWeight, checkOneRM, rowsToLog, readSets, LIMITS } from "../js/engine/inputs.js";
import { logStrength, logAccessory, updateSetLog } from "../js/engine/logbook.js";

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

const ctx = { day: "Monday", now: new Date(2026, 11, 2, 10), prog: null, total: 6 };
const empty = () => ({ logs: [], oneRMs: { squat: 100 }, prs: [], slotState: {}, run10k: null, journal: [] });
const withPatch = (book, patch) => ({ ...book, ...patch });

test("ticked subset: logs only those sets and hitTarget reflects it", () => {
  const ex = { id: "p:Monday:squat", name: "Back Squat", lift: "squat", sets: 4, reps: 5, type: "strength" };
  const rows = [1, 2, 3, 4].map(() => ({ reps: "5", weight: "80" }));
  const some = readSets(rows, { ticks: [true, true, true, false] });
  const p1 = logStrength(empty(), ex, some.sets, { ...ctx, id: "a" });
  assert.equal(p1.logs[0].sets, 3);
  assert.equal(p1.logs[0].hitTarget, false, "3 of 4 sets is not the target");
  const all = readSets(rows, { ticks: [true, true, true, true] });
  assert.equal(logStrength(empty(), ex, all.sets, { ...ctx, id: "b" }).logs[0].hitTarget, true);
  const none = readSets(rows, { ticks: [false, false, false, false] });
  assert.equal(none.sets.length, 4, "nothing ticked logs every row");
});

test("editing an accessory log re-applies its estimated max", () => {
  const ex = { id: "p:Monday:db-row", name: "DB Row", movement: "db-row", sets: 3, reps: 10, type: "accessory" };
  let book = empty();
  book = withPatch(book, logAccessory(book, ex, [{ reps: 10, weight: 30 }], { ...ctx, id: "acc" }));
  assert.equal(book.oneRMs["db-row"], 40);
  assert.equal(book.prs.length, 1);
  // Correct a typo upward: the estimate follows.
  book = withPatch(book, updateSetLog(book, "acc", ex, [{ reps: 10, weight: 36 }], ctx));
  assert.equal(book.oneRMs["db-row"], 48);
  assert.equal(book.prs.length, 1);
  assert.equal(book.prs[0].weight, 36);
  // Correct it back down: the old estimate is reverted, then re-applied at the new weight.
  book = withPatch(book, updateSetLog(book, "acc", ex, [{ reps: 10, weight: 24 }], ctx));
  assert.equal(book.oneRMs["db-row"], 32);
  assert.equal(book.prs.length, 1);
  // Carries and no-estimate accessories still get none.
  const carry = { ...ex, id: "p:Monday:carry", movement: "carry", repUnit: "m" };
  let b2 = withPatch(empty(), logAccessory(empty(), carry, [{ reps: 40, weight: 50 }], { ...ctx, id: "c" }));
  b2 = withPatch(b2, updateSetLog(b2, "c", carry, [{ reps: 40, weight: 60 }], ctx));
  assert.equal(b2.prs.length, 0);
});

test("journal notes can be edited and deleted", async () => {
  const { addJournal, updateJournal, deleteJournal } = await import("../js/engine/logbook.js");
  let book = { journal: [] };
  book = { ...book, ...addJournal(book, "Felt good", { ...ctx, id: "j1" }) };
  book = { ...book, ...addJournal(book, "Knee tight", { ...ctx, id: "j2" }) };
  const ed = updateJournal(book, "j1", "  Felt great  ", { now: new Date(2026, 11, 2, 11) });
  assert.equal(ed.journal.find(j => j.id === "j1").text, "Felt great");
  assert.ok(ed.journal.find(j => j.id === "j1").editedAt);
  assert.equal(ed.journal.length, 2);
  assert.equal(updateJournal(book, "j1", "   ", ctx), null, "an empty edit is refused");
  assert.equal(updateJournal(book, "nope", "x", ctx), null);
  assert.deepEqual(deleteJournal(book, "j2").journal.map(j => j.id), ["j1"]);
  assert.equal(deleteJournal(book, "nope"), null);
});
