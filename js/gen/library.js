// Exercise library at runtime: expands the compact generated module
// (js/gen/data/library.js) back into full objects, once, and indexes it.
import { TIERS } from "./util.js";

const cache = new WeakMap();

// raw = the default export of js/gen/data/library.js. Returns
// { exercises, byId, substitutions: {from: [{id, reason, estimate, tierFit, focus}]}, ratios, noRatio,
//   patterns, patternById, programRules, legacyNames, progressions, vocabulary }.
export function expandLibrary(raw) {
  if (!raw || raw.byId) return raw;               // already expanded (or a full research library with byId)
  if (cache.has(raw)) return cache.get(raw);
  let lib;
  if (raw.schema === "ironlog.library-runtime/1") {
    const exercises = raw.exercises.map((e) => {
      const o = {};
      for (const [k, v] of Object.entries(raw.defaults)) o[k] = Array.isArray(v) ? v.slice() : v;
      return Object.assign(o, e);
    });
    const byId = Object.fromEntries(exercises.map((e) => [e.id, e]));
    const tierFit = (e) => TIERS.slice(TIERS.indexOf(e.tierMin), TIERS.indexOf(e.tierMax) + 1);
    const substitutions = {};
    for (const [from, list] of Object.entries(raw.substitutions)) {
      substitutions[from] = list.map(([id, est, ri]) => ({ id, reason: raw.reasons[ri], focus: byId[id]?.focus ?? [],
        tierFit: byId[id] ? tierFit(byId[id]) : [], estimate: est === "r" ? "ratio" : "rir-discovery" }));
    }
    lib = { ...raw, exercises, byId, substitutions };
  } else {
    // The full research library (docs/research/exercise-library.json), e.g. in tests.
    lib = { ...raw, byId: Object.fromEntries(raw.exercises.map((e) => [e.id, e])) };
  }
  lib.patternById = Object.fromEntries((lib.patterns || []).map((p) => [p.id, p]));
  cache.set(raw, lib);
  return lib;
}

export const exerciseOf = (library, id) => library?.byId?.[id] ?? null;
export const exerciseName = (library, id) => library?.byId?.[id]?.name ?? id ?? "";
