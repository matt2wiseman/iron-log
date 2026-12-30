// Storage layer: the only module that touches localStorage or IndexedDB.
//
// Schema 2 (the program engine in js/gen) lives in localStorage under
// "ironlog:v2:<key>" as JSON, plus "ironlog:v2:schemaVersion" (written last,
// so a half-finished upgrade is never mistaken for a finished one) and the
// archived old data under "ironlog:archive:v1".
//
// The old app's keys ("ironlog:<key>", schema 1) are read once, on the first
// load after the upgrade, and never written or removed: rolling back to the
// old app finds them exactly as it left them. Before that upgrade the old
// values are copied to an IndexedDB safety backup.
//
// On load every key is validated and repaired (bad entries dropped or fixed,
// never a blank app). The store keeps an in-memory copy, so export still works
// when writes are failing. The API is async (get/set/subscribe) so a sync
// backend can replace localStorage later without touching the UI.
//
// The validation, upgrade, export and import helpers are pure and run under Node.

import { ARCHIVE_KEY, defaultProfile, defaultProgramSettings, localDateKey, personalRecords } from "./gen/index.js";
import { isDateKey } from "./gen/dates.js";
import { upgradeFromV1, freshData, withActiveProgram, SCHEMA_VERSION } from "./upgrade.js";
import { PROGRAM_KEYS, TIERS, programDef, templateFor } from "./programs.js";

export { SCHEMA_VERSION };
export const PREFIX = "ironlog:";
// Schema 2 keys, in the order they are written.
export const DATA_KEYS = ["profile", "programStates", "logs", "journal", "dayWods", "setTicks", "dayNotes", "legacyPrs", "meta", "archive"];
// Where each key lives, after PREFIX.
export const STORAGE_KEYS = Object.fromEntries(DATA_KEYS.map(k => [k, k === "archive" ? ARCHIVE_KEY.slice(PREFIX.length) : `v2:${k}`]));
export const VERSION_KEY = "v2:schemaVersion";
// The old app's keys: read-only input for the upgrade.
export const V1_KEYS = ["oneRMs", "logs", "journal", "prs", "slotState", "dayWods", "setTicks", "settings", "profile", "dayNotes"];
export const V1_VERSION_KEY = "schemaVersion";
export const MAX_ONE_RM = 500;
export const BODYWEIGHT_MIN = 30, BODYWEIGHT_MAX = 250;
export const DAY_NOTE_MAX = 1000;
export const SEXES = ["female", "male"];                     // null = not given / prefer not to say
export const TRAINING_HISTORY = ["lt1", "1to3", "3plus", "compete"];
export const GYM_PRESETS = ["full", "box", "home", "minimal"];
export const RUN_GOAL_DISTANCES = [5000, 10000, 21097.5];  // 5k, 10k, half marathon (metres)
export const BACKUPS_KEPT = 7;          // daily ("auto") backups
export const SAFETY_BACKUPS_KEPT = 3;   // before-import / restore / repair, kept separately
// (the one "before-upgrade" backup is never pruned)
const DAY_ORDER = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
// Frozen from the old program data (js/engine/data.js at 67eaa2c), to validate
// old values without the old engine.
const V1_PROGRAMS = ["crossfit", "powerlifting", "athlete"];
const V1_DEFAULT_PROGRAM = "crossfit";
const V1_BLOCK_WEEKS = { min: 5, max: 10, default: 6 };
const EMPTY_V1 = { oneRMs: {}, logs: [], journal: [], prs: [], slotState: {}, dayWods: {}, setTicks: {}, settings: {}, profile: {}, dayNotes: {} };
const EMPTY = () => ({ profile: defaultProfile(), programStates: {}, logs: [], journal: [], dayWods: {}, setTicks: {}, dayNotes: {},
  legacyPrs: [], meta: { schema: SCHEMA_VERSION }, archive: null });

// ============================================================
// Validation and repair
// ============================================================

const isObj = v => v !== null && typeof v === "object" && !Array.isArray(v);
const validDate = v => (typeof v === "string" || typeof v === "number") && !isNaN(new Date(v).getTime());
const finite = v => typeof v === "number" && isFinite(v);
// A number, or a string that is plainly a number ("100", "82.5").
function toNumber(v){
  if(finite(v)) return v;
  if(typeof v === "string" && /^\s*-?\d+(\.\d+)?\s*$/.test(v)) return parseFloat(v);
  return NaN;
}
const textOrNull = v => typeof v === "string" ? v : (typeof v === "number" || typeof v === "boolean") ? String(v) : null;

function repairOneRMs(v, note){
  if(!isObj(v)){ note(`oneRMs: expected an object, got ${kind(v)} - reset to defaults`); return {}; }
  const out = {};
  Object.entries(v).forEach(([k, x]) => {
    const n = toNumber(x);
    if(finite(n) && n >= 0 && n <= MAX_ONE_RM){
      out[k] = n;
      if(n !== x) note(`oneRMs.${k}: converted ${JSON.stringify(x)} to ${n}`);
    } else note(`oneRMs.${k}: dropped invalid value ${JSON.stringify(x)}`);
  });
  return out;
}

const LOG_NUMBERS = ["sets", "reps", "weight", "km", "sec", "cal", "m", "newRun10k", "prevRun10k"];
const LOG_TEXT = ["id", "day", "type", "exerciseId", "exerciseName", "lift", "movement", "programKey", "slot", "role",
                  "title", "format", "timeCap", "rawText", "result", "notes",
                  // schema 2 (engine.md §a.4)
                  "exercise", "sessionKey", "partId", "weekId", "blockId", "weekType", "testProtocol", "planDate"];

function repairSetDetails(sd, where, note){
  if(!Array.isArray(sd)){ note(`${where}.setDetails: not a list - removed`); return undefined; }
  const out = [];
  sd.forEach((s, i) => {
    if(!isObj(s)){ note(`${where}.setDetails[${i}]: dropped ${kind(s)}`); return; }
    const reps = toNumber(s.reps), weight = s.weight == null || s.weight === "" ? 0 : toNumber(s.weight);
    if(!finite(reps)){ note(`${where}.setDetails[${i}]: dropped (reps ${JSON.stringify(s.reps)})`); return; }
    if(reps === s.reps && weight === s.weight){ out.push(s); return; }
    out.push({ ...s, reps, weight: finite(weight) ? weight : 0 });
    note(`${where}.setDetails[${i}]: fixed reps/weight`);
  });
  return out;
}

