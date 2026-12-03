// The gym checklist as the engine sees it (ux §2 step 7, §7.4).
//
// The checklist (gear.js) names what people recognise ("Barbell and plates",
// "Leg press"); the exercise library also uses ids nobody ticks: a wall, a
// step, plates, a farmers handle. engineEquipment() fills those in so the
// engine's hasEquipment() check matches what the person actually has.
// A full gym is null: every exercise passes.

import * as G from "../gen/index.js";
import { GYM_PRESET_ITEMS } from "./gear.js";

// Always available: the room itself and things in any home.
const ALWAYS = ["bodyweight", "wall", "step", "household-load", "hill", "sliders", "jump-rope"];
// Ticking one item implies these library ids.
const IMPLIES = {
  barbell: ["plate", "bumper-plates", "ez-bar"],
  dumbbell: ["farmers-handles"], kettlebell: ["farmers-handles"],
  band: ["anchor"], sled: ["turf", "harness", "rope"],
  ghd: ["back-extension-bench"], bench: ["preacher-bench"],
  rower: ["erg"], "ski-erg": ["erg"], "bike-erg": ["erg"], "air-bike": ["erg"],
  "leg-press": ["machine"], "hack-squat": ["machine"], "belt-squat": ["machine"], "leg-curl": ["machine"],
  "leg-extension": ["machine"], "calf-raise-machine": ["machine"], "hip-thrust-machine": ["machine"], "smith-machine": ["machine"],
  "medicine-ball": ["wall-target"],
};

// Is this list the whole checklist (a full gym)?
export function isFullGym(list){
  if(!Array.isArray(list)) return true;
  const have = new Set(list);
  return GYM_PRESET_ITEMS.full.every(id => have.has(id));
}

// Checklist ids -> the ids the engine filters on (null = full gym).
export function expandEquipment(list){
  if(!Array.isArray(list) || isFullGym(list)) return null;
  const out = new Set([...ALWAYS, ...list]);
  for(const id of list) for(const x of IMPLIES[id] || []) out.add(x);
  return [...out];
}

// The engine equipment for a profile.
export const engineEquipment = profile => expandEquipment(profile && profile.equipment);

// Gear an exercise needs that the list lacks, as words: "Needs: leg press".
const GEAR_WORDS = { "leg-press": "leg press machine", "hack-squat": "hack squat machine", "belt-squat": "belt squat machine",
  "leg-curl": "leg curl machine", "leg-extension": "leg extension machine", "smith-machine": "Smith machine", "ghd": "GHD",
  "pull-up-bar": "pull-up bar", "ski-erg": "SkiErg", "bike-erg": "bike erg", "trap-bar": "trap bar", "dumbbell": "dumbbells",
  "kettlebell": "kettlebells", "erg": "an erg", "machine": "a machine", "cable": "a cable station" };
export const gearWord = id => GEAR_WORDS[id] || String(id).replace(/-/g, " ");

export function missingGear(ex, equipment){
  if(!ex || equipment == null) return [];
  const have = new Set(equipment);
  const out = [];
  const eq = (ex.equipment || []).filter(x => x !== "bodyweight");
  if(eq.length && !(ex.equipment || []).includes("bodyweight") && !eq.some(x => have.has(x))) out.push(eq[0]);
  for(const g of ex.gear || []) if(!have.has(g)) out.push(g);
  return out.map(gearWord);
}

// Planned lifts and accessories the equipment rules out, each with the first
// candidate that fits: [{ part, session, date, from, to }]. Used to offer
// "Save and swap" when the gym changes, and by onboarding.
export function equipmentSwaps(state, profile, logs, equipment, { from, days = 7, level } = {}){
  if(equipment == null) return [];
  const LIB = G.defaultData().library;
  const out = [], seen = new Set();
  for(let i = 0; i < days; i++){
    const date = G.addDays(from, i);
    let day;
    try{ day = G.sessionsForDate(state, profile, null, logs, date); }catch{ continue; }
    for(const x of day.sessions) for(const p of x.parts){
      if(!(p.kind === "lift" || p.kind === "accessory") || !p.exercise) continue;
      const ex = LIB.byId[p.exercise];
      if(!ex || G.hasEquipment(ex, equipment)) continue;
      const program = G.defaultData().programs[state.program];
      const raw = program && program.sessions[x.sessionKey] && program.sessions[x.sessionKey].parts.find(q => q.id === p.partId);
      if(!raw) continue;
      const key = G.swapKey(raw, "program");
      if(seen.has(key)) continue;
      seen.add(key);
      const res = G.swapCandidates({ program: state.program, lift: p.lift, kind: p.kind, defaultExercise: p.swapped ? p.swapped.from : p.exercise },
        { level: level || "intermediate", gym: equipment });
      const pick = res.rows.find(r => !r.hidden);
      out.push({ key, kind: p.kind, lift: p.lift, from: p.exercise, to: pick ? pick.id : null });
    }
  }
  return out;
}

// Program-scope swaps for equipmentSwaps() results (origin "gym": made for
// the person's equipment, so no competition-lift warning).
export function gymSwapRecords(list, at){
  return list.filter(s => s.to).map((s, i) => ({ id: `gym-${Date.parse(at).toString(36)}-${i}`, scope: "program", key: s.key,
    exercise: s.to, from: s.from, origin: "gym", at }));
}
