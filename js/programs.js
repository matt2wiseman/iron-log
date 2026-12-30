// App-level helpers over the program engine (js/gen): creating a program's
// settings and state, and keeping maxes shared between programs. Pure: every
// function takes `now` and returns new objects. Used by the upgrade, the
// store's repair and the screens.

import { defaultData, defaultProgramSettings, newProgramState, templateForProgram, validDayCounts, defaultLayout, suggestWeekdays } from "./gen/index.js";
import { PROGRAM_KEYS, TIERS } from "./gen/util.js";
import { syncGymSwaps, courseSwaps } from "./gym.js";

export { PROGRAM_KEYS, TIERS };
export const DEFAULT_PROGRAM = "crossfit";

export function programDef(key){
  return defaultData().programs[key] || null;
}

// The template a program's settings use, or null when the combination
// (tier, days, template set) doesn't exist.
export function templateFor(key, s){
  const p = programDef(key);
  if(!p || !s) return null;
  try{ return templateForProgram(p, s.tier, s.daysPerWeek, s.templateSet && s.templateSet !== "standard" ? s.templateSet : undefined) || null; }
  catch{ return null; }
}

// Every tmSet event across program states, oldest first, without repeats.
// Maxes belong to the person, so a program created later starts with them.
export function tmSeeds(programStates){
  const seen = new Set(), out = [];
  for(const st of Object.values(programStates || {})){
    for(const e of (st && st.events) || []){
      if(e.type !== "tmSet") continue;
      const k = `${e.exercise}|${e.kg}|${e.at}|${e.source}`;
      if(seen.has(k)) continue;
      seen.add(k); out.push(e);
    }
  }
  return out.sort((a, b) => String(a.at).localeCompare(String(b.at)));
}

// Append an event to every program state (a max the person types in counts
// for every program, as migrated maxes do).
export function addEventToAll(programStates, ev){
  const out = {};
  for(const [k, st] of Object.entries(programStates || {})) out[k] = { ...st, events: [...(st.events || []), ev] };
  return out;
}

// The training days a person already keeps, on a program they're new to: the
// same weekdays when the program can use them, else the nearest set it can,
// at the nearest day count it offers. `from` is the settings they follow now.
export function carryDays(key, settings, from){
  const own = [...new Set((from && from.preferredWeekdays) || [])].filter(d => Number.isInteger(d) && d >= 0 && d <= 6).sort((a, b) => a - b);
  if(own.length < 2) return settings;
  const set = { templateSet: settings.templateSet };
  const counts = validDayCounts(key, settings.tier, set).options.map(o => o.n);
  if(!counts.length) return settings;
  const n = counts.reduce((best, c) => Math.abs(c - own.length) < Math.abs(best - own.length) ? c : best, counts[0]);
  let days = null;
  try{
    if(n === own.length && !defaultLayout(key, settings.tier, n, own, set).blocked.length) days = own;
    else days = suggestWeekdays(key, settings.tier, n, own, { ...set, limit: 1 })[0] || null;
  }catch{ days = null; }
  return days ? { ...settings, daysPerWeek: n, preferredWeekdays: days } : settings;
}

// Make sure `key` has settings and a state. A new program starts its first
// block in the training week of `now`, at `tier` (default: the active
// program's tier, else beginner), with every max already known, on the
// training days the person keeps now and with swaps for gear they don't have.
// `templateSet`: the version of a course to follow (Intro to Lifting).
export function ensureProgram({ profile, programStates }, key, { now, tier, templateSet } = {}){
  const p = programDef(key);
  if(!p) throw new Error(`unknown program ${key}`);
  let settings = profile.programs && profile.programs[key];
  let state = programStates && programStates[key];
  if(p.course && templateSet && settings && (settings.templateSet || "standard") !== templateSet) settings = null;
  if(settings && state && templateFor(key, settings)) return { profile, programStates, created: false };
  const cur = profile.programs && profile.programs[profile.activeProgram];
  const t = TIERS.includes(tier) ? tier : (cur && TIERS.includes(cur.tier) ? cur.tier : "beginner");
  if(!settings || !templateFor(key, settings)){
    settings = { ...defaultProgramSettings(key, p.tiers[t] ? t : "beginner", { sex: profile.sex || null, templateSet }), ...(settings && settings.hyrox ? { hyrox: settings.hyrox } : {}) };
    if(cur && profile.activeProgram !== key) settings = carryDays(key, settings, cur);
  }
  if(!state){
    state = newProgramState(key, { now, weekdays: settings.preferredWeekdays });
    state.events.push(...tmSeeds(programStates).map(e => ({ ...e })));
  }
  const nextProfile = { ...profile, programs: { ...(profile.programs || {}), [key]: settings } };
  const at = new Date(now).toISOString();
  const course = profile.activeProgram !== key && programDef(profile.activeProgram)?.course;
  if(course && !(programStates && programStates[key])) state = courseSwaps(state, nextProfile, course.handover || {}, at);
  state = syncGymSwaps(state, nextProfile, { at }).state;
  return { profile: nextProfile, programStates: { ...(programStates || {}), [key]: state }, created: !(programStates && programStates[key]) };
}
