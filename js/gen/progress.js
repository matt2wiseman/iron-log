// Beginners (ux §3.1, §6.4; engine §d.2): to the user there are no blocks,
// only weight added each session and a check-in every few weeks (the X week
// the engine still places). These helpers decide the wording, not the plan.

// Is this program's level the linear one (no block length, no tests)? Hybrid
// sets strength and running levels apart; it is linear only when both are.
// A course (Intro to Lifting) is for beginners but does count its weeks and
// end in a test, so it isn't linear.
export const isLinear = (settings) => !!settings && !settings.course && settings.tier === "beginner"
  && (settings.strengthTier ?? "beginner") === "beginner" && (settings.runTier ?? "beginner") === "beginner";

// "{n} sessions in a row with every rep done" (ux §3.1): the main-lift logs
// of one plan day are a session; counting runs back from the newest session
// and stops at the first one with a missed rep. Tests and accessories don't count.
export function cleanSessionStreak(logs, programKey) {
  const days = new Map();
  for (const l of logs || []) {
    if (!l || !l.lift || l.isTest || typeof l.hitTarget !== "boolean") continue;
    if (programKey && l.programKey && l.programKey !== programKey) continue;
    const day = l.planDate || String(l.date || "").slice(0, 10);
    if (!day) continue;
    days.set(day, (days.get(day) ?? true) && l.hitTarget);
  }
  let n = 0;
  for (const day of [...days.keys()].sort().reverse()) {
    if (!days.get(day)) break;
    n++;
  }
  return n;
}
