// The gym checklist -> exercise library mapping (js/gen/equipment.js) used by
// onboarding, Settings and the swap sheet.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const G = await import("../../js/gen/index.js");
const { GEAR_ITEMS, GYM_PRESET_ITEMS, toggleItem } = await import("../../js/ui/gear.js");
const LIB = G.defaultData().library;
const RESEARCH = JSON.parse(fs.readFileSync(new URL("../../docs/research/exercise-library.json", import.meta.url), "utf8"));
const VOCAB = new Set([...LIB.vocabulary.equipment, ...LIB.vocabulary.gear]);

test("every checklist item maps to library equipment or gear ids", () => {
  assert.deepEqual(GEAR_ITEMS.map((i) => i.id).sort(), [...G.GEAR_IDS].sort(), "the UI checklist is the engine's");
  for (const [id, libIds] of Object.entries(G.GEAR_CHECKLIST)) {
    assert.ok(libIds.length, id);
    assert.ok(libIds.includes(id) || !VOCAB.has(id), `${id} stands for itself when it is a library id`);
    for (const x of libIds) assert.ok(VOCAB.has(x), `${id} -> ${x} is a library id`);
  }
  for (const x of [...G.ALWAYS_AVAILABLE, ...G.NOT_ON_CHECKLIST]) assert.ok(VOCAB.has(x), x);
});

test("every library equipment and gear id is reachable, always there, or listed as off the checklist", () => {
  const reach = new Set([...G.ALWAYS_AVAILABLE, ...Object.values(G.GEAR_CHECKLIST).flat()]);
  const off = new Set(G.NOT_ON_CHECKLIST);
  const used = new Set(LIB.exercises.flatMap((e) => [...(e.equipment || []), ...(e.gear || [])]));
  for (const st of RESEARCH.hyroxStations.stations) for (const a of st.alternatives) for (const n of a.needs) used.add(n);
  for (const x of used) assert.ok(reach.has(x) !== off.has(x), `${x}: ${reach.has(x) ? "reachable" : "unreachable"}${off.has(x) ? " and listed off the checklist" : ""}`);
  for (const x of VOCAB) assert.ok(reach.has(x) || off.has(x), `${x} unaccounted for`);
});

test("expandEquipment: a full gym is null; other lists get the ids their items stand for", () => {
  assert.equal(G.expandEquipment(null), null);
  assert.equal(G.expandEquipment(GYM_PRESET_ITEMS.full), null);
  const box = G.expandEquipment(GYM_PRESET_ITEMS.box);
  for (const id of ["erg", "rower", "sled", "turf", "rope", "wall-target", "plate", "bodyweight"]) assert.ok(box.includes(id), id);
  const minimal = G.expandEquipment(GYM_PRESET_ITEMS.minimal);
  assert.ok(minimal.includes("anchor"));
  assert.ok(!minimal.includes("jump-rope"), "a jump rope is ticked, not assumed");
  // An old list with a library id in it still works.
  assert.ok(G.expandEquipment(["medicine-ball", "wall-target"]).includes("wall-target"));
});

test("the swap filter agrees with the mapping", () => {
  const box = G.expandEquipment(GYM_PRESET_ITEMS.box);
  const has = (id, eq) => G.hasEquipment(LIB.byId[id], eq);
  assert.ok(has("row-erg", box) && has("ski-erg", box) && has("sled-push", box) && has("wall-ball", box) && has("double-under", box));
  assert.ok(!has("leg-press", box));
  assert.deepEqual(G.missingEquipment(LIB.byId["leg-press"], box), ["machine", "leg-press"]);
  const treadmillOnly = G.expandEquipment(["treadmill"]);
  assert.ok(has("treadmill-run", treadmillOnly), "a treadmill is a machine");
  assert.ok(has("treadmill-sled-push", treadmillOnly));
  const minimal = G.expandEquipment(GYM_PRESET_ITEMS.minimal);
  assert.deepEqual(G.missingEquipment(LIB.byId["row-erg"], minimal), ["erg", "rower"]);
  assert.deepEqual(G.checklistFor("erg").sort(), ["air-bike", "bike-erg", "rower", "ski-erg"]);
});

test("toggleItem stores checklist ids and clears old library ids on untick", () => {
  assert.deepEqual(toggleItem(["band"], "medicine-ball", true).sort(), ["band", "medicine-ball"]);
  assert.deepEqual(toggleItem(["band", "medicine-ball", "wall-target"], "medicine-ball", false), ["band"]);
});
