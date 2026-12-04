// Escaping, display fallbacks and the plain-text copy for the render path.
import test from "node:test";
import assert from "node:assert/strict";
import { esc, numInput, fmtDate } from "../js/ui/html.js";
import { logName, logLine, wodBlock, buildDayCopyText } from "../js/engine/copytext.js";

// Round-trip an attribute value the way a browser parser would.
const unescape = s => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const attr = (html, name) => { const m = html.match(new RegExp(`${name}="([^"]*)"`)); return m && unescape(m[1]); };

test("esc covers quotes and ampersands", () => {
  assert.equal(esc(`a & b <i> "q" 'x'`), "a &amp; b &lt;i&gt; &quot;q&quot; &#39;x&#39;");
  assert.equal(esc(null), "");
  assert.equal(esc(0), "0");
});

test('a value containing 24" survives an attribute intact', () => {
  for(const v of ['24" box jumps', `it's "fine" & <ok>`, "50/40 cal"]){
    const html = `<input class="result-input" value="${esc(v)}"/>`;
    assert.equal(attr(html, "value"), v);
  }
  const n = numInput("f-weight", '12"', 'say "kg"');
  assert.equal(attr(n, "value"), '12"');
  assert.equal(attr(n, "placeholder"), 'say "kg"');
});

test("fmtDate never prints Invalid Date", () => {
  assert.equal(fmtDate("not a date"), "");
  assert.equal(fmtDate(undefined), "");
  assert.notEqual(fmtDate("2026-12-02T10:00:00.000Z"), "");
});

test("logName falls back instead of returning undefined", () => {
  assert.equal(logName({ type: "customWod" }), "Untitled");
  assert.equal(logName({ type: "customWod", title: "  " }), "Untitled");
  assert.equal(logName({ type: "customWod", title: "Fran" }), "Fran");
  assert.equal(logName({ type: "strength" }), "Untitled");
  assert.equal(logName({ type: "strength", title: "Bench" }), "Bench");
  assert.equal(logName({ type: "strength", exerciseName: "Back Squat" }), "Back Squat");
  assert.equal(logName(null), "Untitled");
});

test("logLine and wodBlock tolerate missing fields", () => {
  assert.equal(logLine({ type: "strength" }), "No sets recorded");
  assert.equal(logLine({ type: "strength", reps: 5, weight: 100 }), "1 x 5 @ 100kg");
  assert.equal(logLine({ type: "customWod", movements: [null, { scheme: "21-15-9" }] }), "21-15-9 - No result logged");
  assert.equal(logLine({ type: "customWod", rawText: 7 }), "No result logged");
  assert.ok(!/undefined/.test(wodBlock({ movements: [{}], result: "" })));
  assert.match(wodBlock({}), /^Untitled\n  Result: completed$/);
});

test("copy text: plain Unicode by default, no WHOOP wording", () => {
  const now = new Date(2026, 11, 2, 12);
  const logs = [{ id: "a", date: new Date(2026, 11, 2, 9).toISOString(), day: "Wednesday", type: "skill", exerciseName: "Handstand – hold", result: "3 × 30s" }];
  const journal = [{ id: "j", date: new Date(2026, 11, 2, 10).toISOString(), day: "Wednesday", text: "Felt “sharp”" }];
  const text = buildDayCopyText("Wednesday", logs, journal, null, { now });
  assert.equal(text, "Wednesday Workout\n\nHandstand – hold - 3 × 30s\n\nNotes:\nFelt “sharp”");
  assert.ok(!/whoop/i.test(text));
  assert.equal(buildDayCopyText("Wednesday", logs, journal, null, { now, ascii: true }),
    "Wednesday Workout\n\nHandstand - hold - 3  30s\n\nNotes:\nFelt \"sharp\"");
  assert.equal(buildDayCopyText("Thursday", logs, journal, null, { now }), null);
});

test("logLine shows metres and seconds for distance and time sets (release QA)", () => {
  const sd = [{ reps: 20, weight: 20 }, { reps: 20, weight: 20 }];
  assert.equal(logLine({ type: "strength", repUnit: "m", setDetails: sd }), "2 x 20m @ 20kg");
  assert.equal(logLine({ type: "accessory", repUnit: "s", setDetails: [{ reps: 30, weight: null }, { reps: 45, weight: null }] }), "30s, 45s");
  assert.equal(logLine({ type: "strength", setDetails: sd }), "2 x 20 @ 20kg");
});
