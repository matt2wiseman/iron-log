// Calendar helpers for js/gen (engine.md §k.4, §k.5).
//
// Dates are local calendar dates "YYYY-MM-DD". Week arithmetic runs on those
// keys through UTC midnights, never on Date milliseconds across local time, so
// a DST change can never shift a week. A training week runs Sunday 23:00 ->
// Sunday 23:00 local; its id is the date of its Monday.
//
// Nothing here reads the clock: callers pass `now`.

const KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_DAY = 86400000;

export const isDateKey = (s) => typeof s === "string" && KEY_RE.test(s);
const pad = (n) => String(n).padStart(2, "0");

// Local calendar date of a moment.
export function localDateKey(date) {
  const d = new Date(date);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function keyToUtc(key) {
  const m = KEY_RE.exec(key);
  if (!m) throw new Error(`bad date key ${key}`);
  return Date.UTC(+m[1], +m[2] - 1, +m[3]);
}
function utcToKey(ms) {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export const addDays = (key, n) => utcToKey(keyToUtc(key) + n * MS_DAY);
export const addWeeks = (key, n) => addDays(key, 7 * n);
export const daysBetween = (a, b) => Math.round((keyToUtc(b) - keyToUtc(a)) / MS_DAY);
// Whole weeks from a to b (both "YYYY-MM-DD"; rounded, §k.5).
export const weeksBetween = (a, b) => Math.round((keyToUtc(b) - keyToUtc(a)) / (7 * MS_DAY));
// 0 = Monday ... 6 = Sunday.
export const weekdayOf = (key) => (new Date(keyToUtc(key)).getUTCDay() + 6) % 7;
export const mondayOf = (key) => addDays(key, -weekdayOf(key));
export const compareKeys = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// The calendar date whose plan "today" shows at moment `now`: from Sunday
// 23:00 the next week has started, so Today shows Monday (§k.4).
export function planDateKey(now) {
  if (isDateKey(now)) return now;
  const d = new Date(now);
  const key = localDateKey(d);
  return d.getDay() === 0 && d.getHours() >= 23 ? addDays(key, 1) : key;
}

// Training week id (Monday "YYYY-MM-DD") of a moment or a date key.
// A Date or ISO timestamp on Sunday at or after 23:00 local belongs to the
// next week. A bare date key is a calendar date and maps to its own Monday.
export function weekIdAt(date) {
  if (isDateKey(date)) return mondayOf(date);
  return mondayOf(planDateKey(date instanceof Date ? date : new Date(date)));
}

// Calendar date of a log or event: `date` may be a key or an ISO timestamp.
export function dateKeyOf(value) {
  if (isDateKey(value)) return value;
  if (typeof value === "string" && KEY_RE.test(value.slice(0, 10)) && value.length === 10) return value;
  return localDateKey(new Date(value));
}

// The training week a log belongs to. Keys use their calendar Monday; old
// ISO timestamps use the Sunday 23:00 boundary.
export function logWeekId(log) {
  return weekIdAt(log.date);
}
