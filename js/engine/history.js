// An exercise's history for the Lifts tab: its logs newest first, the last
// one and the best set. Pure: takes the logs and returns plain data.

import { logLine } from "./copytext.js";

const SET_TYPES = new Set(["strength", "accessory"]);
const byDateDesc = (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0);

// Logs of one exercise, newest first. `exercise` matches set-based logs by
// library id; `name` matches run, conditioning and skill logs by the card's
// name (those have no library id). `types` limits the log types.
export function logsFor(logs, { exercise = null, name = null, types = null } = {}){
  return (logs || []).filter(l => {
    if(!l || l.type === "customWod") return false;
    if(types && !types.includes(l.type)) return false;
    if(exercise) return SET_TYPES.has(l.type) && l.exercise === exercise;
    return name != null && l.exerciseName === name;
  }).sort(byDateDesc);
}

// The best set across set-based logs: the heaviest, then the most reps at
// that weight. Sets with no weight (bodyweight) compare by reps. Returns
// { weight, reps, repUnit, date } or null.
export function bestSet(logs){
  let best = null;
  for(const l of logs || []){
    for(const s of Array.isArray(l.setDetails) ? l.setDetails : []){
      const w = Number(s.weight) || 0, r = Number(s.reps) || 0;
      if(!(r > 0)) continue;
      if(!best || w > best.weight || (w === best.weight && r > best.reps)) best = { weight: w, reps: r, repUnit: l.repUnit || null, date: l.date };
    }
  }
  return best;
}

// "25 kg x 8", "15 reps", "40 m", "45 s" (with "+" for added load).
export function setText(s, { added = false } = {}){
  if(!s) return "";
  const unit = s.repUnit === "m" ? " m" : s.repUnit === "s" ? " s" : "";
  if(!(s.weight > 0)) return unit ? `${s.reps}${unit}` : `${s.reps} rep${s.reps === 1 ? "" : "s"}`;
  return `${added ? "+" : ""}${s.weight} kg x ${s.reps}${unit}`;
}

// { count, last, lastText, best } for an exercise, or null when never logged.
export function exerciseSummary(logs, match){
  const list = logsFor(logs, match);
  if(!list.length) return null;
  const last = list[0];
  return { count: list.length, last, lastText: logLine(last), best: match.exercise ? bestSet(list) : null };
}

// Named (run, conditioning, skill) logs whose names aren't in `known`,
// newest first: one entry per name, its latest log.
export function otherNamed(logs, types, known){
  const seen = new Set(known);
  const out = [];
  for(const l of (logs || []).filter(l => l && types.includes(l.type)).sort(byDateDesc)){
    const n = l.exerciseName;
    if(typeof n !== "string" || !n.trim() || seen.has(n)) continue;
    seen.add(n);
    out.push(n);
  }
  return out;
}
