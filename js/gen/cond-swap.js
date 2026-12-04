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
  "sandbag-lunge": ["Sandbag Lunges", "Lunges"], "sled-pull": ["Sled Pull"], "sled-push": ["Sled Push"], "wall-ball": ["Wall Balls", "Wall Ball"], "kettlebell-swing": ["Kettlebell Swings"],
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
// fair match (the text then says "same time").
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
  // Rep for rep between rep movements; reps on an erg have no fair match.
  if ((unit === "reps" || unit == null) && !RUN_M[toId] && !PER_CAL[toId] && toId !== "spin-bike") return { n, unit: "reps" };
  return null;
}

const amountText = (q) => (!q ? "" : q.unit === "m" ? mText(q.n) : q.unit === "cal" ? `${q.n} cal` : q.unit === "min" ? `${q.n} min` : `${q.n}`);

// A movement's name as plan text uses it: no bracketed detail ("Air Bike
// (Assault / Echo)" -> "Air Bike"), plural after a rep count ("25 Thrusters").
const shortName = (id, library) => (library.byId[id]?.name || id).replace(/\s*\([^)]*\)\s*$/, "");
const plural = (name) => (/s$/.test(name) ? name : /(sh|ch|x)$/.test(name) ? `${name}es` : `${name}s`);

// --------------------------------------------------------------- finding movements
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const QTY_BEFORE = /(\d+(?:\.\d+)?)\s*(km|m|cal)?\s*$/;
const LOAD_AFTER = /^\s*(?:@|with)\s*(?:2 x )?\d+(?:\.\d+)?\s*(?:kg|lb)\b(?:\s*to\s*[\d.]+\s*m)?/;
const QTY_AFTER = /^\s(\d+(?:\.\d+)?)\s?(km|m|cal)\b/;
// A station's load, lane split and coaching cue: they belong to the station.
const STATION_LOAD = /\s*(?:@|with)\s*(?:2 x )?\d+(?:\.\d+)?\s*(?:kg|lb)\b(?:\s*to\s*[\d.]+\s*m)?/g;
const LANE_SPLIT = /\s*\(\d+ x [\d.]+ m\)/g;
const CUE = /\s+-\s+[a-z][^()]*?(?=\s*\(|$)/;
const TARGET = /\s*to\s*[\d.]+\s*m\b/g;
// Swaps onto the same implement keep its load (dumbbell or kettlebell
// farmers; the wall ball itself for a thruster).
const SAME_LOAD = [["farmers-carry", "kb-farmers-carry"], ["wall-ball", "medicine-ball-thruster"]];
const sameLoad = (a, b) => SAME_LOAD.some(([x, y]) => (a === x && b === y) || (a === y && b === x));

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
    // "1 km @ 4:20/km", "400 m run @ ...", "1 km 5 s/km faster than ...", "400 m Run".
    const re = /(\d+(?:\.\d+)?)\s?(km|m)(?:\s[Rr]un\b)?(?=\s@|\s\d+ s\/km)|(\d+(?:\.\d+)?)\s?(km|m)\s[Rr]un\b/g;
    let m;
    while ((m = re.exec(s))) {
      const start = m.index, end = start + m[0].length;
      if (!free(start, end)) continue;
      taken.push([start, end]);
      const n = Number(m[1] ?? m[3]), u = m[2] ?? m[4];
      out.push({ id: "run", name: "Run", start, end, qty: { n: u === "km" ? n * 1000 : n, unit: "m", start }, runSegment: true });
    }
  }
  for (const o of out) {
    if (!o.qty) {
      const q = QTY_BEFORE.exec(s.slice(0, o.start));
      if (q) { const n = Number(q[1]); o.qty = { n: q[2] === "km" ? n * 1000 : n, unit: q[2] === "km" || q[2] === "m" ? "m" : q[2] === "cal" ? "cal" : "reps", start: q.index }; }
      else {
        // "Row 1000 m": the amount after the name.
        const a = QTY_AFTER.exec(s.slice(o.end));
        if (a) { const n = Number(a[1]); o.qty = { n: a[2] === "km" ? n * 1000 : n, unit: a[2] === "cal" ? "cal" : "m", start: o.start, after: true }; o.end += a[0].length; }
      }
    }
    const l = LOAD_AFTER.exec(s.slice(o.end));
    if (l) o.load = { start: o.end, end: o.end + l[0].length };
  }
  return out.sort((a, b) => a.start - b.start);
}

