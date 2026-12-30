// The gym checklist as the engine sees it (ux §2 step 7, §7.4). The mapping
// from checklist ids to the exercise library's ids lives in the engine
// (js/gen/equipment.js) and the gym-change swaps in js/gym.js; this module
// adds the words.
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