export function repairMovements(mv, where, note){
  if(!Array.isArray(mv)){ note(`${where}.movements: not a list - emptied`); return []; }
  const out = [];
  mv.forEach((m, i) => {
    if(!isObj(m) || textOrNull(m.name) === null){ note(`${where}.movements[${i}]: dropped (no name)`); return; }
    let n = m;
    if(typeof m.name !== "string") n = { ...n, name: String(m.name) };
    if(m.scheme != null && typeof m.scheme !== "string") n = { ...n, scheme: textOrNull(m.scheme) || "" };
    if(m.load != null && typeof m.load !== "string" && !finite(m.load)) n = { ...n, load: "" };
    if(n !== m) note(`${where}.movements[${i}]: fixed field types`);
    out.push(n);
  });
  return out;
}

function repairLogs(v, note){
  if(!Array.isArray(v)){ note(`logs: expected a list, got ${kind(v)} - reset`); return []; }
  const out = [];
  const seen = new Set();
  v.forEach((l, i) => {
    const where = `logs[${i}]`;
    if(!isObj(l)){ note(`${where}: dropped ${kind(l)}`); return; }
    if(!validDate(l.date)){ note(`${where}: dropped (invalid date ${JSON.stringify(l.date)})`); return; }
    let n = l;
    const set = (k, val) => { if(n === l) n = { ...l }; if(val === undefined) delete n[k]; else n[k] = val; };
    if(l.id == null || l.id === "" || seen.has(String(l.id))){ set("id", `repaired-${i}-${new Date(l.date).getTime()}`); note(`${where}: gave it a new id`); }
    else if(typeof l.id !== "string") set("id", String(l.id));
    seen.add(String(n.id));
    LOG_TEXT.forEach(k => {
      if(k === "id" || !(k in l) || l[k] === null || typeof l[k] === "string") return;
      const t = textOrNull(l[k]);
      set(k, t === null ? undefined : t);
      note(`${where}.${k}: fixed type`);
    });
    LOG_NUMBERS.forEach(k => {
      if(!(k in l) || l[k] === null || finite(l[k])) return;
      const num = toNumber(l[k]);
      set(k, finite(num) ? num : null);
      note(`${where}.${k}: ${finite(num) ? "converted" : "cleared"} ${JSON.stringify(l[k])}`);
    });
    ["isTest", "hitTarget"].forEach(k => { if(k in l && typeof l[k] !== "boolean"){ set(k, !!l[k]); note(`${where}.${k}: fixed type`); } });
    if("editedAt" in l && l.editedAt != null && !validDate(l.editedAt)){ set("editedAt", undefined); note(`${where}.editedAt: removed invalid date`); }
    if("setDetails" in l && l.setDetails != null){
      const sd = repairSetDetails(l.setDetails, where, note);
      if(sd === undefined || JSON.stringify(sd) !== JSON.stringify(l.setDetails)) set("setDetails", sd);
    }
    if("movements" in l && l.movements != null){
      const mv = repairMovements(l.movements, where, note);
      if(JSON.stringify(mv) !== JSON.stringify(l.movements)) set("movements", mv);
    }
    out.push(n);
  });
  return out;
}

function repairJournal(v, note){
  if(!Array.isArray(v)){ note(`journal: expected a list, got ${kind(v)} - reset`); return []; }
  const out = [];
  const seen = new Set();
  v.forEach((j, i) => {
    const where = `journal[${i}]`;
    if(!isObj(j)){ note(`${where}: dropped ${kind(j)}`); return; }
    const text = textOrNull(j.text);
    if(text === null){ note(`${where}: dropped (no text)`); return; }
    if(!validDate(j.date)){ note(`${where}: dropped (invalid date)`); return; }
    let n = j;
    if(text !== j.text){ n = { ...n, text }; note(`${where}.text: fixed type`); }
    if(j.id == null || j.id === "" || seen.has(String(j.id))){ n = { ...n, id: `repaired-j${i}-${new Date(j.date).getTime()}` }; note(`${where}: gave it a new id`); }
    else if(typeof j.id !== "string") n = { ...n, id: String(j.id) };
    if(j.day != null && typeof j.day !== "string"){ n = { ...n }; delete n.day; note(`${where}.day: removed`); }
    seen.add(n.id);
    out.push(n);
  });
  return out;
}

function repairPrs(v, note){
  if(!Array.isArray(v)){ note(`prs: expected a list, got ${kind(v)} - reset`); return []; }
  const out = [];
  v.forEach((p, i) => {
    const where = `prs[${i}]`;
    if(!isObj(p)){ note(`${where}: dropped ${kind(p)}`); return; }
    const est = toNumber(p.estOneRM);
    if(typeof p.lift !== "string" || !p.lift){ note(`${where}: dropped (no lift)`); return; }
    if(!finite(est)){ note(`${where}: dropped (no estimated max)`); return; }
    if(!validDate(p.date)){ note(`${where}: dropped (invalid date)`); return; }
    let n = p;
    const set = (k, val) => { if(n === p) n = { ...p }; n[k] = val; };
    if(est !== p.estOneRM){ set("estOneRM", est); note(`${where}.estOneRM: converted`); }
    ["weight", "reps", "prevOneRM"].forEach(k => {
      if(!(k in p) || p[k] === null || finite(p[k])) return;
      const num = toNumber(p[k]);
      set(k, finite(num) ? num : null);
      note(`${where}.${k}: ${finite(num) ? "converted" : "cleared"}`);
    });
    if(p.id == null || typeof p.id !== "string"){ set("id", p.id == null ? `repaired-pr-${i}` : String(p.id)); note(`${where}.id: fixed`); }
    if(p.logId != null && typeof p.logId !== "string"){ set("logId", String(p.logId)); note(`${where}.logId: fixed type`); }
    out.push(n);
  });
  return out;
}

const SLOT_DATES = ["testedWeek", "prevStartDate", "prevTestedWeek", "manualSetAt"];
function repairSlot(st, where, note){
  if(!isObj(st)){ note(`${where}: dropped ${kind(st)}`); return undefined; }
  if(!validDate(st.startDate)){ note(`${where}: dropped (invalid startDate) - it will be re-seeded`); return undefined; }
  let n = st;
  SLOT_DATES.forEach(k => {
    if(st[k] != null && !validDate(st[k])){ if(n === st) n = { ...st }; n[k] = null; note(`${where}.${k}: cleared invalid date`); }
  });
  ["lastTestLogId", "prevTestLogId", "blockKey"].forEach(k => {
    if(st[k] != null && typeof st[k] !== "string"){ if(n === st) n = { ...st }; n[k] = k === "blockKey" ? undefined : String(st[k]); note(`${where}.${k}: fixed type`); }
  });
  return n;
}

