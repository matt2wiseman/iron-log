// The gym checklist and its four presets (docs/spec/ux.md §2 step 7, §7.4).
// Item ids are the engine's checklist ids (js/gen/equipment.js
// GEAR_CHECKLIST), which map each item to the exercise library ids it stands
// for ("Med ball and wall target" -> medicine-ball, wall-target).

import { GEAR_CHECKLIST } from "../gen/equipment.js";

export const GEAR_GROUPS = [
  { title: "Free weights", items: [
    { id: "barbell", label: "Barbell and plates" }, { id: "rack", label: "Squat rack" }, { id: "bench", label: "Bench" },
    { id: "dumbbell", label: "Dumbbells" }, { id: "kettlebell", label: "Kettlebells" }, { id: "trap-bar", label: "Trap bar" },
    { id: "safety-squat-bar", label: "Safety squat bar" }, { id: "landmine", label: "Landmine" } ] },
  { title: "Machines and cables", items: [
    { id: "cable", label: "Cable station" }, { id: "leg-press", label: "Leg press" }, { id: "hack-squat", label: "Hack squat" },
    { id: "belt-squat", label: "Belt squat" }, { id: "leg-curl", label: "Leg curl" }, { id: "leg-extension", label: "Leg extension" },
    { id: "calf-raise-machine", label: "Calf raise machine" }, { id: "hip-thrust-machine", label: "Hip thrust machine" },
    { id: "smith-machine", label: "Smith machine" } ] },
  { title: "Bodyweight", items: [
    { id: "pull-up-bar", label: "Pull-up bar" }, { id: "rings", label: "Rings" }, { id: "dip-bars", label: "Dip bars" },
    { id: "box", label: "Box" }, { id: "ghd", label: "GHD" } ] },
  { title: "Cardio and sleds", items: [
    { id: "rower", label: "Rower" }, { id: "ski-erg", label: "SkiErg" }, { id: "bike-erg", label: "Bike erg" },
    { id: "air-bike", label: "Air bike" }, { id: "treadmill", label: "Treadmill" }, { id: "sled", label: "Sled" } ] },
  { title: "Other", items: [
    { id: "medicine-ball", label: "Med ball and wall target" }, { id: "sandbag", label: "Sandbag" },
    { id: "band", label: "Bands" }, { id: "jump-rope", label: "Jump rope" } ] },
];

export const GEAR_ITEMS = GEAR_GROUPS.flatMap(g => g.items);
const ids = list => GEAR_ITEMS.filter(i => list.includes(i.id)).map(i => i.id);

// Preset contents are a starting point; the user adjusts the list after.
export const GYM_PRESET_ITEMS = {
  full: GEAR_ITEMS.map(i => i.id),
  box: ids(["barbell", "rack", "bench", "dumbbell", "kettlebell", "pull-up-bar", "rings", "box", "ghd",
            "rower", "ski-erg", "bike-erg", "air-bike", "sled", "medicine-ball", "sandbag", "band", "jump-rope"]),
  home: ids(["barbell", "rack", "bench", "dumbbell", "pull-up-bar", "band"]),
  minimal: ids(["band"]),
};
export const GYM_PRESET_ORDER = ["full", "box", "home", "minimal"];

// The equipment a profile stands for: null (never chosen) means a full gym.
export function profileEquipment(profile){
  return Array.isArray(profile && profile.equipment) ? profile.equipment : GYM_PRESET_ITEMS.full;
}
export function itemChecked(item, equipment){ return equipment.includes(item.id); }
export function checkedCount(equipment){ return GEAR_ITEMS.filter(i => itemChecked(i, equipment)).length; }
export function toggleItem(equipment, itemId, on){
  const item = GEAR_ITEMS.find(i => i.id === itemId);
  if(!item) return equipment;
  const set = new Set(equipment);
  if(on) set.add(item.id);
  else{
    set.delete(item.id);
    // Lists saved before the engine mapping also hold library ids ("wall-target").
    for(const id of GEAR_CHECKLIST[item.id] || []) if(!(id in GEAR_CHECKLIST)) set.delete(id);
  }
  return [...set];
}
