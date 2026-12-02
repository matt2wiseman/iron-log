// Calendar and training-week helpers. Every function that depends on the
// current time takes it as a `now` argument (default: the real clock) so it
// can be tested.

import { DAY_ORDER } from "./data.js";

export const MS_DAY = 24*60*60*1000;
export const MS_WEEK = 7*MS_DAY;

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
// cycle position, "logged this week", set ticks and saved WODs. Everything
// logged or saved inside that window belongs to the same week, so a missed
// Tuesday can be done Thursday and still count as that week's session.
//
// Cycle dates (startDate, testedWeek) are stored as week ANCHORS: Sunday
// 00:00 local, as ISO strings. An anchor names the training week that begins
// at 23:00 that same Sunday. Week arithmetic is done on the calendar
// (setDate), never by adding milliseconds, so DST changes can't shift a week.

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

export const trainingWeekStart = weekBoundary;

// Sunday 00:00 local of the calendar week containing `d`.
export function startOfWeekSunday(d){
  const x = new Date(d); x.setHours(0,0,0,0);
  x.setDate(x.getDate() - x.getDay());
  return x;
}

// Anchor of the training week containing `ref`. On Sunday before 23:00 this
// is the previous Sunday; from 23:00 it is that same Sunday.
export function weekAnchor(ref = new Date()){ return startOfWeekSunday(weekBoundary(ref)); }

// Anchor named by a stored start/tested date. Stored values are already
// anchors; older ones may be any moment, which maps to its calendar week
// exactly as before.
export function storedAnchor(iso){ return startOfWeekSunday(new Date(iso)); }

export function addWeeks(anchor, n){ const d = new Date(anchor); d.setDate(d.getDate() + 7*n); return d; }

// Whole weeks from anchor a to anchor b (rounded, so a DST hour is ignored).
export function weeksBetween(a, b){ return Math.round((b - a) / MS_WEEK); }