function repairSlotState(v, note){
  if(!isObj(v)){ note(`slotState: expected an object, got ${kind(v)} - reset (cycles will be re-seeded)`); return {}; }
  const out = {};
  Object.entries(v).forEach(([k, x]) => {
    // Legacy layout: block state per day at the top level (migrated later).
    if(DAY_ORDER.includes(k)){ const s = repairSlot(x, `slotState.${k}`, note); if(s) out[k] = s; return; }
    if(!isObj(x)){ note(`slotState.${k}: dropped ${kind(x)}`); return; }
    const slots = {};
    Object.entries(x).forEach(([slot, st]) => { const s = repairSlot(st, `slotState.${k}.${slot}`, note); if(s) slots[slot] = s; });
    out[k] = slots;
  });
  return out;
}

// Saved WODs. Schema 1 keys them by weekday name; schema 2 by date (YYYY-MM-DD).
function repairDayWodsBy(validKey, what){ return (v, note) => repairDayWods(v, note, validKey, what); }
function repairDayWods(v, note, validKey = k => DAY_ORDER.includes(k), what = "a day"){
  if(!isObj(v)){ note(`dayWods: expected an object, got ${kind(v)} - reset`); return {}; }
  const out = {};
  Object.entries(v).forEach(([day, w]) => {
    const where = `dayWods.${day}`;
    if(!validKey(day)){ note(`${where}: dropped (not ${what})`); return; }
    if(!isObj(w)){ note(`${where}: dropped ${kind(w)}`); return; }
    if(!validDate(w.savedAt)){ note(`${where}: dropped (invalid savedAt)`); return; }
    let n = w;
    const set = (k, val) => { if(n === w) n = { ...w }; n[k] = val; };
    if(typeof w.title !== "string" || !w.title.trim()){ set("title", textOrNull(w.title) || "Untitled"); note(`${where}.title: fixed`); }
    ["format", "timeCap"].forEach(k => { if(w[k] != null && typeof w[k] !== "string"){ set(k, textOrNull(w[k])); note(`${where}.${k}: fixed type`); } });
    ["rawText", "result"].forEach(k => { if(k in w && w[k] != null && typeof w[k] !== "string"){ set(k, textOrNull(w[k]) || ""); note(`${where}.${k}: fixed type`); } });
    if(!Array.isArray(w.movements) || JSON.stringify(repairMovements(w.movements, where, () => {})) !== JSON.stringify(w.movements)){
      set("movements", w.movements == null ? [] : repairMovements(w.movements, where, note));
      if(w.movements == null) note(`${where}.movements: missing - emptied`);
    }
    if(w.historyLogId != null && typeof w.historyLogId !== "string"){ set("historyLogId", String(w.historyLogId)); note(`${where}.historyLogId: fixed type`); }
    out[day] = n;
  });
  return out;
}

function repairSetTicksV1(v, note){
  if(!isObj(v)){ note(`setTicks: expected an object, got ${kind(v)} - reset`); return {}; }
  if(!Object.keys(v).length) return v;
  if(!validDate(v.weekStart) || !isObj(v.ticks)){ note(`setTicks: invalid week or ticks - reset`); return {}; }
  let ticks = v.ticks;
  Object.entries(v.ticks).forEach(([k, arr]) => {
    if(!Array.isArray(arr)){ if(ticks === v.ticks) ticks = { ...ticks }; delete ticks[k]; note(`setTicks.${k}: dropped`); }
    else if(arr.some(b => typeof b !== "boolean")){ if(ticks === v.ticks) ticks = { ...ticks }; ticks[k] = arr.map(b => !!b); note(`setTicks.${k}: fixed`); }
  });
  return ticks === v.ticks ? v : { ...v, ticks };
}

function repairSettings(v, note){
  if(!isObj(v)){ note(`settings: expected an object, got ${kind(v)} - reset to defaults`); return {}; }
  let n = v;
  const set = (k, val) => { if(n === v) n = { ...v }; n[k] = val; };
  if("programKey" in v && !V1_PROGRAMS.includes(v.programKey)){ set("programKey", V1_DEFAULT_PROGRAM); note(`settings.programKey: unknown ${JSON.stringify(v.programKey)} - using ${V1_DEFAULT_PROGRAM}`); }
  if("blockWeeks" in v && v.blockWeeks != null){
    const b = toNumber(v.blockWeeks);
    if(!Number.isInteger(b)){ set("blockWeeks", V1_BLOCK_WEEKS.default); note(`settings.blockWeeks: invalid ${JSON.stringify(v.blockWeeks)} - using ${V1_BLOCK_WEEKS.default}`); }
    else {
      const c = Math.min(V1_BLOCK_WEEKS.max, Math.max(V1_BLOCK_WEEKS.min, b));
      if(c !== v.blockWeeks){ set("blockWeeks", c); note(`settings.blockWeeks: ${JSON.stringify(v.blockWeeks)} -> ${c}`); }
    }
  }
  if("run10k" in v && v.run10k != null){
    const r = toNumber(v.run10k);
    if(!(finite(r) && r > 0 && r <= 6*3600)){ set("run10k", null); note(`settings.run10k: invalid ${JSON.stringify(v.run10k)} - cleared`); }
    else if(r !== v.run10k){ set("run10k", r); note(`settings.run10k: converted`); }
  }
  return n;
}

