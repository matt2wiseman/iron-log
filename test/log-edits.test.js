// Fixing old entries and undoing a delete (js/engine/logbook.js), and the
// text the cards show (js/ui/html.js pretty).
import { test } from "node:test";
import assert from "node:assert/strict";
import * as LB from "../js/engine/logbook.js";
import { pretty } from "../js/ui/html.js";

const at = d => ({ now: new Date(`${d}T12:00:00.000Z`) });
const card = { kind: "lift", exercise: "bench-press", slotId: "s1", name: "Bench Press", sets: 3, reps: 5, rx: {}, planDate: "2026-12-01" };
const rows = (w, r = 5, n = 3) => Array.from({ length: n }, () => ({ reps: r, weight: w }));
const book = (logs = [], journal = []) => ({ logs, journal });

test("an entry for an earlier week goes in at its own date", () => {
  let b = book();
  for(const d of ["2026-12-08", "2026-12-15", "2026-12-01"]) b = { ...b, ...LB.logSets(b, card, rows(60), at(d)) };
  assert.deepEqual(b.logs.map(l => l.date.slice(0, 10)), ["2026-12-15", "2026-12-08", "2026-12-01"]);
});
test("undoing a delete puts the entry back where it was", () => {
  let b = book();
  for(const d of ["2026-12-01", "2026-12-08", "2026-12-15"]) b = { ...b, ...LB.logSets(b, card, rows(60), at(d)) };
  const before = b.logs, gone = b.logs[1];
  b = { ...b, ...LB.deleteLog(b, gone.id) };
  assert.equal(b.logs.length, 2);
  assert.deepEqual(LB.restoreLog(b, gone, 1).logs, before);
});
test("restoring an entry that still exists puts its old numbers back", () => {
  let b = book(); b = { ...b, ...LB.logSets(b, card, rows(60), at("2026-12-01")) };
  const old = b.logs[0];
  b = { ...b, ...LB.editSetLog(b, old.id, rows(65), at("2026-12-20")) };
  assert.equal(b.logs[0].weight, 65);
  assert.equal(b.logs[0].date, old.date);
  assert.ok(b.logs[0].editedAt);
  assert.deepEqual(LB.restoreLog(b, old).logs, [old]);
});
test("a set can be added back to an old entry", () => {
  let b = book(); b = { ...b, ...LB.logSets(b, { ...card, sets: 4 }, rows(60, 5, 3), at("2026-12-01")) };
  const id = b.logs[0].id;
  b = { ...b, ...LB.editSetLog(b, id, rows(60, 5, 4), at("2026-12-02")) };
  assert.equal(b.logs[0].setDetails.length, 4);
});
test("a deleted note comes back in place", () => {
  let b = book();
  b = { ...b, ...LB.addJournal(b, "one", at("2026-12-01")) };
  b = { ...b, ...LB.addJournal(b, "two", at("2026-12-02")) };
  const before = b.journal, gone = b.journal[1];
  b = { ...b, ...LB.deleteJournal(b, gone.id) };
  assert.deepEqual(LB.restoreJournal(b, gone, 1).journal, before);
});
test("prescriptions read cleanly", () => {
  assert.equal(pretty("5 x 4 @ 72.5kg (RIR 2.5)"), "5 \u00d7 4 @ 72.5 kg");
  assert.equal(pretty("+20 kg x 9"), "+20 kg \u00d7 9");
  assert.equal(pretty(null), "");
});