// Every movement found in a planned part, each place it appears. A run part
// (or a Hyrox run template) is one movement: the run itself. A one-station
// template (sled push, wall balls, farmers) is that station, even where the
// text doesn't name it ("4 x 50 m, 60 s rest").
function movementsIn(part, rx, { program, library }) {
  if (!rx || rx.isTest || part.isTest) return [];
  if (part.kind === "run" || rx.type === "run" || rx.kind === "run") return [{ id: "run", name: "Run", whole: true }];
  if (part.kind !== "conditioning") return [];
  const ids = program.conditioning?.[part.template]?.exercises || [];
  if (ids.length === 1 && ids[0] !== "run") return [{ id: ids[0], name: shortName(ids[0], library), whole: true, station: true }];
  return findMovements(rx.text, ids, library);
}

// The movements a planned part offers to swap, once each.
export function partMovements(part, rx, ctx) {
  const seen = new Set();
  return movementsIn(part, rx, ctx).filter((m) => !seen.has(m.id) && seen.add(m.id));
}

// --------------------------------------------------------------- rewriting
const EFFORT = { E: "easy", T: "threshold", I: "hard", HR: "race", H: "steady", M: "steady", S: "steady", R: "hard", G: "race" };
const runOnly = (s) => s.replace(/\bjog\b/g, "recovery").replace(/\bstrides\b/g, "short pick-ups");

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

// A one-station part done another way: the station's load, lane split and cue
// go; its amount converts; the rest of the text stays.
function rewriteStation(text, mv, toId, library) {
  const keep = sameLoad(mv.id, toId);
  const s = String(text || "").replace(LANE_SPLIT, "").replace(keep ? TARGET : STATION_LOAD, "").replace(CUE, "");
  const found = findMovements(s, [mv.id], library);
  if (found.length) {
    let out = s;
    for (const f of found.sort((a, b) => b.start - a.start)) out = rewriteMovement(out, f, toId, library);
    return out;
  }
  // Not named ("4 x 50 m, 60 s rest"): the first distance is the station's.
  const m = /(\d+(?:\.\d+)?)\s?(km|m)\b/.exec(s);
  if (!m) return `${shortName(toId, library)}: ${s}`;
  const end = m.index + m[0].length;
  return rewriteMovement(s, { id: mv.id, start: end, end, qty: { n: m[2] === "km" ? Number(m[1]) * 1000 : Number(m[1]), unit: "m", start: m.index } }, toId, library);
}

// Replace one found movement with another, converting its amount.
export function rewriteMovement(text, mv, toId, library) {
  const s = String(text || "");
  const toName = shortName(toId, library);
  if (mv.whole) return mv.station ? rewriteStation(s, mv, toId, library) : rewriteRun(s, toId, library);
  const q = mv.qty ? convertAmount(mv.id, toId, mv.qty) : null;
  const qStart = mv.qty ? mv.qty.start : mv.start;
  const end = mv.load && !sameLoad(mv.id, toId) ? mv.load.end : mv.end;
  let middle;
  if (mv.id === "burpee-broad-jump" && toId === "burpee" && q) middle = `${q.n} Burpees + ${q.n} Broad Jumps`;
  else if (q) middle = q.unit === "reps" ? `${q.n} ${q.n === 1 ? toName : plural(toName)}` : `${amountText(q)} ${toName}`;
  // No amount to convert ("alternating SkiErg / Row"): just the name.
  else if (!mv.qty) middle = toName;
  // An amount with no fair match: the same time on the new movement.
  else middle = `${toName} (same time)`;
  if (mv.runSegment && mv.qty) {
    // "1 km @ 4:20/km" -> "1.25 km Row at the same effort".
    const after = s.slice(end).replace(/^\s*(?:@\s*(?:\d+:\d{2}(?:-\d+:\d{2})?\/km|[a-z-]+ pace)|\d+ s\/km faster than \d+:\d{2}(?:-\d+:\d{2})?\/km)/, " at the same effort");
    return s.slice(0, qStart) + middle + after;
  }
  return s.slice(0, qStart) + middle + s.slice(end);
}

