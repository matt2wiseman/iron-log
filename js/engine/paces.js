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
// A time trial over a distance other than 10km converts with Riegel's formula.
export function tenKEquivalent(km, sec){ return km === 10 ? sec : sec * Math.pow(10/km, 1.06); }

export function runResult(km, sec, notes){
  const pace = km > 0 ? sec / km : null;
  return `${km} km in ${fmtTime(sec)}${pace ? ` (${fmtPace(pace)})` : ""}${notes ? ` - ${notes}` : ""}`;
}
