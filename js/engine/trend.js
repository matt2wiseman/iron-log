// The numbers behind an exercise's chart. Pure: takes logs, returns points.
//
// A log holds weight and reps, not how hard the set felt. Read as all-out
// sets, normal training would put every estimated max well under the real one,
// so an estimate counts the reps the plan asked to leave in the tank (`asked`,
// worked out again from the plan for that day by the caller).

import { e1rm, dateKeyOf } from "../gen/index.js";
import { testRir } from "../gen/tm.js";
import { setRir } from "../gen/loadtable.js";

export const RECENT_DAYS = 28;
export const MAX_REPS = 12;      // a longer set says little about a max
export const UNKNOWN_RIR = 2;    // no plan to go by (logs from before the upgrade)

const num = v => Number(v) || 0;
const range = r => Array.isArray(r) ? [num(r[0]), num(r[r.length - 1])] : [num(r), num(r)];

// Estimated 1-rep max from one set, or null. asked: { reps, rir, kg, factor }
// from the plan: kg only where the plan set the weight itself, factor where it
// made the work lighter on purpose (0.95 for a paused phase).
export function estimateSet(set, { asked = null, test = null } = {}){
  const v = estimate(set, asked, test);
  return v != null && !test && asked && asked.factor > 0 ? v / asked.factor : v;
}
function estimate(set, asked, test){
  const w = num(set && set.weight), reps = num(set && set.reps);
  if(!(w > 0) || !(reps >= 1) || reps > MAX_REPS) return null;
  const atLeast = e1rm(w, reps, 0);
  const logged = setRir(set);
  if(logged != null) return e1rm(w, reps, logged);
  if(test) return e1rm(w, reps, testRir(set, test));
  if(!asked) return e1rm(w, reps, UNKNOWN_RIR);
  if(typeof asked.rir !== "number") return atLeast;
  const [lo, hi] = range(asked.reps);
  if(lo && reps < lo) return atLeast;       // fell short: nothing was left
  const most = hi || reps;
  const v = e1rm(w, Math.max(reps, Math.min(reps, most) + asked.rir), 0);
  // Heavier than the plan said: the reps in the tank were fewer, so this
  // proves what the plan assumed, or what the reps show by themselves.
  if(asked.kg > 0 && w > asked.kg && hi) return Math.max(atLeast, Math.min(v, e1rm(asked.kg, hi, asked.rir)));
  return v;
}

const half = n => Math.round(n * 2) / 2;
const weighted = l => Array.isArray(l.setDetails) && l.setDetails.some(s => num(s.weight) > 0);

// What can be charted for these logs, most useful first.
export function metricsFor(logs, { estimate = true } = {}){
  const list = logs || [];
  if(list.some(l => l.type === "run" && l.km > 0 && l.sec > 0)) return ["pace", "km"];
  const sets = list.filter(l => Array.isArray(l.setDetails) && l.setDetails.length);
  if(!sets.length) return [];
  const unit = sets[0].repUnit;
  const long = unit === "m" ? "metres" : unit === "s" ? "seconds" : null;
  if(!sets.some(weighted)) return [long || "reps"];
  if(long) return ["weight", long];
  const canEstimate = estimate && sets.some(l => l.setDetails.some(s => num(s.weight) > 0 && num(s.reps) >= 1 && num(s.reps) <= MAX_REPS));
  return [...(canEstimate ? ["max"] : []), "weight", "volume"];
}

// One point per session, oldest first: { id, date, value, set, test }. `set` is
// the set the value came from. opts: askedFor(log) -> asked; bodyweightKg for
// added-load lifts (weighted pull-up), whose estimate is of the added weight.
export function trendPoints(logs, metric, { askedFor = () => null, added = false, bodyweightKg = null } = {}){
  const out = [];
  for(const l of logs || []){
    let best = null;
    const take = (value, set = null) => { if(value != null && isFinite(value) && (!best || value > best.value)) best = { value, set }; };
    if(metric === "pace" || metric === "km"){
      if(l.km > 0 && l.sec > 0) take(metric === "pace" ? l.sec / l.km : l.km);
    } else {
      const sets = (Array.isArray(l.setDetails) ? l.setDetails : []).filter(s => num(s.reps) > 0);
      if(!sets.length) continue;
      const asked = metric === "max" ? askedFor(l) : null;
      if(metric === "volume") take(sets.reduce((a, s) => a + num(s.reps) * num(s.weight), 0) || null);
      else for(const s of sets){
        if(metric === "weight") take(num(s.weight) > 0 || added ? num(s.weight) : null, s);
        else if(metric === "max"){
          const body = added ? num(bodyweightKg) : 0;
          if(added && !body) continue;
          const v = estimateSet({ ...s, weight: num(s.weight) + body }, { asked: body && asked ? { ...asked, kg: null } : asked, test: l.isTest ? l : null });
          take(v == null ? null : half(Math.max(0, v - body)), s);
        } else take(num(s.reps), s);
      }
    }
    if(best) out.push({ id: l.id, date: l.date, test: !!l.isTest, ...best });
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

const dayNo = key => Date.parse(`${key}T12:00:00Z`) / 864e5;
export const daysAgo = (date, now) => Math.round(dayNo(dateKeyOf(now)) - dayNo(dateKeyOf(date)));
export const lowerIsBetter = metric => metric === "pace";

// The best point of the last four weeks, or null when nothing was logged in them.
export function recentBest(points, now, metric = "max"){
  const sign = lowerIsBetter(metric) ? -1 : 1;
  return (points || []).filter(p => daysAgo(p.date, now) >= 0 && daysAgo(p.date, now) < RECENT_DAYS)
    .reduce((a, p) => (!a || sign * p.value >= sign * a.value ? p : a), null);
}

// Clean axis ticks covering lo..hi: at most `count` + 1 of them.
const STEPS = [1, 2, 2.5, 5, 10], TIME_STEPS = [5, 10, 15, 30, 60, 120, 300, 600];
export function niceTicks(lo, hi, { count = 3, time = false, whole = false } = {}){
  const raw = Math.max((hi - lo) / count, 1e-6);
  let step;
  if(time) step = TIME_STEPS.find(s => s >= raw) || 900;
  else {
    const mag = 10 ** Math.floor(Math.log10(raw));
    step = mag * STEPS.find(s => s * mag >= raw - 1e-9);
    if(whole) step = Math.max(1, Math.ceil(step));
  }
  const out = [];
  for(let v = Math.floor(lo / step + 1e-9) * step; v < hi + step - 1e-9; v += step) out.push(Math.round(v * 1000) / 1000);
  if(out.length < 2) out.push(out[0] + step);
  return out;
}
