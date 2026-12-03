// In-memory app state, derived getters, persistence and startup loading.
// UI modules read STATE and change it through apply()/persist*().

import { store } from "./store.js";
import { DEFAULT_ONE_RMS, DEFAULT_PROGRAM_KEY, DEFAULT_BLOCK_WEEKS, PROGRAMS, DAY_ORDER, getProgram, clampBlockWeeks } from "./engine/data.js";
import { todayName, weekBoundary, localDateKey } from "./engine/dates.js";
import { cyclePosition, seedProgramSlots, realignSlotsAfterTests } from "./engine/cycle.js";
import { buildDaySessions, dayAccessories, dayConditioning } from "./engine/sessions.js";
import { runPaces, tenKEquivalent } from "./engine/paces.js";
import { migrateLegacy, correctInflatedSingles } from "./engine/migrations.js";

export const STATE = {
  tab: "today",
  selectedDay: todayName(),
  oneRMs: DEFAULT_ONE_RMS,
  logs: [],
  journal: [],
  prs: [],
  programKey: DEFAULT_PROGRAM_KEY,
  blockWeeks: DEFAULT_BLOCK_WEEKS,
  run10k: null,          // current 10k time in seconds - drives run paces
  slotState: {},         // { programKey: { slot: {...} } } - namespaced per program
  dayWods: {},           // { Monday: {..wod..}, ... } - cleared each Sunday 23:00
  setTicks: {},          // { exerciseId: [bool,...] } - working state during a session
  loaded: false,
  open: { strength: true, run: true, wod: false },   // collapsible section state
  editingLift: null,
  editingJournal: null,  // id of the journal note being edited on the Log tab
  logSearch: "",
  logSubTab: "history",
  wod: {},               // { day: { parsing, error, draft, editing, raw, result } } - WOD editor state per day
  drafts: {},            // { cardId: { rows, result, km, time, notes } } - typed but not yet logged
  profile: {},           // bodyweight, sex, training history, equipment, run goal (see store.js)
  dayNotes: {},          // { Monday: "warm-up and rehab text", ... } - shared by every program
  notesEditing: null,    // "Monday@today" / "Monday@program" - the day-notes editor that's open
  notesShowAll: {},      // { Monday: true } - long notes expanded on Today
  settingsOpen: null,    // the Settings row being edited ("bodyweight", "sex", "runGoal", "gym"...)
};

// ---------- Render hooks (set by main.js) ----------
export const hooks = { render(){}, renderMain(){} };
export function render(){ hooks.render(); }
export function renderMain(){ hooks.renderMain(); }

// ---------- Clock ----------
export function now(){ return new Date(); }

// ---------- Derived ----------
export function activeProgram(){ return getProgram(STATE.programKey); }
export function blockWeekCount(){ return clampBlockWeeks(STATE.blockWeeks); }
export function slotsFor(programKey){ return (STATE.slotState && STATE.slotState[programKey]) || {}; }
export function cyclePos(prog, slot){ return cyclePosition(prog, slot, slotsFor(prog.key), blockWeekCount(), now()); }
export function daySessions(day){ const p = activeProgram(); return buildDaySessions(p, day, slotsFor(p.key), blockWeekCount(), now()); }
export function dayAccs(day){ const p = activeProgram(); return dayAccessories(p, day, slotsFor(p.key), blockWeekCount(), now()); }
export function dayCond(day){ return dayConditioning(activeProgram(), day); }
export function paces(){ return runPaces(STATE.run10k, goal10kSec()); }

// Run goal: the profile's goal, else the program's default (a 10k).
export const RUN_GOAL_DEFAULT_SEC = 45*60;
export function runGoal(){
  const g = STATE.profile && STATE.profile.runGoal;
  if(g) return { distanceM: g.distanceM, timeSec: g.timeSec, isDefault: false };
  return { distanceM: 10000, timeSec: activeProgram().goal10k || RUN_GOAL_DEFAULT_SEC, isDefault: true };
}
// The goal as a 10k time, which is what the current pace code works from.
export function goal10kSec(){
  const g = runGoal();
  return Math.round(tenKEquivalent(g.distanceM / 1000, g.timeSec));
}

