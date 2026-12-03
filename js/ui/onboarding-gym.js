// The gym checklist as the engine sees it (ux §2 step 7, §7.4). The mapping
// from checklist ids to the exercise library's ids lives in the engine
// (js/gen/equipment.js); this module adds the words and the gym-change swaps.
// A full gym is null: every exercise passes.

import * as G from "../gen/index.js";

export const isFullGym = G.isFullGym;
export const expandEquipment = G.expandEquipment;

// The engine equipment for a profile.
export const engineEquipment = profile => G.expandEquipment(profile && profile.equipment);

// Gear an exercise needs that the list lacks, as words: "Needs: leg press".
const GEAR_WORDS = { "leg-press": "leg press machine", "hack-squat": "hack squat machine", "belt-squat": "belt squat machine",
  "leg-curl": "leg curl machine", "leg-extension": "leg extension machine", "smith-machine": "Smith machine", "ghd": "GHD",
  "pull-up-bar": "pull-up bar", "ski-erg": "SkiErg", "bike-erg": "bike erg", "trap-bar": "trap bar", "dumbbell": "dumbbells",
  "kettlebell": "kettlebells", "erg": "an erg", "machine": "a machine", "cable": "a cable station",
  "rower": "rower", "air-bike": "air bike", "treadmill": "treadmill", "sled": "sled", "turf": "space to push a sled",
  "rope": "a rope", "harness": "a sled harness", "medicine-ball": "med ball", "wall-target": "a wall-ball target",
  "farmers-handles": "farmers handles", "spin-bike": "spin bike", "pool": "a pool", "anchor": "a band anchor",
  "jump-rope": "jump rope", "band": "bands", "sandbag": "sandbag", "barbell": "barbell", "plate": "a plate" };
export const gearWord = id => GEAR_WORDS[id] || String(id).replace(/-/g, " ");

export const missingGear = (ex, equipment) => G.missingEquipment(ex, equipment).map(gearWord);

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
