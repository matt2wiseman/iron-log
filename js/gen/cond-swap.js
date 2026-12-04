// Swapping a movement inside a conditioning or run part (ux §4.3; the owner:
// "substitute exercises for similar ones ... for ALL exercises"). A part's
// plan text names its movements ("1 km @ 4:20/km + 500 m SkiErg + 25 Wall
// Balls @ 6 kg"). A swap replaces one movement and converts its amount so the
// work stays about the same; the rest of the text, the part's slot and its
// logs stay as they are.
//
// Swap keys (engine.md §h.1 style):
//   program ("Everywhere")  cond:${exercise}
//   session / today         ${sessionKey}:${partId}:${exercise}
import { dataOf } from "./context.js";
import { expandEquipment, missingEquipment } from "./equipment.js";

export const condSwapKey = (exercise, scope = "program", sessionKey = null, partId = null) =>
  scope === "program" ? `cond:${exercise}` : `${sessionKey}:${partId}:${exercise}`;

// Short names a movement goes by in plan text, besides its library name.
const ALIASES = {
  "ski-erg": ["SkiErg", "Ski"], "row-erg": ["Rowing", "Row"], "bike-erg": ["BikeErg", "Bike"], "air-bike": ["Air Bike"],
  "burpee-broad-jump": ["Burpee Broad Jumps"], "farmers-carry": ["Farmers Carry", "Farmers"], "kb-farmers-carry": ["Farmers Carry", "Farmers"],
  "sandbag-lunge": ["Sandbag Lunges"], "wall-ball": ["Wall Balls", "Wall Ball"], "kettlebell-swing": ["Kettlebell Swings"],
  "burpee": ["Burpees"], "box-jump-over": ["Box Jump-overs"], "bar-facing-burpee": ["Bar-facing Burpees"],
};

// --------------------------------------------------------------- amounts
// How much of one movement equals an amount of another. Endurance work is
// matched by time, through running metres: 400 m run = 500 m row = 500 m ski
// = 1000 m BikeErg = 25 cal row/ski/BikeErg = 20 cal air bike (the usual
// CrossFit scaling). Ergs are also matched to each other by calories, with
// the air bike at 0.8 x (15 cal row = 12 cal air bike).
const RUN_M = { run: 1, "treadmill-run": 1, "hill-sprint": 1, "row-erg": 1.25, "ski-erg": 1.25, "bike-erg": 2.5, "band-ski-pull": null, elliptical: 1 };
const PER_CAL = { "row-erg": 16, "ski-erg": 16, "bike-erg": 16, "air-bike": 20 };   // running metres per calorie
// Distance stations and their alternatives keep the distance.
const SAME_DISTANCE = new Set(["sled-push", "treadmill-sled-push", "plate-push", "hill-sprint", "walking-lunge", "bodyweight-lunge", "sandbag-lunge",
  "front-rack-lunge", "sled-pull", "rope-bag-pull", "band-resisted-backpedal", "backward-sled-drag", "kb-farmers-carry", "farmers-carry",
  "trap-bar-carry", "odd-object-carry", "suitcase-carry", "sandbag-carry"]);
// A distance station done as reps: about 2 m per burpee broad jump; about
// 15 hand-over-hand pulls per 50 m of sled pull.
const REPS_PER_M = { "burpee-broad-jump": 0.5, "sled-pull": 0.3 };

const roundTo = (x, step) => Math.max(step, Math.round(x / step) * step);
const mText = (m) => (m >= 1000 && m % 1000 === 0 ? `${m / 1000} km` : m >= 1000 && m % 100 === 0 ? `${m / 1000} km` : `${m} m`);
const roundM = (m) => (m >= 1000 ? roundTo(m, 50) : m >= 200 ? roundTo(m, 25) : roundTo(m, 5));

// { n, unit } of `toId` for { n, unit } of `fromId`, or null when there is no
// fair match (the amount is then left for the user to judge: "same effort").
// unit: "m" | "cal" | "reps" | "min".
export function convertAmount(fromId, toId, qty) {
  if (!qty || !(qty.n > 0)) return null;
  const { n, unit } = qty;
  if (unit === "min") return { n, unit: "min" };
  if (fromId === toId) return { n, unit };
  if (unit === "m" && SAME_DISTANCE.has(fromId) && SAME_DISTANCE.has(toId)) return { n, unit: "m" };
  // Endurance: through running metres.
  const runM = unit === "m" && RUN_M[fromId] ? n / RUN_M[fromId] : unit === "cal" && PER_CAL[fromId] ? n * PER_CAL[fromId] : null;
  if (runM != null) {
    if (unit === "cal" && PER_CAL[toId]) return { n: Math.max(1, Math.round((n * PER_CAL[fromId]) / PER_CAL[toId])), unit: "cal" };
    if (RUN_M[toId]) return { n: roundM(runM * RUN_M[toId]), unit: "m" };
    if (PER_CAL[toId]) return { n: Math.max(1, Math.round(runM / PER_CAL[toId])), unit: "cal" };
    return null;
  }
  // Distance station -> reps (burpee broad jumps -> burpees, sled pull -> rows).
  if (unit === "m" && REPS_PER_M[fromId]) return { n: Math.max(1, Math.round(n * REPS_PER_M[fromId])), unit: "reps" };
  if (unit === "reps" || unit == null) return { n, unit: "reps" };   // rep for rep
  return null;
}

