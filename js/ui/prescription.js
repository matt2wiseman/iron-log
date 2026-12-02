// Prescription text shown on exercise cards. Pure string builders.

import { LIFT_INCREMENT, ROLE_LABEL } from "../engine/data.js";
import { ACCENT, GOOD, esc } from "./html.js";

export function roleChip(role){
  if(!role) return '';
  const bg = role === "heavy" ? ACCENT : role === "test" ? GOOD : role === "volume" ? "#3B5B7A" : "#26292E";
  const fg = role === "heavy" || role === "test" ? "#121316" : role === "volume" ? "#DCE8F4" : "#9CA0A7";
  return `<span class="chip" style="background:${bg};color:${fg};margin-left:6px;vertical-align:2px">${ROLE_LABEL[role]||role}</span>`;
}

// Prescription line. Percentages are always of the (estimated) 1RM - that
// includes hip thrust, whose test is a 5RM but whose loads are 1RM-based.
export function prescriptionLine(ex, rec){
  if(ex.isTest){
    const inc = LIFT_INCREMENT[ex.lift] || 2.5;
    if(ex.loadMode === "progression") return "Max added weight for 1 rep" + (rec ? ` - aim for +${rec}kg (current max +${inc})` : "");
    if(ex.testType === "repMax") return `${ex.testReps||5}RM test` + (rec ? ` - aim for ${rec}kg x ${ex.testReps||5}` : " - set your max in Lifts first");
    return "1RM test - warm up in singles" + (rec ? `, aim for ${rec}kg (current max +${inc})` : " - set your max in Lifts first");
  }
  if(ex.loadMode === "progression"){
    if(rec != null) return `${ex.sets} x ${ex.reps} - suggested +${rec}kg`;
    return `${ex.sets} x ${ex.reps}` + (ex.role === "volume" ? " - start at bodyweight" : ex.role === "light" ? " - light load, crisp reps" : " - pick an added load you can hit cleanly");
  }
  return `${ex.sets} x ${ex.reps} @ ${Math.round(ex.pct*100)}% of 1RM` + (rec ? ` - target ${rec}kg` : " - set your 1RM in Lifts");
}

// Reps-in-reserve target. Near the limit, the load assumes your max is
// accurate - so give a plain cue for backing off if the first set says it isn't.
export function rirLine(ex){
  if(ex.rir === null || ex.rir === undefined || ex.isTest) return '';
  const r = ex.rir;
  let words;
  if(r <= 0.5) words = "0-1 reps left in the tank";
  else if(r === 1) words = "about 1 rep left in the tank";
  else if(ex.role === "light" && r >= 5) words = "5+ reps left in the tank - should feel easy";
  else words = `about ${r} reps left in the tank`;
  if(ex.role === "heavy" && r >= 4) words += " - loads build toward the end of the block";
  const near = (ex.role === "heavy" || ex.role === "volume") && r <= 1.5;
  const color = near ? ACCENT : '#9CA0A7';
  return `<div class="xsmall" style="margin-top:4px;color:${color}">Target: ${words}${near ? `. If the first set moves slowly, drop 2.5-5kg for the rest.` : ''}</div>`;
}

export function blockBadge(ex){
  if(!ex.blockLabel) return '';
  const color = ex.isTest ? GOOD : '#8B8F96';
  return `<div class="xsmall" style="text-transform:uppercase;letter-spacing:0.03em;color:${color};margin-top:4px">
    Week ${ex.weekInBlock}/${ex.totalWeeks} - ${esc(ex.blockLabel)}${ex.isTest?' - Test Day':''}</div>`;
}
