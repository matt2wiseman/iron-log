// Running: time parsing/formatting and training paces from a 10k time.

// ---------- Running ----------
// Paces are offsets from your current 10k pace, set so a 45:00 10k gives
// intervals ~4:20/km, threshold ~4:42/km and easy ~5:30-5:55/km - the most
// consistent published VDOT figures for that time.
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
// Paces from the current 10k time (seconds). `goal10k` is the program's goal.
export function runPaces(run10k, goal10k){
  if(!run10k) return null;
  const P = run10k / 10;
  return { I: P - 10, T: P + 12, E: [P + 60, P + 85], G: (goal10k || 2700) / 10 };
}
export const PACE_NAMES = { I:"Interval", T:"Tempo", E:"Easy", G:"Goal" };
export function paceText(key, p){
  if(!p) return { I:"hard (3-5k race effort)", T:"comfortably hard (1-hour race effort)", E:"easy, conversational effort", G:"goal pace" }[key];
  if(key === "E") return `${fmtTime(p.E[0])}-${fmtPace(p.E[1])}`;
  return fmtPace(p[key]);
}
// Fill {I} {T} {E} {G} placeholders in a run prescription.
export function fillPaces(text, paces){
  return String(text||"").replace(/\{([ITEG])\}/g, (_, k) => paceText(k, paces));
}
// A time trial over a distance other than 10km converts with Riegel's formula.
export function tenKEquivalent(km, sec){ return km === 10 ? sec : sec * Math.pow(10/km, 1.06); }

export function runResult(km, sec, notes){
  const pace = km > 0 ? sec / km : null;
  return `${km} km in ${fmtTime(sec)}${pace ? ` (${fmtPace(pace)})` : ""}${notes ? ` - ${notes}` : ""}`;
}
