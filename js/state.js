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
import { assumedRunGoal } from "./engine/paces.js";
import { programDef, ensureProgram, addEventToAll } from "./programs.js";
import { syncGymSwaps } from "./gym.js";

export const STATE = {
  tab: "today",
  selectedDay: DAY_ORDER[G.weekdayOf(G.planDateKey(new Date()))],   // a weekday of the week being viewed; its date is selectedDate()
  weekOffset: 0,         // the week Today shows: 0 is this week, -1 last week, 1 next week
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
  openCards: {},         // { cardKey: bool } - exercises opened or closed by hand on Today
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
// The week and date Today is showing (the arrows move a week at a time).
export const viewWeekId = () => G.addWeeks(thisWeekId(), STATE.weekOffset || 0);
export const selectedDate = () => dateFor(STATE.selectedDay, viewWeekId());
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

// Run goal: the profile's goal, else an assumed one for the level being
// trained at (paces need something). isDefault: nobody gave this time, so
// the app says so wherever it shows it.
export function runGoal(){
  const g = STATE.profile && STATE.profile.runGoal;
  if(g && !g.assumed) return { distanceM: g.distanceM, timeSec: g.timeSec, isDefault: false };
  const s = settingsFor();
  const d = assumedRunGoal(g ? g.distanceM : 10000, s.runTier || s.tier);
  return { distanceM: d.distanceM, timeSec: d.timeSec, isDefault: true };
}
// The profile as the engine sees it: with the assumed goal filled in.
export function engineProfile(){
  const g = STATE.profile.runGoal;
  if(g && !g.assumed) return STATE.profile;
  const { distanceM, timeSec } = runGoal();
  return { ...STATE.profile, runGoal: { distanceM, timeSec } };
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
    if(!pos || pos.staggered || pos.weekIndex == null || !pos.blockWeeks || G.isLinear(p.programs[key])) return def.name;
    return `${def.name} · Week ${pos.weekIndex + 1} of ${pos.blockWeeks}`;
  }catch{ return "-"; }
}

// The data a logbook operation works on, and its context.
export function book(){ return { logs: STATE.logs, journal: STATE.journal }; }
export function ctx(){ return { now: now(), day: STATE.selectedDay, date: selectedDate() }; }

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

// "Skip the test" on Today (audit M7): an overdue test week ends now and the
// next block starts next Monday. `lifts` for programs whose lifts each run
// their own block. Maxes carry on from training logs.
export function skipTest(weekId = thisWeekId(), lifts = null){
  const key = activeKey(), st = activeState(), at = now().toISOString();
  const evs = (lifts && lifts.length ? lifts : [null]).map(lift => ({ type: "testSkipped", at, weekId, ...(lift ? { lift } : {}), source: "user" }));
  persistProgramStates({ ...STATE.programStates, [key]: { ...st, events: [...(st.events || []), ...evs] } });
}

// ---------- Program tab: the week's layout and plan changes ----------
// Settings in force in a training week: the profile, or a dated change's
// `prev` while that change waits for its week.
export function weekSettings(weekId = thisWeekId(), key = activeKey()){
  return G.settingsAt(settingsFor(key), (STATE.programStates[key] || {}).events || [], weekId);
}
// The day layout in force in a training week: that week's own (a test week
// rearranged), else the saved one, else the recommended one. Don't mutate.
export function weekLayout(weekId = thisWeekId()){
  return cached(`layout|${weekId}`, () => G.dayLayoutFor(activeState(), weekSettings(weekId), { weekId }));
}
// The recommended layout for this week's settings (the one Reset goes back to).
export function recommendedLayout(weekId = thisWeekId()){
  const s = weekSettings(weekId);
  return G.dayLayoutFor({ ...activeState(), layoutOverrides: {} }, s);
}
const sameLayout = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// The plan as one value: Program-tab undo puts a snapshot back (logs are
// never part of it, so no plan change or undo can touch a log).
export const planSnapshot = () => ({ profile: STATE.profile, programStates: STATE.programStates });
export function restorePlan({ profile, programStates }){
  if(programStates !== STATE.programStates) persistProgramStates(programStates);
  if(profile !== STATE.profile) persistProfile(profile);
}