// Where a stored data set (this phone's, a backup's or a file's) sits, for
// summaries: "Hybrid Athlete · Week 3 of 6". Programs whose lifts each run
// their own block just give the program name. Never throws.
export function planPositionOf(data, at = now()){
  try{
    const settings = (data && data.settings) || {};
    const prog = getProgram(settings.programKey);
    if(!prog.syncedTesting) return prog.name;
    const slots = (data.slotState && data.slotState[prog.key]) || {};
    const pos = cyclePosition(prog, null, slots, clampBlockWeeks(settings.blockWeeks), at);
    return `${prog.name} · Week ${pos.weekInBlock} of ${pos.totalWeeks}`;
  }catch{ return "-"; }
}

// Training days a week in a program's layout.
export function trainingDayCount(prog = activeProgram()){
  return DAY_ORDER.filter(d => isTrainingDay(prog, d)).length;
}
export function isTrainingDay(prog, day){
  const c = prog.days[day];
  return !!(c && ((c.sessions || []).length || (c.accessories || []).length || c.conditioning));
}

// The data a logbook operation works on, and its context.
export function book(){
  return { logs: STATE.logs, oneRMs: STATE.oneRMs, prs: STATE.prs, slotState: STATE.slotState,
           run10k: STATE.run10k, journal: STATE.journal };
}
export function ctx(){
  return { day: STATE.selectedDay, now: now(), prog: activeProgram(), total: blockWeekCount() };
}

// ---------- Persistence ----------
function saveKey(key, value){ return store.set(key, value); }

export function saveSettings(){
  saveKey("settings", { programKey: STATE.programKey, blockWeeks: STATE.blockWeeks, run10k: STATE.run10k || null });
}
export function persistLogs(next){ STATE.logs = next; saveKey("logs", next); autoBackup(); }
export function persistOneRMs(next){ STATE.oneRMs = next; saveKey("oneRMs", next); }
export function persistJournal(next){ STATE.journal = next; saveKey("journal", next); }
export function persistPrs(next){ STATE.prs = next; saveKey("prs", next); }
export function persistDayWods(next){ STATE.dayWods = next; saveKey("dayWods", next); }
export function persistSlotState(next){ STATE.slotState = next; saveKey("slotState", next); }
export function persistProfile(next){ STATE.profile = next; saveKey("profile", next); }
export function persistDayNotes(next){ STATE.dayNotes = next; saveKey("dayNotes", next); }
// Set one weekday's note; an empty note is removed rather than stored.
export function setDayNote(day, text){
  const next = { ...STATE.dayNotes };
  const t = String(text || "");
  if(t.trim()) next[day] = t; else delete next[day];
  if((STATE.dayNotes[day] || "") === (next[day] || "")) return false;
  persistDayNotes(next);
  return true;
}

// Apply a logbook patch: update state and persist each changed key.
export function apply(patch){
  if(!patch) return false;
  if("logs" in patch) persistLogs(patch.logs);
  if("oneRMs" in patch) persistOneRMs(patch.oneRMs);
  if("prs" in patch) persistPrs(patch.prs);
  if("journal" in patch) persistJournal(patch.journal);
  if("slotState" in patch) persistSlotState(patch.slotState);
  if("run10k" in patch){ STATE.run10k = patch.run10k; saveSettings(); }
  return true;
}

// ---------- Set ticks ----------
export function persistSetTicks(next){
  STATE.setTicks = next;
  saveKey("setTicks", { weekStart: weekBoundary(now()).toISOString(), ticks: next });
}
export function setTicksFor(exId, count){
  const t = STATE.setTicks[exId] || [];
  return Array.from({length:count}, (_,i)=> !!t[i]);
}
export function toggleSetTick(exId, index, count){
  const cur = setTicksFor(exId, count);
  cur[index] = !cur[index];
  persistSetTicks({ ...STATE.setTicks, [exId]: cur });
  return cur[index];
}
export function clearSetTicks(exId){
  const next = { ...STATE.setTicks };
  delete next[exId];
  persistSetTicks(next);
}

// Re-derive block start dates from completed tests and persist the result.
export function refreshSlotAlignment(){
  const r = realignSlotsAfterTests(STATE.slotState, STATE.logs, activeProgram(), blockWeekCount());
  if(r.changed) persistSlotState(r.slotState);
}

export function seedActiveProgram(){
  const r = seedProgramSlots(STATE.slotState, STATE.programKey, blockWeekCount(), now());
  if(r.changed) persistSlotState(r.slotState);
}

// ---------- Startup ----------
// Load (validated, repaired) data from the store into STATE.
export async function loadState(){
  const { data } = await store.load();
  initFromData(data);
}

// Re-read STATE from the store's current data (after import or restore).
export function reloadFromStore(){ initFromData(store.snapshot().data); }