const amountText = (q) => (!q ? "" : q.unit === "m" ? mText(q.n) : q.unit === "cal" ? `${q.n} cal` : q.unit === "min" ? `${q.n} min` : `${q.n}`);

// --------------------------------------------------------------- finding movements
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const QTY_BEFORE = /(\d+(?:\.\d+)?)\s*(km|m|cal)?\s*$/;
const LOAD_AFTER = /^\s*(?:@|with)\s*(?:2 x )?\d+(?:\.\d+)?\s*kg\b(?:\s*to\s*[\d.]+\s*m)?/;

// The movements named in a part's plan text: [{ id, name, start, end, qty, load }].
// `ids` limits the search (a template's declared exercises). A run segment
// ("1 km @ 4:20/km", "400 m Run") is found as "run".
export function findMovements(text, ids, library) {
  const s = String(text || "");
  const names = [];
  for (const id of ids || []) {
    if (id === "run") continue;
    for (const nm of [library.byId[id]?.name, ...(ALIASES[id] || [])]) if (nm) names.push({ id, nm });
  }
  names.sort((a, b) => b.nm.length - a.nm.length);
  const taken = [];
  const free = (a, b) => !taken.some(([x, y]) => a < y && b > x);
  const out = [];
  for (const { id, nm } of names) {
    const re = new RegExp(`(?<![A-Za-z-])${escRe(nm)}(?![A-Za-z-])`, "g");
    let m;
    while ((m = re.exec(s))) {
      const start = m.index, end = start + nm.length;
      if (!free(start, end)) continue;
      taken.push([start, end]);
      out.push({ id, name: nm, start, end });
    }
  }
  if ((ids || []).includes("run")) {
    const re = /(\d+(?:\.\d+)?)\s?(km|m)(?:\s(Run))?(?=\s@|\s(?:Run))|(\d+(?:\.\d+)?)\s?(km|m)\sRun\b/g;
    let m;
    while ((m = re.exec(s))) {
      const start = m.index, end = start + m[0].length;
      if (!free(start, end)) continue;
      taken.push([start, end]);
      const n = Number(m[1] ?? m[4]), u = m[2] ?? m[5];
      out.push({ id: "run", name: "Run", start, end, qty: { n: u === "km" ? n * 1000 : n, unit: "m", start }, runSegment: true });
    }
  }
  for (const o of out) {
    if (!o.qty) {
      const q = QTY_BEFORE.exec(s.slice(0, o.start));
      if (q) { const n = Number(q[1]); o.qty = { n: q[2] === "km" ? n * 1000 : n, unit: q[2] === "km" || q[2] === "m" ? "m" : q[2] === "cal" ? "cal" : "reps", start: q.index }; }
    }
    const l = LOAD_AFTER.exec(s.slice(o.end));
    if (l) o.load = { start: o.end, end: o.end + l[0].length };
  }
  return out.sort((a, b) => a.start - b.start);
}

// The movements a planned part offers to swap. A run part (or a Hyrox run
// template) is one movement: the run itself.
export function partMovements(part, rx, { program, library }) {
  if (!rx || rx.isTest) return [];
  if (part.kind === "run" || rx.type === "run" || rx.kind === "run") return [{ id: "run", name: "Run", whole: true }];
  if (part.kind !== "conditioning") return [];
  const c = program.conditioning?.[part.template] || {};
  const seen = new Set();
  return findMovements(rx.text, c.exercises || [], library).filter((m) => !seen.has(m.id) && seen.add(m.id));
}

// --------------------------------------------------------------- rewriting
const EFFORT = { E: "easy", T: "threshold", I: "hard", HR: "race", H: "steady", M: "steady", S: "steady", R: "hard", G: "race" };
const runOnly = (s) => s.replace(/\bjog\b/g, "easy").replace(/\bstrides\b/g, "short pick-ups");

// A whole run (hybrid run part, Hyrox run session) done on another machine:
// times stay, paces become efforts, distances convert.
function rewriteRun(text, toId, library) {
  const name = library.byId[toId]?.name || toId;
  let s = String(text || "");
  s = s.replace(/@\s*\d+:\d{2}(?:-\d+:\d{2})?\/km(?:\s*\(([A-Za-z ]+)\))?/g, "at the same effort");
  s = s.replace(/@\s*(easy|threshold|interval|half-marathon|marathon|sub-threshold|rep|goal|race) pace/g, (m, w) => `at ${w === "interval" ? "hard" : w} effort`);
  s = s.replace(/@\s*\{?(HR|E|T|I|H|M|S|R|G)\}?(?![A-Za-z])/g, (m, k) => `at ${EFFORT[k]} effort`);
  s = s.replace(/(\d+(?:\.\d+)?)\s?(km|m)\b/g, (m, n, u) => {
    const q = convertAmount("run", toId, { n: u === "km" ? Number(n) * 1000 : Number(n), unit: "m" });
    return q ? amountText(q) : m;
  });
  return `${name}: ${runOnly(s)}`;
}

