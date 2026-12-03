// App-level helpers over the program engine (js/gen): creating a program's
// settings and state, and keeping maxes shared between programs. Pure: every
// function takes `now` and returns new objects. Used by the upgrade, the
// store's repair and the screens.

import { defaultData, defaultProgramSettings, newProgramState, templateForProgram } from "./gen/index.js";

export const PROGRAM_KEYS = ["crossfit", "crossfitClass", "hyrox", "powerlifting", "strength", "hybrid"];
export const TIERS = ["beginner", "intermediate", "advanced", "elite"];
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

// Make sure `key` has settings and a state. A new program starts its first
// block in the training week of `now`, at `tier` (default: the active
// program's tier, else beginner), with every max already known.
export function ensureProgram({ profile, programStates }, key, { now, tier } = {}){
  const p = programDef(key);
  if(!p) throw new Error(`unknown program ${key}`);
  let settings = profile.programs && profile.programs[key];
  let state = programStates && programStates[key];
  if(settings && state && templateFor(key, settings)) return { profile, programStates, created: false };
  const cur = profile.programs && profile.programs[profile.activeProgram];
  const t = TIERS.includes(tier) ? tier : (cur && TIERS.includes(cur.tier) ? cur.tier : "beginner");
  if(!settings || !templateFor(key, settings)){
    settings = { ...defaultProgramSettings(key, p.tiers[t] ? t : "beginner", { sex: profile.sex || null }), ...(settings && settings.hyrox ? { hyrox: settings.hyrox } : {}) };
  }
  if(!state){
    state = newProgramState(key, { now });
    state.events.push(...tmSeeds(programStates).map(e => ({ ...e })));
  }
  return {
    profile: { ...profile, programs: { ...(profile.programs || {}), [key]: settings } },
    programStates: { ...(programStates || {}), [key]: state },
    created: true,
  };
}
