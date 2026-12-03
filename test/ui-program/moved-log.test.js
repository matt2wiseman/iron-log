// A session moved to another day after it was logged keeps its log (ux §3.3
// "Logged sessions keep their tick"), and a plan or layout change never
// touches a log.
process.env.TZ = "Europe/London";

import test from "node:test";
import assert from "node:assert/strict";

const G = await import("../../js/gen/index.js");
const LB = await import("../../js/engine/logbook.js");

const at = "2026-11-16T09:00:00.000Z";
const s = { tier: "intermediate", blockWeeks: 6, daysPerWeek: 4, preferredWeekdays: [0, 1, 3, 4], templateSet: "standard", loadSet: "men" };
const profile = { ...G.defaultProfile(), bodyweightKg: 85, sex: "male", activeProgram: "powerlifting", programs: { powerlifting: s } };
const st = { program: "powerlifting", events: [{ type: "start", at, weekId: "2026-11-16" }], swaps: [], layoutOverrides: {} };
const cardOn = (state, date) => { const d = G.sessionsForDate(state, profile, null, [], date); return LB.cardFor(d, d.sessions[0], d.sessions[0].parts[0]); };

test("a logged session moved to another day this week keeps its log; other weeks and slots don't match", () => {
  const mon = cardOn(st, "2026-11-30");
  const log = { id: "a", exerciseId: mon.slotId, planDate: mon.planDate, date: "2026-11-30T18:00:00.000Z", day: "Monday" };
  // Monday's session moves to Wednesday.
  const layout = G.dayLayoutFor(st, s);
  const moved = layout.map(d => d.slice()); moved[2] = moved[0]; moved[0] = [];
  const st2 = G.saveLayout(st, profile, moved).state;
  const wed = cardOn(st2, "2026-12-02");
  assert.equal(wed.slotId, mon.slotId);
  assert.equal(LB.logForCard([log], wed).id, "a");
  assert.equal(LB.logForCard([log], cardOn(st2, "2026-12-09")), null, "next week's Wednesday is a new session");
  const tue = cardOn(st2, "2026-12-01");
  assert.equal(LB.logForCard([log], tue), null, "another slot");
  // An exact plan-date match still wins.
  const exact = { ...log, id: "b", planDate: "2026-12-02" };
  assert.equal(LB.logForCard([log, exact], wed).id, "b");
});
