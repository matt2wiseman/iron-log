// Running: time parsing and formatting, and the run-log result line.
// Training paces come from the program engine (js/gen paces, VDOT).

export function fmtTime(sec){
  sec = Math.round(sec);
  const h = Math.floor(sec/3600), m = Math.floor((sec%3600)/60), x = sec%60;
  return h ? `${h}:${String(m).padStart(2,"0")}:${String(x).padStart(2,"0")}` : `${m}:${String(x).padStart(2,"0")}`;
}
export function fmtPace(secPerKm){ return fmtTime(secPerKm) + "/km"; }
// "42:30" -> 2550, "1:05:20" -> 3920, "42" -> 2520 (minutes). null if invalid.
export function parseTime(str){
  const t = String(str||"").trim();
  if(!t || !/^\d+(:\d{1,2}){0,2}$/.test(t)) return null;
  const parts = t.split(":").map(Number);
  if(parts.slice(1).some(p => p > 59)) return null;
  if(parts.length === 1) return parts[0] * 60;
  if(parts.length === 2) return parts[0]*60 + parts[1];
  return parts[0]*3600 + parts[1]*60 + parts[2];
}
// Typing a time on a number pad (it has no ":"): digits only, with ":" placed
// from the right as they're typed: "4230" -> "42:30", "14500" -> "1:45:00".
// One or two digits stay as typed (parseTime reads "42" as 42 minutes).
export function formatTimeDigits(raw){
  const d = String(raw ?? "").replace(/\D/g, "").replace(/^0+(?=\d{3})/, "").slice(0, 6);
  if(d.length <= 2) return d;
  if(d.length <= 4) return `${d.slice(0, -2)}:${d.slice(-2)}`;
  return `${d.slice(0, -4)}:${d.slice(-4, -2)}:${d.slice(-2)}`;
}
// A time trial over a distance other than 10km converts with Riegel's formula.
export function tenKEquivalent(km, sec){ return km === 10 ? sec : sec * Math.pow(10/km, 1.06); }

export function runResult(km, sec, notes){
  const pace = km > 0 ? sec / km : null;
  return `${km} km in ${fmtTime(sec)}${pace ? ` (${fmtPace(pace)})` : ""}${notes ? ` - ${notes}` : ""}`;
}

// The goal paces are worked out from until the person sets one or logs a time
// trial: an assumption, always shown as one. [Guessing] A beginner's is a slow
// one on purpose (easy runs around 8:00/km): paces that are too fast are how
// new runners get hurt.
const ASSUMED_GOAL_SEC = { 5000: 22 * 60, 10000: 45 * 60, 21097.5: 100 * 60 };
const ASSUMED_BEGINNER_GOAL_SEC = { 5000: 31 * 60, 10000: 65 * 60, 21097.5: 144 * 60 };
export function assumedRunGoal(distanceM = 10000, tier = "intermediate"){
  const table = tier === "beginner" ? ASSUMED_BEGINNER_GOAL_SEC : ASSUMED_GOAL_SEC;
  const d = table[distanceM] ? distanceM : 10000;
  return { distanceM: d, timeSec: table[d], assumed: true };
}
// Slowest pace a logged run can have, per km: a slow walk. Anything slower (or
// faster than 2:30) is almost certainly a mistyped time.
export const RUN_PACE_LIMITS = { min: 150, max: 1200 };