// Profile: facts about the person, kept for the coming program engine.
//   bodyweightKg   number 30-250 or null      bodyweightAt  ISO date of the last edit
//   sex            "female" | "male" | null   (null = not given or "prefer not to say")
//   trainingHistory "lt1" | "1to3" | "3plus" | "compete" | null
//   equipment      string[] of gym checklist ids (js/gen/equipment.js), or null = not chosen (treat as a full gym)
//   gymPreset      "full" | "box" | "home" | "minimal" | null (the preset the list started from)
//   runGoal        { distanceM: 5000 | 10000 | 21097.5, timeSec } or null (= the program's default goal)
// Unknown fields are kept as they are, so a newer engine can add its own.
function repairProfile(v, note){
  if(!isObj(v)){ note(`profile: expected an object, got ${kind(v)} - reset`); return {}; }
  let n = v;
  const set = (k, val) => { if(n === v) n = { ...v }; n[k] = val; };
  if("bodyweightKg" in v && v.bodyweightKg != null){
    const bw = toNumber(v.bodyweightKg);
    if(!(finite(bw) && bw >= BODYWEIGHT_MIN && bw <= BODYWEIGHT_MAX)){ set("bodyweightKg", null); note(`profile.bodyweightKg: invalid ${JSON.stringify(v.bodyweightKg)} - cleared`); }
    else if(bw !== v.bodyweightKg){ set("bodyweightKg", bw); note(`profile.bodyweightKg: converted`); }
  }
  if("bodyweightAt" in v && v.bodyweightAt != null && !validDate(v.bodyweightAt)){ set("bodyweightAt", null); note(`profile.bodyweightAt: cleared invalid date`); }
  const oneOf = (k, allowed) => {
    if(k in v && v[k] != null && !allowed.includes(v[k])){ set(k, null); note(`profile.${k}: unknown ${JSON.stringify(v[k])} - cleared`); }
  };
  oneOf("sex", SEXES);
  oneOf("trainingHistory", TRAINING_HISTORY);
  oneOf("gymPreset", GYM_PRESETS);
  if("equipment" in v && v.equipment != null){
    if(!Array.isArray(v.equipment)){ set("equipment", null); note(`profile.equipment: expected a list - cleared`); }
    else {
      const clean = [...new Set(v.equipment.filter(x => typeof x === "string" && x.trim()))];
      if(clean.length !== v.equipment.length){ set("equipment", clean); note(`profile.equipment: dropped invalid or repeated items`); }
    }
  }
  if("runGoal" in v && v.runGoal != null){
    const g = v.runGoal;
    const dist = isObj(g) ? toNumber(g.distanceM) : NaN, sec = isObj(g) ? toNumber(g.timeSec) : NaN;
    if(!RUN_GOAL_DISTANCES.includes(dist) || !(finite(sec) && sec > 0 && sec <= 6*3600)){ set("runGoal", null); note(`profile.runGoal: invalid ${JSON.stringify(g)} - cleared`); }
    else if(dist !== g.distanceM || sec !== g.timeSec){ set("runGoal", { ...g, distanceM: dist, timeSec: sec }); note(`profile.runGoal: converted`); }
  }
  return n;
}

// Day notes: free text per weekday name ("Monday"...), shared by every
// program, at most DAY_NOTE_MAX characters each.
function repairDayNotes(v, note){
  if(!isObj(v)){ note(`dayNotes: expected an object, got ${kind(v)} - reset`); return {}; }
  let n = v;
  const edit = () => { if(n === v) n = { ...v }; return n; };
  Object.entries(v).forEach(([day, text]) => {
    if(!DAY_ORDER.includes(day)){ delete edit()[day]; note(`dayNotes.${day}: dropped (not a day)`); return; }
    const t = textOrNull(text);
    if(t === null){ delete edit()[day]; note(`dayNotes.${day}: dropped ${kind(text)}`); return; }
    if(t.length > DAY_NOTE_MAX){ edit()[day] = t.slice(0, DAY_NOTE_MAX); note(`dayNotes.${day}: cut to ${DAY_NOTE_MAX} characters`); }
    else if(t !== text){ edit()[day] = t; note(`dayNotes.${day}: fixed type`); }
  });
  return n;
}


// ---------- Schema 2 ----------

const LOAD_SETS = ["men", "women"];
const intIn = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;

// One program's settings (engine.md §a.2). Anything the engine can't build a
// week from is reset to the program's defaults at the same level.
function repairProgramSettings(key, s, where, note, sex){
  const def = programDef(key), course = def.course;
  const fresh = (tier, templateSet) => defaultProgramSettings(key, TIERS.includes(tier) && def.tiers[tier] ? tier : "beginner", { sex, templateSet: course ? templateSet : undefined });
  if(!isObj(s)){ note(`${where}: expected an object, got ${kind(s)} - reset to defaults`); return fresh("beginner"); }
  let n = s;
  const set = (k, val) => { if(n === s) n = { ...s }; if(val === undefined) delete n[k]; else n[k] = val; };
  if(!TIERS.includes(s.tier)){ set("tier", "beginner"); note(`${where}.tier: unknown ${JSON.stringify(s.tier)} - using beginner`); }
  // A course has its own level and length, and a version it knows.
  if(course){
    if(!def.tiers[n.tier]) set("tier", Object.keys(def.tiers)[0]);
    if(s.course !== true) set("course", true);
    if(s.blockWeeks !== course.weeks) set("blockWeeks", course.weeks);
    if(!course.versions.some(v => v.id === (s.templateSet || "standard"))){ set("templateSet", "standard"); note(`${where}.templateSet: unknown ${JSON.stringify(s.templateSet)} - using standard`); }
  }
  ["strengthTier", "runTier"].forEach(k => { if(k in s && !TIERS.includes(s[k])){ set(k, n.tier); note(`${where}.${k}: unknown - using ${n.tier}`); } });
  const bw = toNumber(s.blockWeeks);
  if(!course && !Number.isInteger(bw)){ set("blockWeeks", 6); note(`${where}.blockWeeks: invalid ${JSON.stringify(s.blockWeeks)} - using 6`); }
  else if(!course){ const c = Math.min(12, Math.max(4, bw)); if(c !== s.blockWeeks){ set("blockWeeks", c); note(`${where}.blockWeeks: ${JSON.stringify(s.blockWeeks)} -> ${c}`); } }
  if(typeof s.templateSet !== "string" || !s.templateSet){ set("templateSet", "standard"); note(`${where}.templateSet: missing - using standard`); }
  if(!LOAD_SETS.includes(s.loadSet)){ set("loadSet", sex === "female" ? "women" : "men"); note(`${where}.loadSet: fixed`); }
  if("hyrox" in s && s.hyrox != null){
    const h = s.hyrox;
    if(!isObj(h)){ set("hyrox", undefined); note(`${where}.hyrox: dropped ${kind(h)}`); }
    else {
      let hh = h;
      const hset = (k, val) => { if(hh === h) hh = { ...h }; hh[k] = val; };
      if(h.raceDate != null && !isDateKey(h.raceDate)){ hset("raceDate", null); note(`${where}.hyrox.raceDate: cleared invalid date`); }
      if(h.goalSec != null && !(finite(h.goalSec) && h.goalSec > 0)){ hset("goalSec", null); note(`${where}.hyrox.goalSec: cleared`); }
      if(hh !== h) set("hyrox", hh);
    }
  }
  const days = toNumber(s.daysPerWeek);
  const wd = Array.isArray(s.preferredWeekdays) ? [...new Set(s.preferredWeekdays.filter(d => intIn(d, 0, 6)))] : null;
  if(!intIn(days, 1, 7) || !templateFor(key, { ...n, daysPerWeek: days })){
    const d = fresh(n.tier, n.templateSet);
    note(`${where}: no ${key} week for ${JSON.stringify(s.daysPerWeek)} days at ${n.tier} - reset to ${d.daysPerWeek} days`);
    return { ...d, ...(n.hyrox ? { hyrox: n.hyrox } : {}) };
  }
  if(days !== s.daysPerWeek) set("daysPerWeek", days);
  if(!wd || wd.length !== days){
    const d = fresh(n.tier, n.templateSet);
    set("preferredWeekdays", d.daysPerWeek === days ? d.preferredWeekdays : DAY_ORDER.slice(0, days).map((_, i) => i));
    note(`${where}.preferredWeekdays: didn't match ${days} days - reset`);
  } else if(wd.length !== s.preferredWeekdays.length) set("preferredWeekdays", wd);
  return n;
}

