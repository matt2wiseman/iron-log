// Parsed-WOD validation, the API client's error messages, and WOD history links.
import test from "node:test";
import assert from "node:assert/strict";
import { normalizeParsedWod, findWodHistoryLog, wodLogFields } from "../js/engine/wod.js";
import { logWod, updateWodLog } from "../js/engine/logbook.js";
import { parseWod, MAX_WOD_CHARS } from "../js/api.js";

test("normalizeParsedWod coerces and defaults", () => {
  const r = normalizeParsedWod({ title: " Fran ", format: "For Time", timeCap: 10, movements: [
    { name: "Thruster", scheme: "21-15-9", load: 42.5 }, { name: "Pull-up" }, null, { scheme: "x" }, { name: 7, scheme: ["a"] }, "Run" ] });
  assert.deepEqual(r.wod, { title: "Fran", format: "For Time", timeCap: "10", notes: null, movements: [
    { name: "Thruster", scheme: "21-15-9", load: "42.5" }, { name: "Pull-up", scheme: "", load: "" }, { name: "7", scheme: "", load: "" } ] });
  assert.equal(normalizeParsedWod({ movements: [{ name: "Row" }] }).wod.title, "Custom WOD");
  assert.match(normalizeParsedWod(null).error, /didn't send back a workout/);
  assert.match(normalizeParsedWod([1]).error, /didn't send back a workout/);
  assert.match(normalizeParsedWod({ title: "x", movements: "lots" }).error, /any movements/);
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
  let called = false;
  assert.match((await parseWod("x".repeat(MAX_WOD_CHARS + 1), async () => { called = true; })).error, /too long/);
  assert.equal(called, false, "an over-long WOD isn't sent");
});

test("WOD history: edits update the linked entry instead of duplicating it", () => {
  const ctx = { day: "Monday", now: new Date(2026, 11, 2, 10), id: "w1" };
  const w = { title: "Fran", format: "For Time", movements: [{ name: "Thruster", scheme: "21-15-9", load: "42.5" }], rawText: "fran", result: "5:12" };
  const { id, patch } = logWod({ logs: [] }, w, ctx);
  assert.equal(id, "w1");
  assert.deepEqual(patch.logs[0], { id: "w1", date: ctx.now.toISOString(), day: "Monday", type: "customWod", ...wodLogFields(w) });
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
