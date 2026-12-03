// In-memory app state, derived getters, persistence and startup loading.
// UI modules read STATE and change it through apply()/persist*() and the
// plan actions below.
//
// Schema 2 (js/gen, D31): only what the person did or chose is stored - logs,
// journal, settings and each program's events. The plan for a date, the
// block position, training maxes, PRs and paces are folds over that, worked
// out when needed (and memoised until the next change).

import { store } from "./store.js";
import * as G from "./gen/index.js";
import { DAY_ORDER } from "./engine/dates.js";
import { programDef, ensureProgram, addEventToAll } from "./programs.js";

export const STATE = {
  tab: "today",
  selectedDay: DAY_ORDER[G.weekdayOf(G.planDateKey(new Date()))],   // a weekday of the current training week; its date is dateFor(day)
  // ---- stored (schema 2, see store.js) ----
  profile: {},           // the person and their programs' settings; profile.activeProgram is the plan
  programStates: {},     // { programKey: { events, swaps, layoutOverrides } }
  logs: [],
  journal: [],
  dayWods: {},           // { "YYYY-MM-DD": {..wod..} } - this training week's pasted WODs
  setTicks: {},          // { cardKey: [bool,...] } - this training week only
  dayNotes: {},          // { Monday: "warm-up and rehab text", ... } - shared by every program
  legacyPrs: [],         // PRs the old app recorded, shown in PR history
  meta: {},              // schema, origin, setupPending (part B's upgrade/onboarding screen)
  // ---- screen state ----
  loaded: false,
  open: {},              // collapsible section state, by section key (default open)
  editingLift: null,
  editingJournal: null,  // id of the journal note being edited on the Log tab
  logSearch: "",
  logSubTab: "history",
  wod: {},               // { dateKey: { parsing, error, draft, editing, raw, result } } - WOD editor state per day
  drafts: {},            // { cardKey: { rows, result, km, time, notes } } - typed but not yet logged
  notesEditing: null,    // "Monday@today" / "Monday@program" - the day-notes editor that's open
  notesShowAll: {},      // { Monday: true } - long notes expanded on Today
  settingsOpen: null,    // the Settings row being edited ("bodyweight", "sex", "runGoal", "gym"...)
};

// ---------- Render hooks (set by main.js) ----------
export const hooks = { render(){}, renderMain(){} };
export function render(){ hooks.render(); }
export function renderMain(){ hooks.renderMain(); }

// ---------- Clock and dates ----------
export function now(){ return new Date(); }
// The plan date "today" shows (from Sunday 23:00 that is Monday).
export const todayKey = () => G.planDateKey(now());
export const thisWeekId = () => G.weekIdAt(now());
// The date of a weekday in the current training week.
export const dateFor = (day, weekId = thisWeekId()) => G.addDays(weekId, Math.max(0, DAY_ORDER.indexOf(day)));
export const dayOfDate = key => DAY_ORDER[G.weekdayOf(key)];
export const todayDay = () => dayOfDate(todayKey());

// ---------- Derived (memoised until the next change) ----------
let memo = new Map();
const cached = (key, fn) => { if(!memo.has(key)) memo.set(key, fn()); return memo.get(key); };
export function invalidate(){ memo = new Map(); }

// The program the person follows now, its settings, state and definition.
export const activeKey = () => STATE.profile.activeProgram;
export const activeState = () => STATE.programStates[activeKey()];
export const settingsFor = (key = activeKey()) => (STATE.profile.programs || {})[key] || {};
export const activeProgram = () => programDef(activeKey());

// Run goal: the profile's goal, else a 45:00 10k (paces need something).
export const DEFAULT_RUN_GOAL = Object.freeze({ distanceM: 10000, timeSec: 45 * 60 });
export function runGoal(){
  const g = STATE.profile && STATE.profile.runGoal;
  return g ? { distanceM: g.distanceM, timeSec: g.timeSec, isDefault: false } : { ...DEFAULT_RUN_GOAL, isDefault: true };
}
// The profile as the engine sees it: with the default goal filled in.
export function engineProfile(){
  return STATE.profile.runGoal ? STATE.profile : { ...STATE.profile, runGoal: { ...DEFAULT_RUN_GOAL } };
}

// sessionsForDate for a weekday of this week (or a date key).
export function dayPlan(dayOrDate){
  const date = DAY_ORDER.includes(dayOrDate) ? dateFor(dayOrDate) : dayOrDate;
  return cached(`day|${date}`, () => G.sessionsForDate(activeState(), engineProfile(), null, STATE.logs, date, { dayNotes: STATE.dayNotes }));
}
export function weekPlan(weekId = thisWeekId()){ return DAY_ORDER.map((_, i) => dayPlan(G.addDays(weekId, i))); }

