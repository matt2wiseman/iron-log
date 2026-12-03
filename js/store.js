// Storage layer: the only module that touches localStorage or IndexedDB.
//
// Values live in localStorage under "ironlog:<key>" as JSON, in the same
// shapes the app has always used, plus "ironlog:schemaVersion". On load every
// key is validated and repaired (bad entries dropped or fixed, never a blank
// app). The store keeps an in-memory copy, so export still works when writes
// are failing. The API is async (get/set/subscribe) so a sync backend can
// replace localStorage later without touching the UI.
//
// The validation, export and import helpers are pure and run under Node.

import { SCHEMA_VERSION } from "./engine/migrations.js";
import { PROGRAMS, DAY_ORDER, DEFAULT_PROGRAM_KEY, DEFAULT_BLOCK_WEEKS, MIN_BLOCK_WEEKS, MAX_BLOCK_WEEKS } from "./engine/data.js";
import { localDateKey } from "./engine/dates.js";

export const PREFIX = "ironlog:";
export const DATA_KEYS = ["oneRMs", "logs", "journal", "prs", "slotState", "dayWods", "setTicks", "settings", "profile", "dayNotes"];
export const MAX_ONE_RM = 500;
export const BODYWEIGHT_MIN = 30, BODYWEIGHT_MAX = 250;
export const DAY_NOTE_MAX = 1000;
export const SEXES = ["female", "male"];                     // null = not given / prefer not to say
export const TRAINING_HISTORY = ["lt1", "1to3", "3plus", "compete"];
export const GYM_PRESETS = ["full", "box", "home", "minimal"];
export const RUN_GOAL_DISTANCES = [5000, 10000, 21097.5];  // 5k, 10k, half marathon (metres)
export const BACKUPS_KEPT = 7;          // daily ("auto") backups
export const SAFETY_BACKUPS_KEPT = 3;   // before-import / restore / repair, kept separately
const EMPTY = { oneRMs: {}, logs: [], journal: [], prs: [], slotState: {}, dayWods: {}, setTicks: {}, settings: {}, profile: {}, dayNotes: {} };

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

const LOG_NUMBERS = ["sets", "reps", "weight", "km", "sec", "newRun10k", "prevRun10k"];
const LOG_TEXT = ["id", "day", "type", "exerciseId", "exerciseName", "lift", "movement", "programKey", "slot", "role",
                  "title", "format", "timeCap", "rawText", "result", "notes"];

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