// Replace one found movement with another, converting its amount.
export function rewriteMovement(text, mv, toId, library) {
  const s = String(text || "");
  const to = library.byId[toId];
  const toName = to?.name || toId;
  if (mv.whole) return rewriteRun(s, toId, library);
  const q = mv.qty ? convertAmount(mv.id, toId, mv.qty) : null;
  const qStart = mv.qty ? mv.qty.start : mv.start;
  const end = mv.load ? mv.load.end : mv.end;
  let middle;
  if (toId === "run" || (mv.id === "run" && !RUN_M[toId] && !PER_CAL[toId])) middle = q ? `${amountText(q)} ${toName}` : toName;
  else if (mv.id === "burpee-broad-jump" && toId === "burpee" && q) middle = `${q.n} Burpees + ${q.n} Broad Jumps`;
  else if (q) middle = q.unit === "reps" ? `${q.n} ${toName}` : `${amountText(q)} ${toName}`;
  else middle = `${toName} (same effort)`;
  if (mv.runSegment && mv.qty) {
    // "1 km @ 4:20/km" -> "1.25 km Row at the same effort".
    const after = s.slice(end).replace(/^\s*@\s*(?:\d+:\d{2}(?:-\d+:\d{2})?\/km|[a-z-]+ pace)/, " at the same effort");
    return s.slice(0, qStart) + middle + after;
  }
  return s.slice(0, qStart) + middle + s.slice(end);
}

// Apply the swaps in force to a prescribed conditioning or run part.
//   find(exerciseId) -> the swap record in force for that movement, or null
// Returns { rx, exercise, swapped } (swapped: the first swap, with `all`).
export function swapMovements(part, rx, { program, library, find }) {
  const mvs = partMovements(part, rx, { program, library });
  if (!mvs.length) return { rx, exercise: rx?.exercise ?? null, swapped: null };
  let text = rx.text, exercise = rx.exercise ?? null, name = null;
  const done = [];
  // Right to left, so earlier positions stay valid.
  for (const mv of [...mvs].sort((a, b) => (b.start ?? 0) - (a.start ?? 0))) {
    const sw = find(mv.id);
    if (!sw || !sw.exercise || sw.exercise === mv.id) continue;
    text = rewriteMovement(text, mv, sw.exercise, library);
    if (mv.whole || exercise === mv.id) { exercise = sw.exercise; name = library.byId[sw.exercise]?.name || null; }
    done.unshift({ from: mv.id, to: sw.exercise, swapId: sw.id, scope: sw.scope });
  }
  if (!done.length) return { rx, exercise, swapped: null };
  const out = { ...rx, text, exercise };
  if (name && (mvs.length === 1 || mvs[0].whole)) out.name = name;
  return { rx: out, exercise, swapped: { from: done[0].from, swapId: done[0].swapId, scope: done[0].scope, all: done } };
}

// --------------------------------------------------------------- candidates
// The Hyrox station (or the run) an exercise stands for, from the library's
// hyroxStations: { station, standard, exercise, loads, alternatives }.
export function stationOf(exId, { data } = {}) {
  const hs = dataOf(data).library.hyroxStations;
  if (!hs) return null;
  if (exId === "run") return { station: "Run", ...hs.run, alternatives: hs.run.alternatives.map((id) => ({ id, needs: null })) };
  const ex = exId === "farmers-carry" ? "kb-farmers-carry" : exId;
  return hs.stations.find((s) => s.exercise === ex) || null;
}

// Rows for a movement's swap sheet. In Hyrox a station lists only its
// alternatives, in order (ux §4.3); elsewhere the library's substitutions.
//   gym: profile.equipment (checklist ids; null = full gym)
// Row: { id, name, needs: [library ids missing], noEquipment, note, amount }.
export function movementCandidates(exId, { program = null, gym = null, qty = null, data } = {}) {
  const D = dataOf(data), LIB = D.library;
  const eq = expandEquipment(gym);
  const st = program === "hyrox" ? stationOf(exId, { data }) : null;
  const list = st ? st.alternatives.map((a) => ({ id: a.id, needsIds: a.needs, note: a.note || null }))
    : (LIB.substitutions?.[exId] || []).map((s) => ({ id: s.id, needsIds: null, note: null }));
  const rows = [];
  for (const a of list) {
    const ex = LIB.byId[a.id];
    if (!ex || a.id === exId) continue;
    // Station rows say what they need in checklist words; others from the library.
    const missing = a.needsIds ? (eq == null ? [] : a.needsIds.filter((n) => !eq.includes(n))) : missingEquipment(ex, eq);
    const noEquipment = a.needsIds ? !a.needsIds.length : (ex.equipment || []).every((x) => x === "bodyweight") && !(ex.gear || []).length;
    const amount = qty ? convertAmount(exId, a.id, qty) : null;
    rows.push({ id: a.id, name: ex.name, needs: a.needsIds || [], missing, noEquipment, note: a.note, amount, amountText: amount ? amountText(amount) : null });
  }
  return { station: st, rows };
}

export { amountText };