// Block position of the active program at a date (default today).
export function position(at = todayKey()){
  return cached(`pos|${at}`, () => G.positionAt(activeState(), STATE.logs, at, { settings: settingsFor() }));
}

// Training maxes { exercise: { kg, source, at, estimate, ... } } for the active program.
export function maxes(at = todayKey()){
  return cached(`tm|${at}`, () => G.trainingMaxes(activeState(), STATE.logs, at, { ctxFor: G.tmCtxFor(activeProgram()), bodyweightKg: STATE.profile.bodyweightKg ?? null }));
}

// Training paces from the latest time trial, else the goal. null when neither works.
export function currentPaces(){
  return cached("paces", () => {
    const tt = G.latestTimeTrial(STATE.logs, todayKey());
    const p = G.paces(runGoal(), tt, { hyroxGoalSec: settingsFor("hyrox")?.hyrox?.goalSec ?? null });
    return p.rejected ? null : p;
  });
}

// Where a stored data set (this phone's, a backup's or a file's) sits, for
// summaries: "Hybrid · Week 3 of 6". Programs whose lifts each run their own
// block, and beginners, just give the program name. Never throws.
const V1_PROGRAM_NAMES = { crossfit: "CrossFit", athlete: "Hybrid Athlete", powerlifting: "Powerlifting" };
export function planPositionOf(data, at = now()){
  try{
    if(!data.programStates) return V1_PROGRAM_NAMES[data.settings && data.settings.programKey] || V1_PROGRAM_NAMES.crossfit;
    const p = data.profile, key = p.activeProgram, def = programDef(key);
    if(!def) return "-";
    const pos = G.positionAt(data.programStates[key], data.logs || [], G.planDateKey(at), { settings: p.programs[key] });
    if(!pos || pos.staggered || pos.weekIndex == null || !pos.blockWeeks) return def.name;
    return `${def.name} · Week ${pos.weekIndex + 1} of ${pos.blockWeeks}`;
  }catch{ return "-"; }
}

// The data a logbook operation works on, and its context.
export function book(){ return { logs: STATE.logs, journal: STATE.journal }; }
export function ctx(){ return { now: now(), day: STATE.selectedDay, date: dateFor(STATE.selectedDay) }; }

// ---------- Persistence ----------
function save(key, value){ invalidate(); return store.set(key, value); }

export function persistLogs(next){ STATE.logs = next; save("logs", next); autoBackup(); }
export function persistJournal(next){ STATE.journal = next; save("journal", next); }
export function persistDayWods(next){ STATE.dayWods = next; save("dayWods", next); }
export function persistProfile(next){ STATE.profile = next; save("profile", next); }
export function persistProgramStates(next){ STATE.programStates = next; save("programStates", next); }
export function persistDayNotes(next){ STATE.dayNotes = next; save("dayNotes", next); }
export function persistMeta(next){ STATE.meta = next; save("meta", next); }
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
  if("journal" in patch) persistJournal(patch.journal);
  if("programStates" in patch) persistProgramStates(patch.programStates);
  if("profile" in patch) persistProfile(patch.profile);
  return true;
}

// ---------- Plan actions ----------
// A max typed in by the person: a tmSet event in every program, so it counts
// whichever program is followed and stays derivable (deleting a later test
// never loses it).
export function setMax(exercise, kg){
  persistProgramStates(addEventToAll(STATE.programStates, { type: "tmSet", at: now().toISOString(), exercise, kg, source: "user" }));
}

// "I'm in week n" (Program > change week). weekIndex is 0-based; `lift` for
// programs whose lifts each run their own block.
export function setWeek(weekIndex, lift = null){
  const key = activeKey(), st = activeState();
  const ev = { type: "setWeek", at: now().toISOString(), weekId: thisWeekId(), weekIndex, ...(lift ? { lift } : {}), source: "user" };
  persistProgramStates({ ...STATE.programStates, [key]: { ...st, events: [...(st.events || []), ev] } });
}

// Follow another program. Its settings and state are created the first time
// (first block starts this week, every known max carried over); a program
// followed before picks up where it was.
export function switchProgram(key){
  if(key === activeKey()) return false;
  const r = ensureProgram({ profile: STATE.profile, programStates: STATE.programStates }, key, { now: now() });
  if(r.created) persistProgramStates(r.programStates);
  persistProfile({ ...r.profile, activeProgram: key });
  return true;
}

