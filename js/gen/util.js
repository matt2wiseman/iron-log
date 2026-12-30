// Small shared helpers for js/gen. Pure, no clock.
export const TIERS = ["beginner", "intermediate", "advanced", "elite"];
export const tierIndex = (t) => TIERS.indexOf(t);
export const minTier = (a, b) => TIERS[Math.min(tierIndex(a), tierIndex(b))];
export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const WEEKDAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const PROGRAM_KEYS = ["crossfit", "crossfitClass", "hyrox", "powerlifting", "strength", "hybrid", "intro"];

export const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
export const round1 = (x) => Math.round(x * 10) / 10;
export const round2 = (x) => Math.round(x * 100) / 100;
export const round4 = (x) => Math.round(x * 10000) / 10000;
export const r05 = (x) => Math.round(x * 2) / 2;               // nearest half (RIR)
export const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b), n = s.length;
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
};
export const clone = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
export const isObj = (x) => x !== null && typeof x === "object" && !Array.isArray(x);

// Small stable hash for memo keys.
export function memo(map, key, fn, max = 500) {
  if (map.has(key)) return map.get(key);
  const v = fn();
  if (map.size >= max) map.delete(map.keys().next().value);
  map.set(key, v);
  return v;
}