// Save a rearranged week from this week on, or with `weekId` for that week
// only (a test week). The chosen training days stay as they are, so Reset
// goes back to the recommended layout on them; a layout equal to that is
// stored as no layout at all.
export function saveWeekLayout(layout, { weekId = null } = {}){
  const key = activeKey(), s = weekSettings();
  let st;
  if(!weekId && sameLayout(layout, recommendedLayout())) st = G.resetLayout(activeState(), STATE.profile, { settings: s }).state;
  else st = G.saveLayout(activeState(), STATE.profile, layout, { settings: s, ...(weekId ? { weekId } : {}) }).state;
  persistProgramStates({ ...STATE.programStates, [key]: st });
}
// Reset to the recommended layout (with `weekId`, drop that week's own).
export function resetWeekLayout({ weekId = null } = {}){
  const r = G.resetLayout(activeState(), STATE.profile, { settings: weekSettings(), ...(weekId ? { weekId } : {}) });
  persistProgramStates({ ...STATE.programStates, [activeKey()]: r.state });
}

// What a plan change would do (engine §e.6): effective week, layout reset.
export function previewChange(change){
  return G.previewPlanChange(activeState(), STATE.profile, change, { now: now(), logs: STATE.logs });
}

// Write a changed plan for the active program. resetLayout: a saved layout
// for the new settings goes (the custom day order makes way for the
// recommended one). A change from a later week leaves this week as it is.
function commitPlan(st, profile, { effWeek, resetLayout = false } = {}){
  const key = activeKey(), week = thisWeekId();
  const before = weekLayout(week);
  if(resetLayout){
    const s = G.settingsAt(profile.programs[key], st.events || [], effWeek);
    const k = G.layoutKey(s.tier, s.daysPerWeek, s.templateSet);
    const lo = { ...(st.layoutOverrides || {}) };
    for(const o of Object.keys(lo)){ const [base, w] = o.split("@"); if(base === k && (!w || w >= effWeek)) delete lo[o]; }
    st = { ...st, layoutOverrides: lo };
  }
  if(effWeek > week){
    const s = G.settingsAt(profile.programs[key], st.events || [], week);
    if(!sameLayout(before, G.dayLayoutFor(st, s, { weekId: week }))) st = G.saveLayout(st, profile, before, { settings: s, weekId: week }).state;
  }
  // Another level or day count can bring in exercises the gym rules out.
  st = syncGymSwaps(st, profile, { at: now().toISOString() }).state;
  persistProgramStates({ ...STATE.programStates, [key]: st });
  persistProfile(profile);
}

// A plan change (block length, level, days, race date, run goal, template
// set) after the person has seen its preview. `change` may be a list (a
// level that needs another day count). start: the week a new block begins.
export function changePlan(change, { start = null, resetLayout = false } = {}){
  const list = Array.isArray(change) ? change : [change];
  let st = activeState(), profile = STATE.profile;
  const o = { now: now(), logs: STATE.logs };
  for(const c of list) ({ state: st, profile } = G.applyPlanChange(st, profile, c, o));
  if(start) st = { ...st, events: [...st.events, { type: "start", at: o.now.toISOString(), weekId: start, source: "user" }] };
  const effWeek = list.map(c => G.effectiveWeekFor(c, { ...o, program: activeKey() })).sort()[0];
  commitPlan(st, profile, { effWeek: start && start < effWeek ? start : effWeek, resetLayout });
}

// Follow another program. The one followed now pauses where it is; the other
// picks up where it paused (within a few weeks, else a new block, maxes kept)
// or is set up the first time (first block this week, every max carried
// over, on the same training days). Either way its swaps fit the person's gym
// as it is now. dry: work it out without saving.
// templateSet: the version of a course (Intro to Lifting) to follow.
export function changeProgram(key, { dry = false, templateSet } = {}){
  const from = activeKey();
  if(key === from) return null;
  const o = { now: now(), logs: STATE.logs };
  let programStates = { ...STATE.programStates };
  if(programStates[from]) programStates[from] = G.pauseProgram(programStates[from], { ...o, settings: settingsFor(from) });
  const r = ensureProgram({ profile: STATE.profile, programStates }, key, { now: o.now, templateSet });
  programStates = r.programStates;
  let res = { kind: null, paused: null, weeksAway: 0 };
  if(!r.created){
    res = G.resumeProgram(programStates[key], { now: o.now, settings: r.profile.programs[key] });
    programStates = { ...programStates, [key]: syncGymSwaps(res.state, r.profile, { at: o.now.toISOString() }).state };
  }
  const profile = { ...r.profile, activeProgram: key };
  const out = { created: r.created, kind: res.kind, paused: res.paused, weeksAway: res.weeksAway, profile, programStates };
  if(dry) return out;
  persistProgramStates(programStates);
  persistProfile(profile);
  return out;
}
export const switchProgram = key => !!changeProgram(key);

