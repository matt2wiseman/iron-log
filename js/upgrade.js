// The one-time upgrade from the old data (schema 1, the "ironlog:<key>" values
// the old app wrote) to schema 2, plus the data a brand-new install starts
// with. Pure: the store reads and writes; this only transforms.
//
// Order (engine.md §i): the old app's startup fix for inflated singles, then
// migrate(), then make sure the active program has settings and a state.

import { migrate, defaultProfile, ARCHIVE_KEY } from "./gen/index.js";
import { ensureProgram, PROGRAM_KEYS, DEFAULT_PROGRAM } from "./programs.js";

export const SCHEMA_VERSION = 2;

// Frozen from the old program data (js/engine/data.js at 67eaa2c): accessory
// movements logged in metres or seconds, or marked noEstimate, whose old
// "estimated maxes" were nonsense. The old app dropped them on every load.
const NO_ESTIMATE_MOVEMENTS = ["weighted-pull-up", "heavy-farmers-carry", "med-ball-rotational-throw", "landmine-rotation",
  "pallof-press", "suitcase-carry", "cable-woodchop", "med-ball-scoop-toss", "side-plank"];

// The old app's correctInflatedSingles (js/engine/migrations.js at 67eaa2c):
// early builds ran Epley on singles, recording true 1RMs ~3.3% high. Where a
// max still equals the inflated figure from a 1-rep PR, bring it back to the
// weight lifted; drop carry and hold "maxes". Pure.
export function fixInflatedSingles(oneRMs, prs){
  const next = { ...(oneRMs || {}) };
  const fixed = (prs || []).map(p => ({ ...p }));
  const latest = {};
  fixed.forEach(p => { if(!latest[p.lift] || new Date(p.date) > new Date(latest[p.lift].date)) latest[p.lift] = p; });
  fixed.forEach(p => {
    if(p.reps === 1 && p.weight && Math.round(p.estOneRM) === Math.round(p.weight * (1 + 1 / 30))){
      const current = latest[p.lift] === p && Math.round(next[p.lift]) === Math.round(p.estOneRM);
      p.estOneRM = p.weight;
      if(current) next[p.lift] = p.weight;
    }
  });
  NO_ESTIMATE_MOVEMENTS.forEach(k => { delete next[k]; });
  return { oneRMs: next, prs: fixed.filter(p => !NO_ESTIMATE_MOVEMENTS.includes(p.lift)) };
}

// Make sure the active program (and its state) exists; fall back to a valid
// program when the stored one is unknown.
export function withActiveProgram(data, { now, tier } = {}){
  const profile = { ...data.profile };
  if(!PROGRAM_KEYS.includes(profile.activeProgram)){
    profile.activeProgram = Object.keys(profile.programs || {}).find(k => PROGRAM_KEYS.includes(k)) || DEFAULT_PROGRAM;
  }
  const r = ensureProgram({ profile, programStates: data.programStates || {} }, profile.activeProgram, { now, tier });
  return { ...data, profile: r.profile, programStates: r.programStates };
}

// upgradeFromV1(v1, { now, raw }) -> schema 2 data.
//   v1   the old keys, already validated (store.js repairV1)
//   raw  the old values exactly as stored, kept as the archive (default v1)
// Throws if migrate() fails; the caller then leaves everything as it was.
export function upgradeFromV1(v1, { now, raw = v1, origin = "upgrade" } = {}){
  if(!now) throw new Error("upgradeFromV1 needs { now }");
  const fixed = fixInflatedSingles(v1.oneRMs, v1.prs);
  const input = { ...v1, oneRMs: fixed.oneRMs, prs: fixed.prs };
  // migrate() keeps an already-new profile; an empty one is just "no profile".
  if(input.profile && !Object.keys(input.profile).length) delete input.profile;
  const m = migrate(input, { now: new Date(now) });
  const out = withActiveProgram({
    profile: m.profile,
    programStates: m.programStates,
    logs: m.logs,
    journal: m.journal,
    dayWods: m.dayWods,
    setTicks: m.setTicks,
    dayNotes: m.dayNotes,
    legacyPrs: m.legacyPrs,
    meta: { schema: SCHEMA_VERSION, origin, at: new Date(now).toISOString(), report: m.report, setupPending: true },
    archive: { key: ARCHIVE_KEY, at: new Date(now).toISOString(), value: raw },
  }, { now, tier: "intermediate" });
  return out;
}

// A brand-new install: the default program at beginner level, nothing logged.
// meta.setupPending tells onboarding (part B) to run.
export function freshData({ now }){
  const profile = defaultProfile();
  return withActiveProgram({
    profile, programStates: {}, logs: [], journal: [], dayWods: {}, setTicks: {}, dayNotes: {}, legacyPrs: [],
    meta: { schema: SCHEMA_VERSION, origin: "new", at: new Date(now).toISOString(), setupPending: true },
    archive: null,
  }, { now, tier: "beginner" });
}