// Apply the swaps in force to a prescribed conditioning or run part.
//   find(exerciseId) -> the swap record in force for that movement, or null
// Returns { rx, exercise, swapped } (swapped: the first swap, with `all`).
// rx.movements lists what the part offers to swap, as planned:
//   [{ id, name, qty, whole, to, swapId, scope }] (to: the swap in force, or null)
export function swapMovements(part, rx, { program, library, find }) {
  const mvs = movementsIn(part, rx, { program, library });
  if (!mvs.length) return { rx, exercise: rx?.exercise ?? null, swapped: null };
  let text = rx.text, exercise = rx.exercise ?? null, name = null;
  const done = [];
  // Right to left, so earlier positions stay valid.
  for (const mv of [...mvs].sort((a, b) => (b.start ?? 0) - (a.start ?? 0))) {
    const sw = find(mv.id);
    if (!sw || !sw.exercise || sw.exercise === mv.id) continue;
    text = rewriteMovement(text, mv, sw.exercise, library);
    if (mv.whole || exercise === mv.id) { exercise = sw.exercise; name = library.byId[sw.exercise]?.name || null; }
    if (!done.some((d) => d.from === mv.id)) done.unshift({ from: mv.id, to: sw.exercise, swapId: sw.id, scope: sw.scope });
  }
  const seen = new Set();
  const movements = mvs.filter((m) => !seen.has(m.id) && seen.add(m.id)).sort((a, b) => (a.start ?? 0) - (b.start ?? 0)).map((m) => {
    const d = done.find((x) => x.from === m.id);
    return { id: m.id, name: shortName(m.id, library), qty: m.qty ? { n: m.qty.n, unit: m.qty.unit } : null, whole: !!m.whole,
      to: d?.to ?? null, swapId: d?.swapId ?? null, scope: d?.scope ?? null };
  });
  if (!done.length) return { rx: { ...rx, movements }, exercise, swapped: null };
  const out = { ...rx, text, exercise, movements };
  if (name && (mvs.length === 1 || mvs[0].whole)) out.name = name;
  return { rx: out, exercise, swapped: { from: done[0].from, swapId: done[0].swapId, scope: done[0].scope, all: done } };
}

// The race standard of a Hyrox station (ux §4.3 title), at a division's
// loads: "50 m at 152 kg", "1000 m", "8 x 1 km". Null for other movements.
const LOAD_KEY = { "sled-push": "sledPush", "sled-pull": "sledPull", "kb-farmers-carry": "farmersEach", "farmers-carry": "farmersEach",
  "sandbag-lunge": "sandbag", "wall-ball": "wallBall" };
export function raceStandard(exId, division = null, { data } = {}) {
  const st = stationOf(exId, { data });
  if (!st) return null;
  const std = String(st.standard || "").replace(/\s*\(.*$/, "").replace(/,.*$/, "").trim();
  const L = dataOf(data).loads?.hyrox;
  const set = L?.divisions?.[division]?.loadSet ?? "men";
  const kg = LOAD_KEY[exId] ? L?.loadSets?.[set]?.[LOAD_KEY[exId]] : null;
  if (kg == null) return std;
  return `${std} at ${LOAD_KEY[exId] === "farmersEach" ? `2 x ${kg}` : kg} kg`;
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
  // The plan's farmers carry is the dumbbell one; the race's kettlebell one comes first.
  if (st && st.exercise && st.exercise !== exId && LIB.byId[st.exercise]) list.unshift({ id: st.exercise, needsIds: null, note: null });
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