// Decision 1: the classic CrossFit week -> the standard one, offered on the
// Program tab while CrossFit Class Supplement is followed on the classic week.
export function templateOfferNow(){
  if(activeKey() !== "crossfitClass") return null;
  return G.templateOffer(STATE.profile, activeState());
}
export function dismissTemplateOffer(){
  persistProgramStates({ ...STATE.programStates, [activeKey()]: G.dismissOffer(activeState(), { now: now() }) });
}
export function acceptTemplateOffer({ dry = false } = {}){
  const o = { now: now(), logs: STATE.logs };
  const r = G.acceptTemplateOffer(activeState(), STATE.profile, o);
  if(dry) return r;
  commitPlan(r.state, r.profile, { effWeek: G.effectiveWeekFor({ type: "templateSet" }, { ...o, program: activeKey() }), resetLayout: true });
  return r;
}

// ---------- Set ticks (this training week only) ----------
export function persistSetTicks(next){
  STATE.setTicks = next;
  store.set("setTicks", { weekId: thisWeekId(), ticks: next });
}
// A tick is true (done), false, or "logged": a set saved in the card's log,
// shown in the logged colour and locked until the set is edited or tapped.
// `logged` is how many of the card's first rows are in its log (null when the
// card isn't logged): it gives the ticks before the user changes any, and a
// card that isn't logged never shows a "logged" tick (one left behind by a
// log deleted elsewhere reads as unticked).
export function setTicksFor(cardKey, count, logged = null){
  const saved = STATE.setTicks[cardKey];
  return Array.from({ length: count }, (_, i) => {
    const v = saved ? saved[i] : logged != null && i < logged ? "logged" : false;
    return v === "logged" ? (logged != null ? "logged" : false) : !!v;
  });
}
// Tapping a logged tick unlocks and clears it; any other tick toggles.
export function toggleSetTick(cardKey, index, count, logged = null){
  const cur = setTicksFor(cardKey, count, logged);
  cur[index] = cur[index] === "logged" ? false : !cur[index];
  persistSetTicks({ ...STATE.setTicks, [cardKey]: cur });
  return cur[index];
}
// Editing a logged set unlocks its tick (still ticked, normal colour) so it
// can be unticked. Returns true when it changed.
export function unlockSetTick(cardKey, index, count, logged = null){
  const cur = setTicksFor(cardKey, count, logged);
  if(cur[index] !== "logged") return false;
  cur[index] = true;
  persistSetTicks({ ...STATE.setTicks, [cardKey]: cur });
  return true;
}
export function setSetTicks(cardKey, ticks){
  persistSetTicks({ ...STATE.setTicks, [cardKey]: ticks });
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

// Another tab saved: take its data, keeping this tab's typing and screen
// (release QA: a stale second tab used to overwrite the first tab's logs).
export function syncFromOtherTab(){
  const data = store.reread({ now: now() });
  invalidate();
  STATE.profile = data.profile;
  STATE.programStates = data.programStates;
  STATE.logs = data.logs;
  STATE.journal = data.journal;
  STATE.dayNotes = data.dayNotes || {};
  STATE.legacyPrs = data.legacyPrs || [];
  STATE.meta = data.meta || {};
  const week = thisWeekId();
  STATE.dayWods = Object.fromEntries(Object.entries(data.dayWods || {}).filter(([date]) => date >= week));
  const t = data.setTicks || {};
  STATE.setTicks = t.weekId === week ? t.ticks || {} : {};
}

export function initFromData(data){
  invalidate();
  STATE.profile = data.profile;
  // Swap keys from before "Everywhere" meant one exercise (pattern:... ->
  // ex:...). Only the program states change; logs are never touched.
  const states = G.upgradeProgramStateSwaps(data.programStates);
  STATE.programStates = states;
  if(states !== data.programStates) store.set("programStates", states);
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
  if(week !== seen.week){ STATE.weekOffset = 0; refreshWeekScoped(); }
  STATE.openCards = {};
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
