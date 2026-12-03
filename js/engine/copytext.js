// Log formatting and the plain-text "Copy workout" / "Copy plan" builder.

import { isThisTrainingWeek } from "./dates.js";
import { fillPaces } from "./paces.js";

export function setsSummary(sd){
  if(!sd || !sd.length) return "";
  const allSame = sd.every(s => s.reps===sd[0].reps && s.weight===sd[0].weight);
  if(allSame){
    return sd[0].weight ? `${sd.length} x ${sd[0].reps} @ ${sd[0].weight}kg` : `${sd.length} x ${sd[0].reps}`;
  }
  return sd.map(s => s.weight ? `${s.reps}@${s.weight}kg` : `${s.reps}`).join(", ");
}

export function logLine(l){
  if(l.type==="strength" || l.type==="accessory"){
    // Pull-up loads are added weight, so show them as +kg.
    if(l.setDetails && l.setDetails.length){
      const t = setsSummary(l.setDetails);
      return l.lift === "weightedPullup" ? t.replace(/@ ?(?=\d)/g, m => m + "+") : t;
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

// ---------- Planned work ----------
const kgText = kg => `${Math.round(kg * 10) / 10}kg`;

// The prescription for one planned exercise, as plain text. `ex` has the
// shape js/engine/sessions.js returns; `ex.kg` is the weight the app suggests
// (worked out by the caller, may be missing) and `paces` fills run paces.
export function planPrescription(ex, paces){
  if(!ex) return "";
  const kg = ex.kg > 0 ? ex.kg : null;
  if(ex.type === "run") return fillPaces(ex.prescription, paces);
  if(ex.type === "skill") return String(ex.prescription || "");
  if(ex.type === "conditioning") return [ex.detail, ex.cap].filter(Boolean).join(". ");
  if(ex.type === "strength"){
    if(ex.isTest){
      if(ex.loadMode === "progression") return `Max added weight for 1 rep${kg ? ` - aim for +${kgText(kg)}` : ""}`;
      if(ex.testType === "repMax") return `${ex.testReps || 5}RM test${kg ? ` @ ${kgText(kg)}` : ""}`;
      return `1RM test${kg ? ` - aim for ${kgText(kg)}` : ""}`;
    }
    const base = `${ex.sets} x ${ex.reps}`;
    if(ex.loadMode === "progression") return kg ? `${base} @ +${kgText(kg)}` : base;
    if(kg) return `${base} @ ${kgText(kg)}`;
    return ex.pct ? `${base} @ ${Math.round(ex.pct * 100)}%` : base;
  }
  // Accessory
  const unit = ex.repUnit === "s" ? " sec" : ex.repUnit === "m" ? "m" : "";
  return `${ex.sets} x ${ex.reps}${unit}${ex.perSide ? " each side" : ""}${kg ? ` @ ${kgText(kg)}` : ""}`;
}

export function planName(ex){
  if(ex && ex.type === "run" && ex.isTest) return "10k Time Trial";
  return (ex && typeof ex.name === "string" && ex.name.trim()) ? ex.name : "Untitled";
}

// "Back Squat - 3 x 5 @ 70kg (planned)"
export function planLine(ex, paces){
  const rx = planPrescription(ex, paces);
  return `${planName(ex)}${rx ? ` - ${rx}` : ""} (planned)`;
}

// This week's logs for a weekday.
export function dayLogsThisWeek(day, logs, now = new Date()){
  return (logs || []).filter(l => l.day===day && isThisTrainingWeek(l.date, now));
}

// Whether anything is logged for the day this week (a set, a run, a result,
// or a WOD with a result). Decides "Copy workout" over "Copy plan".
export function dayHasLogged(day, logs, dayWod, now = new Date()){
  if(dayLogsThisWeek(day, logs, now).length) return true;
  return !!(dayWod && typeof dayWod.result === "string" && dayWod.result.trim());
}

// Plain-text summary of one day, for pasting into any notes or tracking app.
//
//   Monday Workout - Lower A              <- opts.title
//   Hybrid Athlete - Week 4 of 6          <- opts.context
//
//   Warm-up & rehab:                      <- opts.notes, the day's notes, always first
//   5 min easy bike
//
//   Clean - 3 x 2 @ 60kg                  <- what's logged this week, or with nothing
//   ...                                      logged, opts.plan as "(planned)" lines
//
//   Notes:                                <- journal notes for the day this week
//   Knee fine on squats.
//
// Without opts.plan it returns null when nothing is logged (the old
// behaviour). With opts.plan (even empty) it always returns text: a rest day
// gets opts.emptyText. Plain Unicode by default; opts.ascii strips it to ASCII.
export function buildDayCopyText(day, logs, journal, dayWod, opts = {}){
  const now = opts.now || new Date();
  const ascii = !!opts.ascii;
  const dayLogs = dayLogsThisWeek(day, logs, now);
  const wod = dayWod && dayWod.result !== undefined ? dayWod : null;
  const planMode = Array.isArray(opts.plan) && !dayHasLogged(day, logs, dayWod, now);
  if(!Array.isArray(opts.plan) && dayLogs.length===0 && !wod) return null;

  let lines;
  if(planMode){
    lines = opts.plan.filter(Boolean).map(ex => planLine(ex, opts.paces));
    if(dayWod) lines.push(wodBlock(dayWod, { planned: true }));
    if(!lines.length && opts.emptyText) lines.push(opts.emptyText);
  } else {
    lines = dayLogs.slice().reverse()
      .filter(l => l.type !== "customWod")
      .map(l => `${logName(l)} - ${logLine(l)}`);
    if(wod) lines.push(wodBlock(wod));
  }

  const head = `${day} Workout${opts.title ? ` - ${opts.title}` : ""}${opts.context ? `\n${opts.context}` : ""}`;
  const parts = [head];
  const notes = typeof opts.notes === "string" ? opts.notes.trim() : "";
  if(notes) parts.push(`${opts.notesHeader || "Warm-up & rehab:"}\n${notes}`);
  if(lines.length) parts.push(lines.join("\n"));
  const jToday = (journal || []).filter(j => j.day===day && isThisTrainingWeek(j.date, now));
  if(jToday.length) parts.push(`Notes:\n${jToday.map(j=>j.text).join("\n")}`);
  const text = parts.join("\n\n");
  return ascii ? asciiSafe(text) : text;
}
