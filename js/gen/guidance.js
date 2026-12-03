// Plain-words guidance for plan choices: the block length we recommend for a
// level, and (below) what each training-day count looks like.

import { dataOf } from "./context.js";

// Recommended block length per level, in weeks. Any length from 4 to 12 is
// still allowed; this is advice, not a limit. From the research docs:
// - intermediate 6-8: deloads go in at 3:1 or 4:1 from 7 weeks
//   (strength-hypertrophy.md §B, "Deload rhythm"); CrossFit and Hyrox default
//   to 8 "so they get one deload" (crossfit-hyrox.md B1, B2); a test every
//   5-6 weeks is already more often than strong lifters test (s-h §A).
// - advanced 8-10: default 8 weeks (c-h B1); the true-max option and its taper
//   week need a block of 8+ weeks (s-h "True-max option").
// - elite 10-12: default 10 weeks (c-h B1); a two-week taper from 10 weeks and a
//   true max no more than once per 12 weeks (s-h "Deload rhythm", "True-max option").
// Beginners have none: they add weight each session (engine §d.2).
export const RECOMMENDED_BLOCK_WEEKS = { intermediate: [6, 8], advanced: [8, 10], elite: [10, 12] };

// { min, max, suggested } for a program and level, or null for beginners.
// `suggested` is the program's default length, moved into the range when the
// program has no default of its own for that level.
export function recommendedBlockWeeks(programKey, tier, { data } = {}) {
  const range = RECOMMENDED_BLOCK_WEEKS[tier];
  if (!range) return null;
  const [min, max] = range;
  const def = dataOf(data).programs[programKey]?.tiers?.[tier]?.defaultBlockWeeks;
  const suggested = def == null ? min : Math.min(max, Math.max(min, def));
  return { min, max, suggested };
}

// ---------------------------------------------------------------- day counts
// One line per program x level x day count, from the template's sessions:
// "4 days: 2 lower, 2 upper, 1 run". A session can add more than one item
// (strength + a run); the counts are sessions, not days.

const LOWER = new Set(["squat", "frontSquat", "deadlift", "hinge"]);
const UPPER = new Set(["bench", "ohp", "press", "pull", "horizontalPush", "verticalPush", "verticalPull", "horizontalPull"]);
const OLYMPIC = new Set(["oly1", "oly2"]);   // hybrid's olympicPull is power work inside a strength day
const ROLE_RANK = ["heavy", "medium", "volume", "light"];

// [singular, plural], in the order they're listed.
export const DAY_WORDS = {
  lower: ["lower", "lower"], upper: ["upper", "upper"], fullBody: ["full body", "full body"], olympic: ["Olympic", "Olympic"],
  accessory: ["accessory", "accessory"],
  run: ["run", "runs"], compromisedRun: ["compromised run", "compromised runs"], intervals: ["interval session", "interval sessions"],
  metcon: ["metcon", "metcons"], stations: ["station session", "station sessions"], erg: ["erg session", "erg sessions"],
  raceSim: ["race simulation", "race simulations"], easyCardio: ["easy cardio", "easy cardio"],
  skill: ["skill", "skill"], recovery: ["recovery", "recovery"],
};

// What a conditioning template is, in those words.
const COND_WORD = {
  cfSprintCouplet: "metcon", cfMediumTriplet: "metcon", cfLongChipper: "metcon", cfGymnasticsEMOM: "metcon", cfBarbellCycling: "metcon",
  cfSprintIntervals: "intervals", cfEngineIntervals: "intervals", cfZone2Long: "easyCardio", cfCompSim: "raceSim",
  hyxCompromised: "compromisedRun", hyxSim: "raceSim", hyxSledPush: "stations", hyxSledPull: "stations", hyxWallBalls: "stations",
  hyxFarmers: "stations", hyxErgThreshold: "erg", hyxErgEasy: "erg", hyxRaceWeek: "run",
};
function condWord(key, tpl) {
  if (COND_WORD[key]) return COND_WORD[key];
  const tags = new Set(tpl?.tags || []);
  if (tpl?.type === "run") return "run";
  if (tags.has("raceSim")) return "raceSim";
  if (tags.has("glycolytic")) return "metcon";
  if (tags.has("aerobicEasy")) return "easyCardio";
  return "intervals";
}

// The items one session adds, e.g. ["lower", "run"].
export function sessionItems(program, sessionKey) {
  const x = program.sessions[sessionKey];
  if (!x) return [];
  const parts = x.parts || [];
  const out = new Set();
  // The session's lead lifts: those with the hardest role in it (heavy, then
  // medium, volume, light). Olympic lifts lead only when nothing else is as hard.
  const lifts = parts.filter((p) => p.kind === "lift" && p.lift);
  const rank = (p) => { const i = ROLE_RANK.indexOf(p.role); return i < 0 ? ROLE_RANK.length : i; };
  const isOly = (p) => OLYMPIC.has(p.lift) || p.lift === "olympicPull";
  const top = Math.min(...lifts.map(rank));
  const lead = lifts.filter((p) => rank(p) === top);
  const pick = lead.some((p) => !isOly(p)) ? lead.filter((p) => !isOly(p)) : lead.some(isOly) && OLYMPIC.has(lead.find(isOly).lift) ? [] : lifts.filter((p) => !isOly(p));
  const lower = pick.some((p) => LOWER.has(p.lift)), upper = pick.some((p) => UPPER.has(p.lift));
  if (lower && upper) out.add("fullBody");
  else if (lower) out.add("lower");
  else if (upper) out.add("upper");
  else if (lifts.length) out.add("olympic");
  for (const p of parts) {
    if (p.kind === "run") out.add(p.run === "crossTrain" ? "easyCardio" : "run");
    else if (p.kind === "conditioning") out.add(condWord(p.template, program.conditioning?.[p.template]));
  }
  if (!out.size) {
    if (parts.some((p) => p.kind === "skill")) out.add("skill");
    else if (parts.some((p) => p.kind === "accessory")) out.add("accessory");
    else out.add("recovery");
  }
  return [...out];
}

// "4 days: 2 lower, 2 upper, 1 run" for a program, level and day count
// (null when the level has no template for that count).
export function describeDays(programKey, tier, days, { templateSet, data } = {}) {
  const p = dataOf(data).programs[programKey];
  const set = templateSet && templateSet !== "standard" ? p.templateSets?.[templateSet] : null;
  const id = set ? set.templates?.[days] : p.tiers[tier]?.templates?.[days];
  const tpl = id && p.templates[id];
  if (!tpl) return null;
  const counts = {};
  for (const e of tpl.entries) for (const it of sessionItems(p, e.session)) counts[it] = (counts[it] || 0) + 1;
  const list = Object.keys(DAY_WORDS).filter((k) => counts[k]).map((k) => `${counts[k]} ${DAY_WORDS[k][counts[k] === 1 ? 0 : 1]}`);
  return `${days} ${days === 1 ? "day" : "days"}: ${list.join(", ")}`;
}
