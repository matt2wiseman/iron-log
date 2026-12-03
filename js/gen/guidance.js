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
