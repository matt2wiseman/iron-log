// Calendar and training-week helpers for the screens. Every function that
// depends on the current time takes it as a `now` argument (default: the real
// clock) so it can be tested. Plan dates and week ids come from js/gen/dates.js.

export const DAY_ORDER = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export const MS_DAY = 24*60*60*1000;

export function isValidDate(d){ return d instanceof Date && !isNaN(d.getTime()); }

// Day name (Monday..Sunday) for a moment in local time.
export function todayName(now = new Date()){ return DAY_ORDER[(new Date(now).getDay()+6)%7]; }

// Local calendar date as YYYY-MM-DD.
export function localDateKey(now = new Date()){
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}

// ---------- Training weeks ----------
// The training week runs Sunday 23:00 -> Sunday 23:00 local, everywhere:
// block position, "logged this week", set ticks and saved WODs. Everything
// logged or saved inside that window belongs to the same week, so a missed
// Tuesday can be done Thursday and still count as that week's session.

// Start (Sunday 23:00 local) of the training week containing `ref`.
export function weekBoundary(ref = new Date()){
  const d = new Date(ref);
  const b = new Date(d);
  b.setHours(23,0,0,0);
  // Step back to the most recent Sunday 23:00 that has already passed.
  const daysSinceSunday = b.getDay(); // Sun = 0
  b.setDate(b.getDate() - daysSinceSunday);
  if(b > d) b.setDate(b.getDate() - 7);
  return b;
}

export function isThisTrainingWeek(dateISO, now = new Date()){
  return new Date(dateISO) >= weekBoundary(now);
}
