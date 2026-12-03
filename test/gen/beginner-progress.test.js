// Beginners (ux §3.1, §6.4): a Progress card and check-in words, never block
// or test words; the run of clean sessions comes from the logs.
import test from "node:test";
import assert from "node:assert/strict";

const G = await import("../../js/gen/index.js");
const M = await import("../../js/ui/program-model.js");
const { PROGRAM_STRINGS } = await import("../../js/ui/strings-program.js");
const { STRINGS } = await import("../../js/ui/strings.js");

test("isLinear: beginner, and for hybrid both levels beginner", () => {
  assert.equal(G.isLinear({ tier: "beginner" }), true);
  assert.equal(G.isLinear({ tier: "intermediate" }), false);
  assert.equal(G.isLinear({ tier: "beginner", strengthTier: "beginner", runTier: "beginner" }), true);
  assert.equal(G.isLinear({ tier: "beginner", strengthTier: "intermediate", runTier: "beginner" }), false);
  assert.equal(G.isLinear(null), false);
});

test("cleanSessionStreak counts sessions back to the first missed rep", () => {
  const log = (planDate, lift, hitTarget, extra = {}) => ({ planDate, lift, hitTarget, programKey: "powerlifting", isTest: false, ...extra });
  const logs = [
    log("2026-11-16", "squat", true),
    log("2026-11-18", "squat", false),
    log("2026-11-20", "bench", true),
    log("2026-11-23", "squat", true), log("2026-11-23", "bench", true),
    log("2026-11-25", "deadlift", true),
    log("2026-11-27", "squat", true, { isTest: true }),            // a test: not a session
    log("2026-11-27", "bench", true, { programKey: "hybrid" }),    // another program
    { planDate: "2026-11-27", exercise: "db-row", hitTarget: false, programKey: "powerlifting" }, // accessory
  ];
  assert.equal(G.cleanSessionStreak(logs, "powerlifting"), 3);
  // One missed lift spoils its whole session.
  assert.equal(G.cleanSessionStreak([...logs, log("2026-11-25", "bench", false)], "powerlifting"), 0);
  assert.equal(G.cleanSessionStreak([], "powerlifting"), 0);
});

test("a beginner's status line says check-in, never test or block", () => {
  const pos = (weekIndex, layout, extra = {}) => ({ weekIndex, layout, weekType: layout[weekIndex], blockWeeks: layout.length, staggered: false, ...extra });
  const lines = [
    M.blockStatus(pos(0, "WWWWWX"), { linear: true }),
    M.blockStatus(pos(4, "WWWWWX"), { linear: true }),
    M.blockStatus(pos(5, "WWWWWX"), { linear: true }),
    M.blockStatus(pos(2, "WWDWWX"), { linear: true }),
    M.blockStatus(pos(5, "WWWWWX", { overdue: true }), { linear: true }),
  ];
  assert.deepEqual(lines.slice(0, 2), ["Check-in in 5 weeks.", "Check-in next week."]);
  assert.match(lines[2], /^Check-in week/);
  assert.equal(lines[3], "Lighter week now. Check-in in week 6.");
  for (const l of lines) assert.doesNotMatch(l, /\btest|block|1RM|max\b/i, l);
  // Block levels keep their words.
  assert.equal(M.blockStatus(pos(0, "WWWWWX")), "Test in 5 weeks.");
  // A race block has no test: the race line covers it.
  assert.equal(M.blockStatus(pos(0, "WWWDWWWWWWTR")), "");
});

test("beginner strings never say test, block or 1RM", () => {
  const all = { ...STRINGS, ...PROGRAM_STRINGS };
  const keys = Object.keys(all).filter((k) => /checkin|CheckedIn|beginner\.card|prog\.progress|summary\.beginner/.test(k));
  assert.ok(keys.length >= 15, keys.join());
  for (const k of keys) assert.doesNotMatch(all[k], /\btests?\b|\bblocks?\b|1RM/i, k);
});