// A plan change through the engine (block length, level, days, race date,
// run goal, template set): dated event plus new settings.
// TODO(part B): the Program-tab editor shows previewPlanChange() first.
export function changePlan(change){
  const r = G.applyPlanChange(activeState(), STATE.profile, change, { now: now(), logs: STATE.logs });
  persistProgramStates({ ...STATE.programStates, [activeKey()]: r.state });
  persistProfile(r.profile);
}

// ---------- Set ticks (this training week only) ----------
export function persistSetTicks(next){
  STATE.setTicks = next;
  store.set("setTicks", { weekId: thisWeekId(), ticks: next });
}
export function setTicksFor(cardKey, count){
  const t = STATE.setTicks[cardKey] || [];
  return Array.from({ length: count }, (_, i) => !!t[i]);
}
export function toggleSetTick(cardKey, index, count){
  const cur = setTicksFor(cardKey, count);
  cur[index] = !cur[index];
  persistSetTicks({ ...STATE.setTicks, [cardKey]: cur });
  return cur[index];
}
export function clearSetTicks(cardKey){
  const next = { ...STATE.setTicks };
  delete next[cardKey];
  persistSetTicks(next);
}

// ---------- Startup ----------
// Load (validated, repaired, upgraded once) data from the store into STATE.
// Throws when old data can't be upgraded (error.code "upgrade-failed").
export async function loadState(){
  const { data } = await store.load({ now: now() });
  initFromData(data);
}

// Re-read STATE from the store's current data (after import or restore).
export function reloadFromStore(){ initFromData(store.snapshot().data); }

export function initFromData(data){
  invalidate();
  STATE.profile = data.profile;
  STATE.programStates = data.programStates;
  STATE.logs = data.logs;
  STATE.journal = data.journal;
  STATE.dayNotes = data.dayNotes || {};
  STATE.legacyPrs = data.legacyPrs || [];
  STATE.meta = data.meta || {};
  STATE.notesEditing = null;

  // WODs and set ticks belong to the current training week.
  const week = thisWeekId();
  const wods = Object.fromEntries(Object.entries(data.dayWods || {}).filter(([date]) => date >= week));
  STATE.dayWods = wods;
  if(Object.keys(wods).length !== Object.keys(data.dayWods || {}).length) store.set("dayWods", wods);
  const t = data.setTicks || {};
  if(t.weekId === week) STATE.setTicks = t.ticks || {};
  else { STATE.setTicks = {}; if(Object.keys(t).length) store.set("setTicks", { weekId: week, ticks: {} }); }
  rekeyUpgradedTicks(week);

  STATE.drafts = {};
  STATE.wod = {};
  STATE.loaded = true;
}

// Ticks from the old app come through the upgrade keyed by slot alone; cards
// key them `${planDate}|${slotId}`. Put each on the date its slot is planned
// this week (the first, if the slot repeats), or drop it if it isn't.
function rekeyUpgradedTicks(week){
  const bare = Object.keys(STATE.setTicks).filter(k => !k.includes("|"));
  if(!bare.length) return;
  let plan = [];
  try{ plan = weekPlan(week); }catch{ plan = []; }
  const next = { ...STATE.setTicks };
  for(const slot of bare){
    delete next[slot];
    const day = plan.find(d => d.sessions.some(x => x.parts.some(p => p.slotId === slot)));
    if(day && !next[`${day.date}|${slot}`]) next[`${day.date}|${slot}`] = STATE.setTicks[slot];
  }
  STATE.setTicks = next;
  store.set("setTicks", { weekId: week, ticks: next });
}

// ---------- Day and week rollover ----------
// If the app stays open past midnight or the Sunday 23:00 week boundary, the
// next render (or returning to the app) moves "today" forward and drops
// last week's working state.
let seen = null;
const dayChangeListeners = new Set();
export function onDayChange(fn){ dayChangeListeners.add(fn); }

export function markSeen(){
  seen = { day: G.localDateKey(now()), week: thisWeekId(), today: todayDay() };
}

// Drop WODs and set ticks that belong to an earlier training week.
export function refreshWeekScoped(){
  const week = thisWeekId();
  const fresh = Object.fromEntries(Object.entries(STATE.dayWods || {}).filter(([date]) => date >= week));
  if(Object.keys(fresh).length !== Object.keys(STATE.dayWods || {}).length) persistDayWods(fresh);
  persistSetTicks({});
  STATE.wod = {};
}

// Returns true when the calendar day or training week changed since last seen.
export function rollover(){
  if(!seen){ markSeen(); return false; }
  const day = G.localDateKey(now()), week = thisWeekId();
  if(day === seen.day && week === seen.week) return false;
  invalidate();
  if(STATE.selectedDay === seen.today) STATE.selectedDay = todayDay();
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
