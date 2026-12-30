// Prescription text and chips shown on exercise cards, from the engine's
// prescriptions (js/gen sessionsForDate parts). Pure string builders.

import { ACCENT, GOOD, esc } from "./html.js";
import { t } from "./strings.js";

const ROLE_LABEL = { heavy: "Heavy", medium: "Medium", light: "Light", volume: "Volume", test: "Test", deload: "Deload",
  accessory: "", run: "Run" };

export function roleChip(role, { linear = false } = {}){
  const label = role === "test" && linear ? "Check-in" : ROLE_LABEL[role] ?? role;
  if(!role || !label) return '';
  const bg = role === "heavy" ? ACCENT : role === "test" ? GOOD : role === "volume" ? "#3B5B7A" : role === "deload" ? "#2D5D8A" : "#26292E";
  const fg = role === "heavy" || role === "test" ? "#121316" : role === "volume" || role === "deload" ? "#DCE8F4" : "#9CA0A7";
  return `<span class="chip" style="background:${bg};color:${fg};margin-left:6px;vertical-align:2px">${esc(label)}</span>`;
}

// The grey chip for loads that come from an estimate rather than a logged or
// tested max (or no max at all yet).
export function estimateChip(rx){
  if(rx.find) return `<span class="chip" style="margin-left:6px;vertical-align:2px">${esc(t("card.find"))}</span>`;
  if(rx.estimated) return `<span class="chip" style="margin-left:6px;vertical-align:2px">${esc(t("card.estimatedMax"))}</span>`;
  return '';
}

// The role chip a card shows: tests, deloads and the prescription's role.
export function cardRole(part){
  const rx = part.prescription || {};
  if(part.isTest) return "test";
  if(rx.deload) return "deload";
  if(rx.plain) return null;     // a course: "Heavy" would be wrong for a first bar
  return part.role === "accessory" ? null : part.role;
}

// Reps-in-reserve target. Near the limit, the load assumes your max is
// accurate - so give a plain cue for backing off if the first set says it isn't.
export function rirLine(rx){
  const r = rx.rir;
  if(r === null || r === undefined || rx.isTest || rx.find) return '';
  let words;
  if(r <= 0.5) words = "0-1 reps left in the tank";
  else if(r === 1) words = "about 1 rep left in the tank";
  else if(r >= 6) words = "easy, technique sets - stop well before it gets hard";   // audit C4
  else if(r >= 5) words = `${r}+ reps left in the tank - should feel easy`;
  else words = `about ${r} reps left in the tank`;
  const near = (rx.role === "heavy" || rx.role === "volume") && r <= 1.5 && rx.kg;
  const color = near ? ACCENT : '#9CA0A7';
  return `<div class="xsmall" style="margin-top:4px;color:${color}">Target: ${esc(words)}${near ? `. If the first set moves slowly, drop 2.5-5kg for the rest.` : ''}</div>`;
}

const kgText = kg => `${Math.round(kg * 10) / 10}`;
const repsText = r => Array.isArray(r) ? `${Math.min(...r)}-${Math.max(...r)}` : r;   // low-high (audit C2)

// Beginner linear progression (ux §6.4): the engine gives the numbers
// (rx.model "lp": kg, outcome, lpStage); the words are the UI's.
//   before logging: { text, tone }      after: pass `logged` (this card's log)
export function lpCue(rx, { lastKg = null, logged = null, next = null } = {}){
  if(!rx || rx.model !== "lp" || rx.isTest) return null;
  if(logged){
    if(!next || next.weight == null) return null;
    if(next.retest) return { text: t("beg.retestNext", { kg: kgText(next.weight) }), tone: "warn" };
    if(next.test) return { text: t("beg.nextTest", { kg: kgText(next.weight) }), tone: "good" };
    if(next.outcome === "up" && next.reps && next.reps !== rx.reps) return { text: t("beg.allDone.reps", { sets: next.sets, reps: next.reps, kg: kgText(next.weight) }), tone: "good" };
    if(next.outcome === "up") return { text: t("beg.allDone", { kg: kgText(next.weight), inc: kgText(next.delta ?? 0) }), tone: "good" };
    if(next.outcome === "down") return { text: t("beg.missedTwice", { kg: kgText(lastKg ?? next.weight), lower: kgText(next.weight) }), tone: "warn" };
    return { text: t("beg.missed", { kg: kgText(next.weight) }), tone: "muted" };
  }
  if(rx.find) return null;     // "Find your weight" already says what to do
  if(rx.retest) return { text: t("beg.retest", { kg: kgText(rx.kg) }), tone: "warn" };
  const sets = rx.sets, reps = repsText(rx.reps);
  if(rx.kg == null || rx.outcome === "start" && lastKg == null) return rx.kg == null
    ? { text: t("beg.first", { sets, reps }), tone: "muted" }
    : { text: t("beg.start", { sets, reps, kg: kgText(rx.kg) }), tone: "muted" };
  if(rx.outcome === "up" && lastKg != null && rx.kg > lastKg) return { text: t("beg.before", { sets, reps, kg: kgText(rx.kg), inc: kgText(rx.kg - lastKg) }), tone: "muted" };
  if(rx.outcome === "down") return { text: t("beg.dropped", { kg: kgText(rx.kg) }), tone: "warn" };
  if(rx.outcome === "same" && lastKg != null) return { text: t("beg.same", { kg: kgText(rx.kg) }), tone: "muted" };
  return { text: t("beg.start", { sets, reps, kg: kgText(rx.kg) }), tone: "muted" };
}

export function cueLine(cue){
  if(!cue) return '';
  const color = cue.tone === "good" ? GOOD : cue.tone === "warn" ? ACCENT : '#9CA0A7';
  return `<div class="xsmall lp-cue" style="margin-top:6px;color:${color}">${esc(cue.text)}</div>`;
}