// The profile (engine.md §a.1): the person's facts (repairProfile) plus the
// active program and each program's settings. Unknown fields are kept.
function repairProfileV2(v, note){
  if(!isObj(v)){ note(`profile: expected an object, got ${kind(v)} - reset`); return defaultProfile(); }
  let n = repairProfile(v, note);
  const set = (k, val) => { if(n === v) n = { ...n }; n[k] = val; };
  if(n.schema !== SCHEMA_VERSION) set("schema", SCHEMA_VERSION);
  if(!isObj(n.programs)){ set("programs", {}); if(v.programs !== undefined) note(`profile.programs: expected an object - reset`); }
  else {
    let progs = n.programs;
    Object.entries(n.programs).forEach(([k, s]) => {
      if(!PROGRAM_KEYS.includes(k)){ if(progs === n.programs) progs = { ...progs }; delete progs[k]; note(`profile.programs.${k}: dropped (unknown program)`); return; }
      const fixed = repairProgramSettings(k, s, `profile.programs.${k}`, note, n.sex);
      if(fixed !== s){ if(progs === n.programs) progs = { ...progs }; progs[k] = fixed; }
    });
    if(progs !== n.programs) set("programs", progs);
  }
  // activeProgram is checked against programStates in repairData.
  return n;
}

const EVENT_CHECKS = {
  tmSet: e => typeof e.exercise === "string" && !!e.exercise && finite(e.kg) && e.kg > 0 && e.kg <= MAX_ONE_RM,
  start: e => isDateKey(e.weekId),
  setWeek: e => isDateKey(e.weekId) && intIn(e.weekIndex, 0, 11),
  blockLength: e => intIn(e.weeks, 4, 12),
  testSkipped: e => isDateKey(e.weekId),
};

// A program's history (engine.md §a.3): events, swaps and saved layouts.
function repairProgramState(key, st, where, note){
  if(!isObj(st)){ note(`${where}: dropped ${kind(st)}`); return undefined; }
  let n = st;
  const set = (k, val) => { if(n === st) n = { ...st }; n[k] = val; };
  if(st.program !== key){ set("program", key); note(`${where}.program: fixed`); }
  if(!Array.isArray(st.events)){ set("events", []); note(`${where}.events: expected a list - emptied`); }
  else {
    const events = [];
    st.events.forEach((e, i) => {
      let ev = e;
      if(isObj(e) && e.type === "tmSet" && !finite(e.kg) && finite(toNumber(e.kg))){ ev = { ...e, kg: toNumber(e.kg) }; note(`${where}.events[${i}].kg: converted`); }
      const ok = isObj(ev) && typeof ev.type === "string" && validDate(ev.at) && (!EVENT_CHECKS[ev.type] || EVENT_CHECKS[ev.type](ev));
      if(!ok){ note(`${where}.events[${i}]: dropped (invalid ${isObj(e) && typeof e.type === "string" ? e.type : "event"})`); return; }
      events.push(ev);
    });
    if(events.length !== st.events.length || events.some((e, i) => e !== st.events[i])) set("events", events);
  }
  if(!Array.isArray(st.swaps)){ set("swaps", []); if(st.swaps !== undefined) note(`${where}.swaps: expected a list - emptied`); }
  else {
    const swaps = st.swaps.filter((s, i) => {
      const ok = isObj(s) && typeof s.key === "string" && typeof s.exercise === "string";
      if(!ok) note(`${where}.swaps[${i}]: dropped`);
      return ok;
    });
    if(swaps.length !== st.swaps.length) set("swaps", swaps);
  }
  if(!isObj(st.layoutOverrides)){ set("layoutOverrides", {}); if(st.layoutOverrides !== undefined) note(`${where}.layoutOverrides: expected an object - emptied`); }
  else {
    let lo = st.layoutOverrides;
    Object.entries(st.layoutOverrides).forEach(([k, lay]) => {
      const ok = Array.isArray(lay) && lay.length === 7 && lay.every(d => Array.isArray(d) && d.every(x => typeof x === "string"));
      if(!ok){ if(lo === st.layoutOverrides) lo = { ...lo }; delete lo[k]; note(`${where}.layoutOverrides.${k}: dropped (not a 7-day layout)`); }
    });
    if(lo !== st.layoutOverrides) set("layoutOverrides", lo);
  }
  return n;
}

function repairProgramStates(v, note){
  if(!isObj(v)){ note(`programStates: expected an object, got ${kind(v)} - reset`); return {}; }
  let n = v;
  Object.entries(v).forEach(([k, st]) => {
    const where = `programStates.${k}`;
    const fixed = PROGRAM_KEYS.includes(k) ? repairProgramState(k, st, where, note) : (note(`${where}: dropped (unknown program)`), undefined);
    if(fixed === st) return;
    if(n === v) n = { ...v };
    if(fixed === undefined) delete n[k]; else n[k] = fixed;
  });
  return n;
}

// Set ticks for one training week: { weekId, ticks: { cardKey: [tick] } },
// a tick being true, false or "logged" (a saved set; state.js setTicksFor).
function repairSetTicks(v, note){
  if(!isObj(v)){ note(`setTicks: expected an object, got ${kind(v)} - reset`); return {}; }
  if(!Object.keys(v).length) return v;
  if(!isDateKey(v.weekId) || !isObj(v.ticks)){ note(`setTicks: invalid week or ticks - reset`); return {}; }
  let ticks = v.ticks;
  Object.entries(v.ticks).forEach(([k, arr]) => {
    if(!Array.isArray(arr)){ if(ticks === v.ticks) ticks = { ...ticks }; delete ticks[k]; note(`setTicks.${k}: dropped`); }
    else if(arr.some(b => typeof b !== "boolean" && b !== "logged")){ if(ticks === v.ticks) ticks = { ...ticks }; ticks[k] = arr.map(b => b === "logged" ? b : !!b); note(`setTicks.${k}: fixed`); }
  });
  return ticks === v.ticks ? v : { ...v, ticks };
}