function repairDayWods(v, note){
  if(!isObj(v)){ note(`dayWods: expected an object, got ${kind(v)} - reset`); return {}; }
  const out = {};
  Object.entries(v).forEach(([day, w]) => {
    const where = `dayWods.${day}`;
    if(!DAY_ORDER.includes(day)){ note(`${where}: dropped (not a day)`); return; }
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

function repairSetTicks(v, note){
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
  if("programKey" in v && !PROGRAMS[v.programKey]){ set("programKey", DEFAULT_PROGRAM_KEY); note(`settings.programKey: unknown ${JSON.stringify(v.programKey)} - using ${DEFAULT_PROGRAM_KEY}`); }
  if("blockWeeks" in v && v.blockWeeks != null){
    const b = toNumber(v.blockWeeks);
    if(!Number.isInteger(b)){ set("blockWeeks", DEFAULT_BLOCK_WEEKS); note(`settings.blockWeeks: invalid ${JSON.stringify(v.blockWeeks)} - using ${DEFAULT_BLOCK_WEEKS}`); }
    else {
      const c = Math.min(MAX_BLOCK_WEEKS, Math.max(MIN_BLOCK_WEEKS, b));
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
//   equipment      string[] of library gear/equipment ids, or null = not chosen (treat as a full gym)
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

const REPAIRERS = { oneRMs: repairOneRMs, logs: repairLogs, journal: repairJournal, prs: repairPrs,
  slotState: repairSlotState, dayWods: repairDayWods, setTicks: repairSetTicks, settings: repairSettings,
  profile: repairProfile, dayNotes: repairDayNotes };

function kind(v){ return v === null ? "null" : Array.isArray(v) ? "a list" : typeof v; }

// Validate and repair a full data object. Missing keys get empty defaults.
// Returns { data, repairs: [message], changed: Set(keys) }. Valid data comes
// back unchanged (same values), so repair is idempotent.
export function repairData(raw){
  const data = {}, repairs = [], changed = new Set();
  DATA_KEYS.forEach(key => {
    const v = raw ? raw[key] : undefined;
    if(v === undefined){ data[key] = structuredCloneSafe(EMPTY[key]); return; }
    const notes = [];
    const fixed = REPAIRERS[key](v, msg => notes.push(msg));
    data[key] = fixed;
    if(notes.length){ repairs.push(...notes); changed.add(key); }
  });
  return { data, repairs, changed };
}
function structuredCloneSafe(v){ return JSON.parse(JSON.stringify(v)); }

// ============================================================
// Summary, export, import
// ============================================================

export function summarize(data){
  const logs = (data && Array.isArray(data.logs)) ? data.logs : [];
  const times = logs.map(l => isObj(l) ? new Date(l.date).getTime() : NaN).filter(t => !isNaN(t));
  return {
    logs: logs.length,
    prs: (data && Array.isArray(data.prs)) ? data.prs.length : 0,
    journal: (data && Array.isArray(data.journal)) ? data.journal.length : 0,
    from: times.length ? localDateKey(new Date(Math.min(...times))) : null,
    to: times.length ? localDateKey(new Date(Math.max(...times))) : null,
  };
}

export function exportFilename(now = new Date()){ return `ironlog-backup-${localDateKey(now)}.json`; }

export function buildExport(data, now = new Date()){
  const out = { app: "iron-log", schemaVersion: SCHEMA_VERSION, exportedAt: new Date(now).toISOString(), data: {} };
  DATA_KEYS.forEach(k => { out.data[k] = data[k] === undefined ? structuredCloneSafe(EMPTY[k]) : data[k]; });
  return out;
}

// Parse and validate a backup file. Never throws.
// Returns { ok:true, data, summary, repairs, schemaVersion, exportedAt } or
// { ok:false, code, error }, where code is "invalid" or "newer".
export function parseImport(text){
  const bad = error => ({ ok:false, code:"invalid", error });
  let obj;
  try{ obj = JSON.parse(text); }catch{ return bad("That file isn't valid JSON - is it an Iron Log backup?"); }
  if(!isObj(obj)) return bad("That file isn't an Iron Log backup.");
  // Accept both the export wrapper and a bare { oneRMs, logs, ... } object.
  const body = isObj(obj.data) ? obj.data : obj;
  if(obj.app !== undefined && obj.app !== "iron-log") return bad("That file is from a different app.");
  if(!DATA_KEYS.some(k => k in body)) return bad("That file has no Iron Log data in it.");
  const version = finite(obj.schemaVersion) ? obj.schemaVersion : 0;
  if(version > SCHEMA_VERSION) return { ok:false, code:"newer", error:"That backup is from a newer version of Iron Log. Update the app and try again." };
  const { data, repairs } = repairData(body);
  const exportedAt = validDate(obj.exportedAt) ? obj.exportedAt : null;
  return { ok:true, data, repairs, schemaVersion: version, exportedAt, summary: summarize(data) };
}

// ============================================================
// Backends
// ============================================================

// localStorage, read lazily so the module imports cleanly under Node.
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

export function createStore({ backend = localStorageBackend(), backups = null, logger = console } = {}){
  const cache = {};
  const subs = new Set();
  const failing = new Set();
  let lastRepairs = [];
  let storedVersion = 0;
  let lastSavedAt = null;   // when this device last held everything saved

  const emit = ev => subs.forEach(fn => { try{ fn(ev); }catch(e){ logger.error(e); } });

  function writeRaw(key, value){
    try{
      backend.write(key, JSON.stringify(value));
      lastSavedAt = new Date();
      const was = failing.delete(key);
      // Storage works again: retry anything that failed earlier.
      if(failing.size) [...failing].forEach(k => {
        try{ backend.write(k, JSON.stringify(k === "schemaVersion" ? SCHEMA_VERSION : cache[k])); failing.delete(k); }catch{}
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

  const api = {
    // Read, validate and repair every key. Bad entries are dropped or fixed,
    // logged, and the repaired values written back (after a backup of the raw
    // values when backups are available).
    async load(){
      const raw = {};
      const unreadable = [];
      DATA_KEYS.forEach(key => {
        let text = null;
        try{ text = backend.read(key); }catch(e){ logger.warn(`Iron Log: could not read "${key}"`, e); }
        if(text === null || text === undefined) return;
        try{ raw[key] = JSON.parse(text); }
        catch{ unreadable.push(key); raw[key] = { __unparseable: text }; }
      });
      let version = 0;
      try{ const v = JSON.parse(backend.read("schemaVersion")); if(finite(v)) version = v; }catch{}
      storedVersion = version;
      const parsed = { ...raw };
      unreadable.forEach(k => { parsed[k] = null; });
      const { data, repairs, changed } = repairData(parsed);
      unreadable.forEach(k => repairs.unshift(`${k}: stored value was not valid JSON - reset`));
      lastRepairs = repairs;
      if(repairs.length){
        logger.warn(`Iron Log repaired ${repairs.length} stored value(s):\n- ${repairs.join("\n- ")}`);
        if(backups) await backups.add({ schemaVersion: version, data: raw }, "before-repair").catch(() => {});
      }
      DATA_KEYS.forEach(k => { cache[k] = data[k]; });
      changed.forEach(k => writeRaw(k, data[k]));
      unreadable.forEach(k => { if(!changed.has(k)) writeRaw(k, data[k]); });
      if(version < SCHEMA_VERSION) writeRaw("schemaVersion", SCHEMA_VERSION);
      if(!failing.size) lastSavedAt = new Date();
      return { data: { ...cache }, repairs, schemaVersion: version };
    },
    async get(key){ return cache[key]; },
    async set(key, value){
      cache[key] = value;
      const ok = writeRaw(key, value);
      emit({ type:"change", key });
      return ok;
    },
    // Replace every key at once (import / restore).
    async replaceAll(data){
      const { data: clean } = repairData(data);
      let ok = true;
      DATA_KEYS.forEach(k => { cache[k] = clean[k]; ok = writeRaw(k, clean[k]) && ok; });
      writeRaw("schemaVersion", SCHEMA_VERSION);
      emit({ type:"replaced" });
      return ok;
    },
    // Write every key that failed to save again ("Try again"). True when all saved.
    retry(){
      [...failing].forEach(k => writeRaw(k, k === "schemaVersion" ? SCHEMA_VERSION : cache[k]));
      return failing.size === 0;
    },
    subscribe(fn){ subs.add(fn); return () => subs.delete(fn); },
    snapshot(){ const data = {}; DATA_KEYS.forEach(k => { data[k] = cache[k]; }); return { schemaVersion: SCHEMA_VERSION, data }; },
    exportData(now = new Date()){ return { filename: exportFilename(now), json: JSON.stringify(buildExport(api.snapshot().data, now), null, 2) }; },
    get saveFailing(){ return failing.size > 0; },
    get lastSavedAt(){ return failing.size ? null : lastSavedAt; },
    get repairs(){ return lastRepairs; },
    get storedSchemaVersion(){ return storedVersion; },
    backups,
  };
  return api;
}

// ============================================================
// Automatic backups (IndexedDB)
// ============================================================
// Snapshots of all data, newest first. Two pools are pruned separately so a
// run of imports can't push out the daily history: BACKUPS_KEPT daily ("auto")
// backups and SAFETY_BACKUPS_KEPT safety backups (any other reason). Every
// method resolves (to null / [] on failure) so missing IndexedDB is silent.
const isDaily = b => b.reason === "auto";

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
        const daily = all.filter(isDaily), safety = all.filter(b => !isDaily(b));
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
