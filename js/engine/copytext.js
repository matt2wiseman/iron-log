// Log formatting and the plain-text "Copy workout" / "Copy plan" builder.

import { isThisTrainingWeek } from "./dates.js";
import { defaultData, exerciseName } from "../gen/index.js";

// `unit` ("m" or "s") follows each count for carries, lunges and holds.
export function setsSummary(sd, unit = ""){
  if(!sd || !sd.length) return "";
  const allSame = sd.every(s => s.reps===sd[0].reps && s.weight===sd[0].weight);
  if(allSame){
    return sd[0].weight ? `${sd.length} x ${sd[0].reps}${unit} @ ${sd[0].weight}kg` : `${sd.length} x ${sd[0].reps}${unit}`;
  }
  return sd.map(s => s.weight ? `${s.reps}${unit}@${s.weight}kg` : `${s.reps}${unit}`).join(", ");
}

export function logLine(l){
  if(l.type==="strength" || l.type==="accessory"){
    // Pull-up loads are added weight, so show them as +kg.
    if(l.setDetails && l.setDetails.length){
      const t = setsSummary(l.setDetails, l.repUnit === "m" || l.repUnit === "s" ? l.repUnit : "");
      return l.lift === "weightedPullup" || l.exercise === "weighted-pull-up" ? t.replace(/@ ?(?=\d)/g, m => m + "+") : t;
    }
    if(l.reps == null) return "No sets recorded";
    return `${l.sets ?? 1} x ${l.reps}${l.weight?` @ ${l.weight}kg`:""}`;
  }
  if(l.type==="conditioning"||l.type==="skill") return l.result || "No result logged";
  if(l.type==="customWod"){
    const moves = (Array.isArray(l.movements) ? l.movements : []).filter(Boolean).map(m=>{
      const load = m.load ? ` @ ${m.load}kg` : "";
      return `${[m.scheme, m.name].filter(Boolean).join(" ")}${load}`;
    }).join(", ");
    const body = moves || (typeof l.rawText === "string" ? l.rawText.trim().split("\n").join(", ") : "");
    return `${l.format?l.format+" - ":""}${body}${body?" - ":""}${l.result||"No result logged"}`;
  }
  return l.result || "";
}

// Display name for a log. Never empty: older or damaged entries may be
// missing their title or exercise name.
export function logName(l){
  if(!l) return "Untitled";
  const name = l.type==="customWod" ? l.title : l.exerciseName;
  if(typeof name === "string" && name.trim()) return name;
  const other = l.type==="customWod" ? l.exerciseName : l.title;
  return typeof other === "string" && other.trim() ? other : "Untitled";
}

// opts.planned leaves out the result line (a WOD pasted but not done yet).
export function wodBlock(w, opts = {}){
  const lines = [];
  const title = w.title || "Untitled";
  const head = w.format ? `${title} (${w.format}${w.timeCap?`, cap ${w.timeCap}`:""})` : title;
  lines.push(head);
  const moves = (Array.isArray(w.movements) ? w.movements : []).filter(Boolean);
  if(moves.length){
    moves.forEach(m=>{
      const load = m.load ? ` @ ${m.load}kg` : "";
      lines.push(`  ${[m.scheme, m.name].filter(Boolean).join(" ")}${load}`);
    });
  } else if(typeof w.rawText === "string" && w.rawText.trim()){
    w.rawText.trim().split("\n").forEach(t=>{ if(t.trim()) lines.push(`  ${t.trim()}`); });
  }
  if(!opts.planned) lines.push(`  Result: ${w.result || "completed"}`);
  return lines.join("\n");
}

// Replace typographic punctuation and drop anything outside ASCII.
export function asciiSafe(text){
  return text.replace(/[‘’]/g,"'").replace(/[“”]/g,'"')
             .replace(/[–—]/g,"-").replace(/·/g,"-").replace(/[^\x00-\x7F\n]/g,"");
}

// The logs for one day of this training week. New logs carry the date they
// were planned for (planDate); older ones match on the weekday they were
// logged under, within the week.
export function dayLogsThisWeek(day, logs, now = new Date(), date = null){
  return (logs || []).filter(l => date && l.planDate ? l.planDate === date : (l.day===day && isThisTrainingWeek(l.date, now)));
}

// Whether anything is logged for the day this week (a set, a run, a result,
// or a WOD with a result). Decides "Copy workout" over "Copy plan".
export function dayHasLogged(day, logs, dayWod, now = new Date(), date = null){
  if(dayLogsThisWeek(day, logs, now, date).length) return true;
  return !!(dayWod && typeof dayWod.result === "string" && dayWod.result.trim());
}

// Plain-text summary of one day, for pasting into any notes or tracking app.
//
//   Monday Workout - Lower A              <- opts.title
//   Hybrid - Week 4 of 6                  <- opts.context
//
//   Warm-up & rehab:                      <- opts.notes, the day's notes, always first
//   5 min easy bike
//
//   Clean - 3 x 2 @ 60kg                  <- what's logged this week
//   ...
//
//   Notes:                                <- journal notes for the day this week
//   Knee fine on squats.
//
// opts.plan is the engine's plan text for the day (js/gen planText: header,
// notes and "(planned)" lines). With nothing logged, "Copy plan" is that
// text plus the day's pasted WOD and journal notes. Without opts.plan it
// returns null when nothing is logged. opts.date (YYYY-MM-DD) matches new
// logs by the date they were planned for. Plain Unicode by default;
// opts.ascii strips it to ASCII.
export function buildDayCopyText(day, logs, journal, dayWod, opts = {}){
  const now = opts.now || new Date();
  const ascii = !!opts.ascii;
  const dayLogs = dayLogsThisWeek(day, logs, now, opts.date);
  const wod = dayWod && dayWod.result !== undefined ? dayWod : null;
  const hasPlan = typeof opts.plan === "string";
  const planMode = hasPlan && !dayHasLogged(day, logs, dayWod, now, opts.date);
  if(!hasPlan && dayLogs.length===0 && !wod) return null;

  const jToday = (journal || []).filter(j => j.day===day && isThisTrainingWeek(j.date, now));
  const journalPart = jToday.length ? `Notes:\n${jToday.map(j=>j.text).join("\n")}` : null;
  let parts;
  if(planMode){
    parts = [opts.plan.trim()];
    if(dayWod) parts.push(wodBlock(dayWod, { planned: true }));
  } else {
    const lines = dayLogs.slice().reverse()
      .filter(l => l.type !== "customWod")
      .map(l => `${logName(l)}${l.swappedFrom ? ` (for ${exerciseName(defaultData().library, l.swappedFrom)})` : ""} - ${logLine(l)}`);
    if(wod) lines.push(wodBlock(wod));
    const head = `${day} Workout${opts.title ? ` - ${opts.title}` : ""}${opts.context ? `\n${opts.context}` : ""}`;
    parts = [head];
    const notes = typeof opts.notes === "string" ? opts.notes.trim() : "";
    if(notes) parts.push(`${opts.notesHeader || "Warm-up & rehab:"}\n${notes}`);
    if(lines.length) parts.push(lines.join("\n"));
  }
  if(journalPart) parts.push(journalPart);
  const text = parts.join("\n\n");
  return ascii ? asciiSafe(text) : text;
}