function repairMeta(v, note){
  if(!isObj(v)){ note(`meta: expected an object, got ${kind(v)} - reset`); return { schema: SCHEMA_VERSION }; }
  let n = v;
  if("setupPending" in v && typeof v.setupPending !== "boolean"){ n = { ...n, setupPending: !!v.setupPending }; note(`meta.setupPending: fixed type`); }
  return n;
}

// The old data as it was before the upgrade, kept for export and rollback.
function repairArchive(v, note){
  if(v === null || isObj(v)) return v;
  note(`archive: expected an object, got ${kind(v)} - removed`);
  return null;
}

const REPAIRERS_V1 = { oneRMs: repairOneRMs, logs: repairLogs, journal: repairJournal, prs: repairPrs,
  slotState: repairSlotState, dayWods: repairDayWods, setTicks: repairSetTicksV1, settings: repairSettings,
  profile: repairProfile, dayNotes: repairDayNotes };

const REPAIRERS = { profile: repairProfileV2, programStates: repairProgramStates, logs: repairLogs, journal: repairJournal,
  dayWods: repairDayWodsBy(isDateKey, "a date"), setTicks: repairSetTicks, dayNotes: repairDayNotes, legacyPrs: repairPrs,
  meta: repairMeta, archive: repairArchive };

function kind(v){ return v === null ? "null" : Array.isArray(v) ? "a list" : typeof v; }

function repairKeys(raw, keys, repairers, empty){
  const data = {}, repairs = [], changed = new Set();
  keys.forEach(key => {
    const v = raw ? raw[key] : undefined;
    if(v === undefined){ data[key] = empty[key]; return; }
    const notes = [];
    data[key] = repairers[key](v, msg => notes.push(msg));
    if(notes.length){ repairs.push(...notes); changed.add(key); }
  });
  return { data, repairs, changed };
}

// Validate and repair the old app's data (schema 1), before upgrading it.
export function repairV1(raw){
  return repairKeys(raw, V1_KEYS, REPAIRERS_V1, structuredCloneSafe(EMPTY_V1));
}

// Validate and repair a full schema 2 data object. Missing keys get empty
// defaults; the active program always has settings and a state.
// Returns { data, repairs: [message], changed: Set(keys) }. Valid data comes
// back unchanged (same values), so repair is idempotent.
export function repairData(raw, { now = new Date() } = {}){
  const r = repairKeys(raw, DATA_KEYS, REPAIRERS, EMPTY());
  const { profile, programStates } = r.data;
  const active = profile.activeProgram;
  if(!PROGRAM_KEYS.includes(active) || !profile.programs[active] || !programStates[active]){
    const fixed = withActiveProgram({ profile, programStates }, { now });
    r.data.profile = fixed.profile;
    r.data.programStates = fixed.programStates;
    if(raw && raw.profile !== undefined){
      r.repairs.push(`profile.activeProgram: ${JSON.stringify(active)} had no settings or history - using ${fixed.profile.activeProgram}`);
      r.changed.add("profile"); r.changed.add("programStates");
    }
  }
  return r;
}
function structuredCloneSafe(v){ return JSON.parse(JSON.stringify(v)); }

// The old data, upgraded: repairV1, then upgradeFromV1 (migrate()), then the
// schema 2 checks. Throws when migrate() fails.
//   input  the old values, parsed (null where the text wasn't JSON)
//   raw    the old values exactly as stored, for the archive (default input)
export function upgradeV1(input, { now, origin = "upgrade", raw = input } = {}){
  const v1 = repairV1(input);
  const up = upgradeFromV1(v1.data, { now, raw, origin });
  const v2 = repairData(up, { now });
  return { data: v2.data, repairs: [...v1.repairs, ...v2.repairs], report: up.meta.report };
}

// ============================================================
// Summary, export, import
// ============================================================

// Counts for a backup or an import, from schema 1 or schema 2 data.
export function summarize(data){
  const logs = (data && Array.isArray(data.logs)) ? data.logs : [];
  const times = logs.map(l => isObj(l) ? new Date(l.date).getTime() : NaN).filter(t => !isNaN(t));
  let prs = 0;
  if(data && Array.isArray(data.prs)) prs = data.prs.length;
  else { try{ prs = personalRecords(logs.filter(isObj)).length; }catch{ prs = 0; } }
  return {
    logs: logs.length,
    prs,
    journal: (data && Array.isArray(data.journal)) ? data.journal.length : 0,
    from: times.length ? localDateKey(new Date(Math.min(...times))) : null,
    to: times.length ? localDateKey(new Date(Math.max(...times))) : null,
  };
}

export function exportFilename(now = new Date()){ return `ironlog-backup-${localDateKey(now)}.json`; }

// Everything, archive included: { app, schemaVersion: 2, exportedAt, data }.
export function buildExport(data, now = new Date()){
  const out = { app: "iron-log", schemaVersion: SCHEMA_VERSION, exportedAt: new Date(now).toISOString(), data: {} };
  const empty = EMPTY();
  DATA_KEYS.forEach(k => { out.data[k] = data[k] === undefined ? empty[k] : data[k]; });
  return out;
}

// Is this body schema 2 data?
const isV2Body = (obj, body) => obj.schemaVersion === SCHEMA_VERSION || "programStates" in body || (isObj(body.profile) && body.profile.schema === SCHEMA_VERSION);

// Parse and validate a backup file, schema 1 or 2. Never throws. Old files go
// through the same upgrade as old data on this phone.
// Returns { ok:true, data, summary, repairs, schemaVersion, exportedAt, upgraded } or
// { ok:false, code, error }, where code is "invalid" or "newer".
export function parseImport(text, { now = new Date() } = {}){
  const bad = error => ({ ok:false, code:"invalid", error });
  let obj;
  try{ obj = JSON.parse(text); }catch{ return bad("That file isn't valid JSON - is it an Iron Log backup?"); }
  if(!isObj(obj)) return bad("That file isn't an Iron Log backup.");
  // Accept both the export wrapper and a bare { logs, ... } object.
  const body = isObj(obj.data) ? obj.data : obj;
  if(obj.app !== undefined && obj.app !== "iron-log") return bad("That file is from a different app.");
  const version = finite(obj.schemaVersion) ? obj.schemaVersion : 0;
  if(version > SCHEMA_VERSION) return { ok:false, code:"newer", error:"That backup is from a newer version of Iron Log. Update the app and try again." };
  const exportedAt = validDate(obj.exportedAt) ? obj.exportedAt : null;
  if(isV2Body(obj, body)){
    if(!DATA_KEYS.some(k => k in body)) return bad("That file has no Iron Log data in it.");
    const { data, repairs } = repairData(body, { now });
    return { ok:true, data, repairs, schemaVersion: version, exportedAt, upgraded: false, summary: summarize(data) };
  }
  if(!V1_KEYS.some(k => k in body)) return bad("That file has no Iron Log data in it.");
  try{
    const { data, repairs } = upgradeV1(structuredCloneSafe(body), { now, origin: "import" });
    return { ok:true, data, repairs, schemaVersion: version, exportedAt, upgraded: true, summary: summarize(data) };
  }catch{
    return bad("That backup couldn't be read by this version of Iron Log.");
  }
}

