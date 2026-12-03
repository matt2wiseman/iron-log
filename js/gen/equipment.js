// The gym checklist (ux §2 step 7, §7.4) in exercise-library ids: the one
// mapping between what people tick ("Rower", "Sled") and the library's
// `equipment` and `gear` ids that hasEquipment() filters on. Onboarding,
// Settings and the swap sheet all go through it.
//
// profile.equipment holds checklist ids (null = never chosen = full gym).
// Lists saved before this mapping may also hold library ids (e.g.
// "wall-target"); those pass through as themselves.

// Checklist id -> the library ids it stands for.
export const GEAR_CHECKLIST = {
  // Free weights
  barbell: ["barbell", "plate", "bumper-plates", "ez-bar"],
  rack: ["rack"],
  bench: ["bench", "preacher-bench"],
  dumbbell: ["dumbbell", "farmers-handles"],
  kettlebell: ["kettlebell", "farmers-handles"],
  "trap-bar": ["trap-bar"],
  "safety-squat-bar": ["safety-squat-bar"],
  landmine: ["landmine"],
  // Machines and cables
  cable: ["cable"],
  "leg-press": ["leg-press", "machine"],
  "hack-squat": ["hack-squat", "machine"],
  "belt-squat": ["belt-squat", "machine"],
  "leg-curl": ["leg-curl", "machine"],
  "leg-extension": ["leg-extension", "machine"],
  "calf-raise-machine": ["calf-raise-machine", "machine"],
  "hip-thrust-machine": ["hip-thrust-machine", "machine"],
  "smith-machine": ["smith-machine", "machine"],
  // Bodyweight
  "pull-up-bar": ["pull-up-bar"],
  rings: ["rings"],
  "dip-bars": ["dip-bars"],
  box: ["box"],
  ghd: ["ghd", "back-extension-bench"],
  // Cardio and sleds
  rower: ["rower", "erg"],
  "ski-erg": ["ski-erg", "erg"],
  "bike-erg": ["bike-erg", "erg"],
  "air-bike": ["air-bike", "erg"],
  treadmill: ["treadmill", "machine"],
  sled: ["sled", "turf", "harness", "rope"],
  // Other
  "medicine-ball": ["medicine-ball", "wall-target"],
  sandbag: ["sandbag"],
  band: ["band", "anchor"],
  "jump-rope": ["jump-rope"],
};
export const GEAR_IDS = Object.keys(GEAR_CHECKLIST);

// Library ids every place has: the room, a wall, a step, a hill outside,
// household loads, a towel to slide on.
export const ALWAYS_AVAILABLE = ["bodyweight", "wall", "step", "household-load", "hill", "sliders"];

// Library ids no checklist item covers. A full gym (null) has them; any
// other list doesn't, so those exercises show as hidden ("Needs: ...").
export const NOT_ON_CHECKLIST = ["pendulum-squat", "reverse-hyper", "vest", "ab-wheel", "pool", "elliptical", "spin-bike"];

// Is this list the whole checklist (a full gym)?
export function isFullGym(list) {
  if (!Array.isArray(list)) return true;
  const have = new Set(list);
  return GEAR_IDS.every((id) => have.has(id));
}

// Checklist ids -> the library ids hasEquipment() filters on (null = full gym).
export function expandEquipment(list) {
  if (!Array.isArray(list) || isFullGym(list)) return null;
  const out = new Set(ALWAYS_AVAILABLE);
  for (const id of list) for (const x of GEAR_CHECKLIST[id] || [id]) out.add(x);
  return [...out];
}

// Library ids an exercise needs that an expanded list lacks: the first of
// its `equipment` alternatives when none is there, then each missing `gear`.
export function missingEquipment(ex, expanded) {
  if (!ex || expanded == null) return [];
  const have = new Set(expanded);
  const out = [];
  const eq = (ex.equipment || []).filter((x) => x !== "bodyweight");
  if (eq.length && !(ex.equipment || []).includes("bodyweight") && !eq.some((x) => have.has(x))) out.push(eq[0]);
  for (const g of ex.gear || []) if (!have.has(g)) out.push(g);
  return out;
}

// The checklist items that would provide a library id ("erg" -> rower, ski-erg, ...).
export const checklistFor = (libraryId) => GEAR_IDS.filter((id) => GEAR_CHECKLIST[id].includes(libraryId));
