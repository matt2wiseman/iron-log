// Parsed-WOD validation, the API client's error messages, and WOD history links.
import test from "node:test";
import assert from "node:assert/strict";
import { normalizeParsedWod, findWodHistoryLog, wodLogFields, rxKg } from "../js/engine/wod.js";
import { logWod, updateWodLog } from "../js/engine/logbook.js";
import { parseWod, MAX_WOD_CHARS } from "../js/api.js";

test("normalizeParsedWod coerces and defaults", () => {
  const r = normalizeParsedWod({ title: " Fran ", format: "For Time", timeCap: 10, movements: [
    { name: "Thruster", scheme: "21-15-9", load: 42.5 }, { name: "Pull-up" }, null, { scheme: "x" }, { name: 7, scheme: ["a"] }, "Run" ] });
  // A load with no unit is kept as the prescription but isn't read as kg.
  assert.deepEqual(r.wod, { title: "Fran", format: "For Time", timeCap: "10", notes: null, movements: [
    { name: "Thruster", scheme: "21-15-9", load: "", rx: "42.5" }, { name: "Pull-up", scheme: "", load: "" }, { name: "7", scheme: "", load: "" } ] });
  assert.equal(normalizeParsedWod({ movements: [{ name: "Row" }] }).wod.title, "Custom WOD");
  assert.match(normalizeParsedWod(null).error, /didn't send back a workout/);
  assert.match(normalizeParsedWod([1]).error, /didn't send back a workout/);
  assert.match(normalizeParsedWod({ title: "x", movements: "lots" }).error, /any movements/);
});

test("rxKg reads a kg prescription without guessing", () => {
  assert.equal(rxKg("43/30kg", "male"), "43");
  assert.equal(rxKg("43/30kg", "female"), "30");
  assert.equal(rxKg("43/30kg", null), "", "a pair needs to know which side is yours");
  assert.equal(rxKg("43/30kg"), "");
  assert.equal(rxKg("43kg/30kg", "female"), "30");
  assert.equal(rxKg("24 / 16 KG", "male"), "24");
  assert.equal(rxKg("22,5/15kg", "male"), "22.5");
  assert.equal(rxKg("20kg", null), "20", "one value fits everyone");
  assert.equal(rxKg("20/20kg", null), "20");
  assert.equal(rxKg(" 42.5 kg "), "42.5");
  for(const rx of ["95/65#", "95/65 lb", "95/65", "42.5", '24"/20"', "2x22.5/15kg", "1.5/1 pood", "75%", "BW", "15/12 cal", "", null, 7]){
    assert.equal(rxKg(rx, "male"), "", `${rx} isn't read as kg`);
  }
});

test("normalizeParsedWod keeps the server's load as rx and prefills kg where it can", () => {
  const p = { title: "Mixed", movements: [
    { name: "Thruster", scheme: "21-15-9", load: "43/30kg" },
    { name: "Power Clean", scheme: "3", load: "95/65#" },
    { name: "Box Jump", scheme: "15", load: '24"/20"' },
    { name: "Wall Ball", scheme: "20", load: "9/6kg" },
    { name: "Pull-up", scheme: "21-15-9", load: "10kg" },
    { name: "Row", scheme: "500m", load: "" },
    { name: "Run", scheme: "1km" } ] };
  const moves = sex => normalizeParsedWod(p, { sex }).wod.movements;
  assert.deepEqual(moves("female"), [
    { name: "Thruster", scheme: "21-15-9", load: "30", rx: "43/30kg" },
    { name: "Power Clean", scheme: "3", load: "", rx: "95/65#" },
    { name: "Box Jump", scheme: "15", load: "", rx: '24"/20"' },
    { name: "Wall Ball", scheme: "20", load: "6", rx: "9/6kg" },
    { name: "Pull-up", scheme: "21-15-9", load: "", rx: "10kg" },   // no weight box for it, so nothing hidden is prefilled
    { name: "Row", scheme: "500m", load: "" },
    { name: "Run", scheme: "1km", load: "" } ]);
  assert.deepEqual(moves("male").map(m => m.load), ["43", "", "", "9", "", "", ""]);
  assert.deepEqual(moves(null).map(m => m.load), ["", "", "", "", "", "", ""]);
  assert.deepEqual(normalizeParsedWod(p).wod.movements.map(m => m.rx || ""), ["43/30kg", "95/65#", '24"/20"', "9/6kg", "10kg", "", ""]);
});

const reply = (status, body, raw) => async () => ({ ok: status < 300, status, json: async () => raw !== undefined ? JSON.parse(raw) : body });

test("parseWod turns every failure into a friendly sentence", async () => {
  assert.match((await parseWod("x", async () => { throw new TypeError("Failed to fetch"); })).error, /Couldn't reach/);
  assert.match((await parseWod("x", reply(200, null, "<html>"))).error, /unreadable/);
  assert.match((await parseWod("x", reply(200, null))).error, /didn't send back a workout/);
  assert.match((await parseWod("x", reply(200, { title: "A", movements: [{}] }))).error, /any movements/);
  assert.match((await parseWod("x", reply(413, { error: "Too long" }))).error, /too long/);
  assert.match((await parseWod("x", reply(500, null, "Internal"))).error, /isn't available/);
  assert.equal((await parseWod("x", reply(502, { error: "Couldn't parse WOD" }))).error, "Couldn't parse WOD");
  assert.equal((await parseWod("x", reply(200, { title: "A", movements: [{ name: "Row" }] }))).wod.title, "A");
  assert.match((await parseWod("x", reply(504, { error: "The WOD reader took too long to answer. Try again in a moment." }))).error, /took too long/);
  const fran = reply(200, { title: "Fran", movements: [{ name: "Thruster", scheme: "21-15-9", load: "43/30kg" }] });
  assert.deepEqual((await parseWod("x", fran, { sex: "male" })).wod.movements, [{ name: "Thruster", scheme: "21-15-9", load: "43", rx: "43/30kg" }]);
  assert.equal((await parseWod("x", fran)).wod.movements[0].load, "", "no profile sex: nothing prefilled from a pair");
  let called = false;
  assert.match((await parseWod("x".repeat(MAX_WOD_CHARS + 1), async () => { called = true; })).error, /too long/);
  assert.equal(called, false, "an over-long WOD isn't sent");
});

test("WOD history: edits update the linked entry instead of duplicating it", () => {
  const ctx = { day: "Monday", now: new Date(2026, 11, 2, 10), id: "w1", date: "2026-11-30" };
  const w = { title: "Fran", format: "For Time", movements: [{ name: "Thruster", scheme: "21-15-9", load: "42.5" }], rawText: "fran", result: "5:12" };
  const { id, patch } = logWod({ logs: [] }, w, ctx);
  assert.equal(id, "w1");
  assert.deepEqual(patch.logs[0], { id: "w1", schema: 2, date: ctx.now.toISOString(), day: "Monday", planDate: "2026-11-30", type: "customWod", ...wodLogFields(w) });
  const dayWod = { ...w, savedToHistory: true, historyLogId: id };
  const always = () => true;
  assert.equal(findWodHistoryLog(patch.logs, "Monday", dayWod, always).id, "w1");
  const edited = updateWodLog({ logs: patch.logs }, id, { ...w, result: "4:59" }, { now: new Date(2026, 11, 2, 11) });
  assert.equal(edited.logs.length, 1);
  assert.equal(edited.logs[0].result, "4:59");
  assert.ok(edited.logs[0].editedAt);
  assert.equal(updateWodLog({ logs: [] }, "gone", w, ctx), null);
  assert.equal(findWodHistoryLog([], "Monday", dayWod, always), null, "a deleted entry is no longer linked");
  assert.equal(findWodHistoryLog(patch.logs, "Monday", { ...w, savedToHistory: false }, always), null);
  // Saved before historyLogId existed: matched on day and title this week.
  const legacy = { ...w, savedToHistory: true };
  assert.equal(findWodHistoryLog(patch.logs, "Monday", legacy, always).id, "w1");
  assert.equal(findWodHistoryLog(patch.logs, "Tuesday", legacy, always), null);
  assert.equal(findWodHistoryLog(patch.logs, "Monday", legacy, () => false), null);
});