export function initFromData(data){
  const { oneRMs: rms, logs: l, journal: j, prs: p, slotState: storedSlotState, dayWods, setTicks: storedTicks, settings, profile, dayNotes } = data;
  STATE.oneRMs = { ...DEFAULT_ONE_RMS, ...rms };
  // Carry the live app's per-day block state and old exercise ids across to
  // the per-program layout, so nothing already in progress gets reset.
  const mig = migrateLegacy(storedSlotState, l);
  STATE.logs = mig.logs; STATE.journal = j; STATE.prs = p;
  const infl = correctInflatedSingles(STATE.oneRMs, STATE.prs);
  if(infl.changed){
    STATE.oneRMs = infl.oneRMs; STATE.prs = infl.prs;
    saveKey("oneRMs", STATE.oneRMs); saveKey("prs", STATE.prs);
  }
  if(mig.logsChanged) saveKey("logs", STATE.logs);
  if(mig.slotsChanged) saveKey("slotState", mig.slotState);

  STATE.programKey = (settings && PROGRAMS[settings.programKey]) ? settings.programKey : DEFAULT_PROGRAM_KEY;
  STATE.blockWeeks = (settings && settings.blockWeeks) ? settings.blockWeeks : DEFAULT_BLOCK_WEEKS;
  STATE.run10k = (settings && settings.run10k) ? settings.run10k : null;
  STATE.profile = profile || {};
  STATE.dayNotes = dayNotes || {};
  STATE.notesEditing = null;

  // Drop any WOD saved before the current training week began.
  const boundary = weekBoundary(now());
  const freshWods = {};
  Object.entries(dayWods||{}).forEach(([day,w])=>{
    if(w && w.savedAt && new Date(w.savedAt) >= boundary) freshWods[day] = w;
  });
  STATE.dayWods = freshWods;
  if(Object.keys(freshWods).length !== Object.keys(dayWods||{}).length) saveKey("dayWods", freshWods);

  // Set ticks are working state for the current week only.
  if(storedTicks && storedTicks.weekStart === boundary.toISOString()){
    STATE.setTicks = storedTicks.ticks || {};
  } else {
    STATE.setTicks = {};
    saveKey("setTicks", { weekStart: boundary.toISOString(), ticks: {} });
  }

  STATE.slotState = mig.slotState || {};
  STATE.drafts = {};
  STATE.wod = {};
  seedActiveProgram();

  // Catch up on any test already completed - including one done late, which
  // is what would otherwise leave two lifts testing in the same week.
  refreshSlotAlignment();
  STATE.loaded = true;
}

// ---------- Day and week rollover ----------
// If the app stays open past midnight or the Sunday 23:00 week boundary, the
// next render (or returning to the app) moves "today" forward and drops
// last week's working state.
let seen = null;
const dayChangeListeners = new Set();
export function onDayChange(fn){ dayChangeListeners.add(fn); }

export function markSeen(){
  const n = now();
  seen = { day: localDateKey(n), week: weekBoundary(n).getTime(), today: todayName(n) };
}

// Drop WODs and set ticks that belong to an earlier training week.
export function refreshWeekScoped(){
  const boundary = weekBoundary(now());
  const fresh = {};
  Object.entries(STATE.dayWods || {}).forEach(([day, w]) => { if(w && w.savedAt && new Date(w.savedAt) >= boundary) fresh[day] = w; });
  if(Object.keys(fresh).length !== Object.keys(STATE.dayWods || {}).length) persistDayWods(fresh);
  persistSetTicks({});
  STATE.wod = {};
}

// Returns true when the calendar day or training week changed since last seen.
export function rollover(){
  if(!seen){ markSeen(); return false; }
  const n = now();
  const day = localDateKey(n), week = weekBoundary(n).getTime();
  if(day === seen.day && week === seen.week) return false;
  if(STATE.selectedDay === seen.today) STATE.selectedDay = todayName(n);
  if(week !== seen.week) refreshWeekScoped();
  STATE.drafts = {};      // typed values belong to the day they were typed on
  dayChangeListeners.forEach(fn => fn());
  markSeen();
  return true;
}

// ---------- Automatic backups ----------
// At most one a day, taken after load and after logging. Silent on failure.
export function autoBackup(){
  // Deferred so every key of the current change is saved before the snapshot.
  if(store.backups) setTimeout(() => store.backups.autoDaily(store.snapshot(), now()), 0);
}
