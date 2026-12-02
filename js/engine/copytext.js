// Log formatting and the plain-text "copy workout" builder.

import { isThisTrainingWeek } from "./dates.js";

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

export function wodBlock(w){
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
  lines.push(`  Result: ${w.result || "completed"}`);
  return lines.join("\n");
}

// Replace typographic punctuation and drop anything outside ASCII.
export function asciiSafe(text){
  return text.replace(/[‘’]/g,"'").replace(/[“”]/g,'"')
             .replace(/[–—]/g,"-").replace(/·/g,"-").replace(/[^\x00-\x7F\n]/g,"");
}

// Plain-text summary of one day's training this week: logged work, the day's
// WOD and any journal notes, for pasting into any notes or tracking app.
// Returns null when there's nothing to copy. Plain Unicode by default;
// opts.ascii strips it to ASCII (what the old "Copy for WHOOP" button did).
export function buildDayCopyText(day, logs, journal, dayWod, opts = {}){
  const now = opts.now || new Date();
  const ascii = !!opts.ascii;
  const dayLogs = logs.filter(l => l.day===day && isThisTrainingWeek(l.date, now));
  const wod = dayWod && dayWod.result !== undefined ? dayWod : null;
  if(dayLogs.length===0 && !wod) return null;

  const lines = dayLogs.slice().reverse()
    .filter(l => l.type !== "customWod")
    .map(l => `${logName(l)} - ${logLine(l)}`);

  if(wod) lines.push(wodBlock(wod));

  const jToday = journal.filter(j => j.day===day && isThisTrainingWeek(j.date, now));
  let text = `${day} Workout\n\n${lines.join("\n")}`;
  if(jToday.length) text += `\n\nNotes:\n${jToday.map(j=>j.text).join("\n")}`;
  return ascii ? asciiSafe(text) : text;
}
