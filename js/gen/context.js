// The program data every engine function reads: programs, rules, loads and
// the expanded exercise library. Functions take an optional `data` argument
// (tests pass the JSON under docs/spec); the default is the runtime modules.
import { programs, rules, loads, libraryRaw } from "./data/index.js";
import { expandLibrary } from "./library.js";

let cached = null;
export function defaultData() {
  if (!cached) cached = { programs, rules, loads, library: expandLibrary(libraryRaw) };
  return cached;
}
export const dataOf = (data) => (data ? { ...data, library: expandLibrary(data.library) } : defaultData());
export function programOf(key, data) {
  const p = dataOf(data).programs[key];
  if (!p) throw new Error(`unknown program ${key}`);
  return p;
}