// ============================================================
// Backends
// ============================================================

// localStorage, read lazily so the module imports cleanly under Node. Keys
// are given without PREFIX ("v2:logs", "logs").
export function localStorageBackend(getStorage = () => globalThis.localStorage){
  return {
    read(key){ return getStorage().getItem(PREFIX + key); },
    write(key, text){ getStorage().setItem(PREFIX + key, text); },
    remove(key){ getStorage().removeItem(PREFIX + key); },
  };
}

// In-memory backend for tests. `failWrites` simulates a full quota.
export function memoryBackend(initial = {}){
  const m = { ...initial };
  return {
    map: m, failWrites: false,
    read(key){ return key in m ? m[key] : null; },
    write(key, text){ if(this.failWrites){ const e = new Error("quota"); e.name = "QuotaExceededError"; throw e; } m[key] = text; },
    remove(key){ delete m[key]; },
  };
}

// ============================================================
// Store
// ============================================================

// `upgradeOld` is the old-data upgrade (replaceable in tests).
export function createStore({ backend = localStorageBackend(), backups = null, logger = console, upgradeOld = upgradeV1 } = {}){
  const cache = {};
  const subs = new Set();
  const failing = new Set();
  let lastRepairs = [];
  let storedVersion = 0;
  let lastSavedAt = null;   // when this device last held everything saved
  let oldValues = null;     // the old app's values, as read for the upgrade
  let upgrade = null;       // { from, report, backupId } after an upgrade this load

  const emit = ev => subs.forEach(fn => { try{ fn(ev); }catch(e){ logger.error(e); } });
  const storageKey = key => key === "schemaVersion" ? VERSION_KEY : STORAGE_KEYS[key];
  const valueOf = key => key === "schemaVersion" ? SCHEMA_VERSION : cache[key];

  // Schema 2 keys only: nothing here can write an old key.
  function writeRaw(key, value){
    try{
      backend.write(storageKey(key), JSON.stringify(value));
      lastSavedAt = new Date();
      const was = failing.delete(key);
      // Storage works again: retry anything that failed earlier.
      if(failing.size) [...failing].forEach(k => {
        try{ backend.write(storageKey(k), JSON.stringify(valueOf(k))); failing.delete(k); }catch{}
      });
      if(was || !failing.size) emit({ type:"recovered", key, failing: failing.size > 0 });
      return true;
    }catch(error){
      failing.add(key);
      logger.error(`Iron Log: could not save "${key}"`, error);
      emit({ type:"saveError", key, error, failing: true });
      return false;
    }
  }

  // Read and parse keys. Unparseable text is kept as { __unparseable: text }
  // in `raw` (for backups) and passed to repair as null.
  function readKeys(names, keyOf){
    const raw = {}, parsed = {}, unreadable = [];
    names.forEach(name => {
      let text = null;
      try{ text = backend.read(keyOf(name)); }catch(e){ logger.warn(`Iron Log: could not read "${keyOf(name)}"`, e); }
      if(text === null || text === undefined) return;
      try{ raw[name] = parsed[name] = JSON.parse(text); }
      catch{ unreadable.push(name); raw[name] = { __unparseable: text }; parsed[name] = null; }
    });
    return { raw, parsed, unreadable, found: Object.keys(raw).length > 0 };
  }
  function readVersion(key){
    try{ const t = backend.read(key); if(t == null) return null; const v = JSON.parse(t); return finite(v) ? v : 0; }catch{ return null; }
  }
  function keep(data){ DATA_KEYS.forEach(k => { cache[k] = data[k]; }); }
  function writeAll(){
    let ok = true;
    DATA_KEYS.forEach(k => { ok = writeRaw(k, cache[k]) && ok; });
    return writeRaw("schemaVersion", SCHEMA_VERSION) && ok;   // last: marks schema 2 as complete
  }

  const api = {
    // Load schema 2 data, upgrading the old app's data first if this is the
    // first load since the upgrade, or starting fresh on a new phone.
    // Every key is validated and repaired; repaired values are written back
    // (after a backup of the raw values when backups are available).
    // Throws an Error with code "upgrade-failed" when old data can't be
    // upgraded; nothing has been written then.
    async load({ now = new Date() } = {}){
      upgrade = null;
      const version = readVersion(VERSION_KEY);
      if(version !== null){
        storedVersion = version;
        const { raw, parsed, unreadable } = readKeys(DATA_KEYS, storageKey);
        const { data, repairs, changed } = repairData(parsed, { now });
        unreadable.forEach(k => repairs.unshift(`${k}: stored value was not valid JSON - reset`));
        lastRepairs = repairs;
        if(repairs.length){
          logger.warn(`Iron Log repaired ${repairs.length} stored value(s):\n- ${repairs.join("\n- ")}`);
          if(backups) await backups.add({ schemaVersion: version, data: raw }, "before-repair", now).catch(() => {});
        }
        keep(data);
        changed.forEach(k => writeRaw(k, data[k]));
        unreadable.forEach(k => { if(!changed.has(k)) writeRaw(k, data[k]); });
        if(version < SCHEMA_VERSION) writeRaw("schemaVersion", SCHEMA_VERSION);
        if(!failing.size) lastSavedAt = new Date();
        return { data: { ...cache }, repairs, schemaVersion: version };
      }

      const old = readKeys(V1_KEYS, k => k);
      if(old.found){
        oldValues = old.raw;
        const from = readVersion(V1_VERSION_KEY) ?? 0;
        storedVersion = from;
        // 1. A safety backup of the old values, before anything is upgraded.
        const backupId = backups ? await backups.add({ schemaVersion: from, data: old.raw }, "before-upgrade", now).catch(() => null) : null;
        // 2. Upgrade in memory.
        let up;
        try{ up = upgradeOld(old.parsed, { now, raw: old.raw }); }
        catch(cause){
          logger.error("Iron Log: couldn't upgrade the stored data", cause);
          const err = new Error("Couldn't upgrade the stored data");
          err.code = "upgrade-failed"; err.cause = cause; err.backupId = backupId;
          throw err;
        }
        old.unreadable.forEach(k => up.repairs.unshift(`${k}: stored value was not valid JSON - left out`));
        up.data.meta = { ...up.data.meta, backupId };
        lastRepairs = up.repairs;
        if(up.repairs.length) logger.warn(`Iron Log repaired ${up.repairs.length} value(s) while upgrading:\n- ${up.repairs.join("\n- ")}`);
        // 3. Write schema 2. The old keys are left exactly as they were.
        keep(up.data);
        writeAll();
        upgrade = { from, report: up.report, backupId };
        if(!failing.size) lastSavedAt = new Date();
        return { data: { ...cache }, repairs: up.repairs, schemaVersion: from, upgraded: true, report: up.report };
      }

      // A new phone.
      storedVersion = 0;
      lastRepairs = [];
      keep(freshData({ now }));
      writeAll();
      if(!failing.size) lastSavedAt = new Date();
      return { data: { ...cache }, repairs: [], schemaVersion: 0, fresh: true };
    },
    // Re-read every key after another tab changed them (a "storage" event),
    // so this tab's next save doesn't write back stale data. Repairs are
    // applied in memory only: nothing is written here.
    reread({ now = new Date() } = {}){
      const { parsed } = readKeys(DATA_KEYS, storageKey);
      keep(repairData(parsed, { now }).data);
      return { ...cache };
    },
    async get(key){ return cache[key]; },
    async set(key, value){
      if(!DATA_KEYS.includes(key)) throw new Error(`unknown key ${key}`);
      cache[key] = value;
      const ok = writeRaw(key, value);
      emit({ type:"change", key });
      return ok;
    },
    // Replace every key at once (import / restore). `data` is schema 2.
    async replaceAll(data, { now = new Date() } = {}){
      const { data: clean } = repairData(data, { now });
      keep(clean);
      const ok = writeAll();
      emit({ type:"replaced" });
      return ok;
    },
    // Write every key that failed to save again ("Try again"). True when all saved.
    retry(){
      [...failing].forEach(k => writeRaw(k, valueOf(k)));
      return failing.size === 0;
    },
    subscribe(fn){ subs.add(fn); return () => subs.delete(fn); },
    snapshot(){ const data = {}; DATA_KEYS.forEach(k => { data[k] = cache[k]; }); return { schemaVersion: SCHEMA_VERSION, data }; },
    exportData(now = new Date()){ return { filename: exportFilename(now), json: JSON.stringify(buildExport(api.snapshot().data, now), null, 2) }; },
    // The old app's values as read for the upgrade (for a download when the
    // upgrade failed), in the old backup format.
    exportOld(now = new Date()){
      if(!oldValues) return null;
      return { filename: exportFilename(now), json: JSON.stringify({ app: "iron-log", schemaVersion: storedVersion, exportedAt: new Date(now).toISOString(), data: oldValues }, null, 2) };
    },
    get saveFailing(){ return failing.size > 0; },
    get lastSavedAt(){ return failing.size ? null : lastSavedAt; },
    get repairs(){ return lastRepairs; },
    get storedSchemaVersion(){ return storedVersion; },
    get upgrade(){ return upgrade; },
    backups,
  };
  return api;
}

// ============================================================
// Automatic backups (IndexedDB)
// ============================================================
// Snapshots of all data, newest first. Pools are pruned separately so a run
// of imports can't push out the daily history: BACKUPS_KEPT daily ("auto")
// backups, SAFETY_BACKUPS_KEPT safety backups (import, restore, repair), and
// the old data from before the upgrade, which is never pruned. Every method
// resolves (to null / [] on failure) so missing IndexedDB is silent.
const poolOf = b => b.reason === "auto" ? "daily" : b.reason === "before-upgrade" ? "upgrade" : "safety";

export function createBackups(adapter){
  const safe = async (fn, fallback) => { try{ return await fn(); }catch{ return fallback; } };
  const api = {
    async list(){
      return safe(async () => (await adapter.all())
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map(({ data, ...meta }) => meta), []);
    },
    async get(id){ return safe(() => adapter.get(id), null); },
    async add(snapshot, reason = "auto", now = new Date()){
      return safe(async () => {
        const createdAt = new Date(now).toISOString();
        const rec = { id: `${createdAt}-${Math.random().toString(36).slice(2, 8)}`, createdAt, day: localDateKey(now),
                      reason, schemaVersion: snapshot.schemaVersion, summary: summarize(snapshot.data), data: snapshot.data };
        await adapter.put(rec);
        const all = (await adapter.all()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        const daily = all.filter(b => poolOf(b) === "daily"), safety = all.filter(b => poolOf(b) === "safety");
        for(const old of [...daily.slice(BACKUPS_KEPT), ...safety.slice(SAFETY_BACKUPS_KEPT)]) await adapter.remove(old.id);
        return rec.id;
      }, null);
    },
    // Take an automatic snapshot unless one was already taken today.
    async autoDaily(snapshot, now = new Date()){
      return safe(async () => {
        const today = localDateKey(now);
        const all = await adapter.all();
        if(all.some(b => b.reason === "auto" && b.day === today)) return null;
        return api.add(snapshot, "auto", now);
      }, null);
    },
  };
  return api;
}

export function memoryBackupAdapter(){
  const m = new Map();
  return {
    async all(){ return [...m.values()]; },
    async get(id){ return m.get(id) || null; },
    async put(rec){ m.set(rec.id, JSON.parse(JSON.stringify(rec))); },
    async remove(id){ m.delete(id); },
  };
}

export function indexedDbAdapter(idb = globalThis.indexedDB, name = "ironlog-backups"){
  let dbp = null;
  const open = () => dbp || (dbp = new Promise((resolve, reject) => {
    if(!idb) return reject(new Error("IndexedDB unavailable"));
    const req = idb.open(name, 1);
    req.onupgradeneeded = () => { req.result.createObjectStore("snapshots", { keyPath: "id" }); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error("IndexedDB blocked"));
  }));
  const tx = async (mode, fn) => {
    const db = await open();
    return new Promise((resolve, reject) => {
      const t = db.transaction("snapshots", mode);
      const req = fn(t.objectStore("snapshots"));
      t.oncomplete = () => resolve(req ? req.result : undefined);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  };
  return {
    all: () => tx("readonly", s => s.getAll()),
    get: id => tx("readonly", s => s.get(id)),
    put: rec => tx("readwrite", s => s.put(rec)),
    remove: id => tx("readwrite", s => s.delete(id)),
  };
}

// The app's default store.
export const store = createStore({ backups: createBackups(indexedDbAdapter()) });
