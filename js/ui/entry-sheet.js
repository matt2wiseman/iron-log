// Any logged entry, opened from the Log tab or a lift's history: correct its
// numbers or delete it. Both can be undone. Also the max check after a test.

import { STATE, now, renderMain, book, ctx, apply, maxes, persistDayWods } from "../state.js";
import * as LB from "../engine/logbook.js";
import { logLine, logName } from "../engine/copytext.js";
import { readSets, parseDecimal } from "../engine/inputs.js";
import { parseTime, fmtTime, fmtPace, RUN_PACE_LIMITS } from "../engine/paces.js";
import { ICONS, esc, fmtDate, numInput, pretty } from "./html.js";
import { wireNumFields, wireTimeFields, rawSetRows, showFormErrors } from "./components.js";
import { openSheet, snackbar } from "./sheet.js";
import { swappedFromName } from "./cards.js";
import { openHistory } from "./history-sheet.js";
import { t } from "./strings.js";

// "Fri 1 Jan", with the year once it's most of a year away.
export function dayHeading(date){
  const d = new Date(date), n = now();
  if(isNaN(d.getTime())) return "No date";
  const same = (a, b) => a.toDateString() === b.toDateString(), y = new Date(n);
  y.setDate(y.getDate() - 1);
  if(same(d, n)) return "Today";
  if(same(d, y)) return "Yesterday";
  return d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", ...(Math.abs(n - d) > 300 * 864e5 ? { year: "numeric" } : {}) });
}

// One entry as a list row; tapping it opens the entry.
export function entryRow(l, { date = false } = {}){
  const from = swappedFromName(l);
  return `<button type="button" class="row" data-entry="${esc(l.id)}"><span>
    <span class="row-n">${esc(date ? dayHeading(l.date) : logName(l))}${l.isTest ? `<span class="chip test">Test</span>` : ""}</span>
    <span class="row-s tab-num">${esc(pretty(logLine(l)))}${from && !date ? `\n${esc(swappedFromName(l, true))}` : ""}</span></span>
    <span class="chev-s" aria-hidden="true">${ICONS.chevron}</span></button>`;
}
export function wireEntryRows(scope = document){
  scope.querySelectorAll("[data-entry]").forEach(b => { b.onclick = () => openEntry(b.dataset.entry); });
}

// Delete with Undo, from anywhere.
export function deleteEntry(id){
  const at = STATE.logs.findIndex(l => l.id === id), gone = STATE.logs[at];
  if(!gone || !apply(LB.deleteLog(book(), id))) return;
  renderMain();
  const msg = !gone.isTest ? "card.deleted" : gone.type === "run" ? "card.deleted.timeTrial" : "card.deleted.test";
  snackbar(t(msg, { name: logName(gone) }), { label: t("common.undo"), onClick: () => { apply(LB.restoreLog(book(), gone, at)); renderMain(); } });
}

// How openHistory finds a log's (or a card's) exercise: by library id for sets,
// by name for everything else.
export const historyOf = l => l.exercise && (l.type === "strength" || l.type === "accessory") ? { exercise: l.exercise } : { name: l.exerciseName, types: [l.type] };

const hasSets = l => (l.type === "strength" || l.type === "accessory") && Array.isArray(l.setDetails) && l.setDetails.length > 0;

function setsHtml(rows, l){
  const unit = l.repUnit === "m" ? "Metres" : l.repUnit === "s" ? "Seconds" : "Reps";
  return `<div class="setrow plain head"><div></div><div class="lbl">${unit}</div><div class="lbl">Weight (kg)</div></div>`
    + rows.map((r, i) => `<div class="setrow plain" data-set="${i}"><div class="setno">${i + 1}</div>
      ${numInput("f-reps", r.reps, "", `aria-label="Set ${i + 1} ${unit.toLowerCase()}"`)}${numInput("f-weight", r.weight ?? 0, "0", `aria-label="Set ${i + 1} weight (kg)"`)}</div>`).join("")
    + `<div class="set-tools plain"><button type="button" class="linkbtn" data-add>+ Add set</button>${rows.length > 1 ? `<button type="button" class="linkbtn" data-drop>Remove set ${rows.length}</button>` : ""}</div>`;
}

// back: what to show again once this closes (the history it was opened from).
// Without one, the entry links to that history itself.
export function openEntry(id, { back = null } = {}){
  const l = STATE.logs.find(x => x.id === id);
  if(!l) return;
  const kind = hasSets(l) ? "sets" : l.type === "run" && l.km > 0 && l.sec > 0 ? "run" : l.type === "strength" || l.type === "accessory" ? "view" : "text";
  let rows = kind === "sets" ? l.setDetails.map(s => ({ reps: s.reps, weight: s.weight ?? 0 })) : [];
  const head = `<p class="small muted" style="margin-bottom:14px">${esc(dayHeading(l.date))}${l.editedAt ? ", edited" : ""}${swappedFromName(l) ? ` \u00b7 ${esc(swappedFromName(l, true))}` : ""}</p>`;
  const charted = l.type !== "customWod" && (l.exercise || l.exerciseName);
  let done = false;
  const save = () => {
    const el = root.querySelector(".entry");
    let patch;
    if(kind === "sets"){
      const r = readSets(rawSetRows(el), { repUnit: l.repUnit === "m" || l.repUnit === "s" ? l.repUnit : undefined });
      if(r.errors.length){ showFormErrors(el, r.errors); return false; }
      patch = LB.editSetLog(book(), id, r.sets, ctx());
    } else if(kind === "run"){
      const km = parseDecimal(el.querySelector(".f-km").value), sec = parseTime(el.querySelector(".f-time").value);
      const bad = message => { showFormErrors(el, [{ message }]); return false; };
      if(!km.valid || !(km.value > 0)) return bad("Enter the distance in km.");
      if(!sec) return bad("Enter the time as mm:ss (or h:mm:ss).");
      const pace = sec / km.value;
      if(pace < RUN_PACE_LIMITS.min || pace > RUN_PACE_LIMITS.max) return bad(`That works out to ${fmtPace(pace)} - check the time is mm:ss, e.g. 42:30.`);
      patch = LB.updateRunLog(book(), id, km.value, sec, el.querySelector(".f-notes").value.trim(), ctx());
    } else {
      const input = el.querySelector(".f-text");
      if(!input.value.trim()){ showFormErrors(el, [{ message: "Enter a result first." }], input); return false; }
      patch = LB.updateTextLog(book(), id, input.value, ctx());
    }
    if(!apply(patch)) return false;
    done = true;
    syncDayWod(id);
    renderMain();
    snackbar(t("card.updated", { name: logName(l) }), { label: t("common.undo"), onClick: () => { apply(LB.restoreLog(book(), l)); syncDayWod(id); renderMain(); } });
    if(l.isTest) setTimeout(() => maxCheck(id, () => openEntry(id)), 0);
    else if(back) setTimeout(back, 0);
  };
  const body = () => kind === "sets" ? setsHtml(rows, l)
    : kind === "run" ? `<div class="grid2"><div><div class="lbl">Distance (km)</div>${numInput("f-km", l.km, "", 'aria-label="Distance km"')}</div>
        <div><div class="lbl">Time</div><input type="text" inputmode="numeric" autocomplete="off" class="f-time timefield tab-num" value="${esc(fmtTime(l.sec))}" aria-label="Time (mm:ss)"/></div></div>
        <input type="text" class="f-notes" style="margin-top:10px" placeholder="Notes (optional)" aria-label="Run notes" value="${esc(l.notes || "")}"/>`
    : kind === "view" ? `<p class="lh">${esc(pretty(logLine(l)))}</p>`
    : `<div class="lbl">Result</div><input type="text" class="f-text" aria-label="Result" value="${esc(l.result || "")}"/>`;
  const root = openSheet({ title: logName(l), body: `${head}<div class="entry"><div class="entry-f">${body()}</div><div class="form-error" role="alert"></div></div>
    ${charted && !back ? `<button type="button" class="linkbtn link-accent" data-hist-of>${esc(t("hist.all"))}</button>` : ""}`,
    onClose: () => { if(back && !done) setTimeout(back, 0); },
    actions: [{ label: "Delete", kind: "danger", onClick: () => { done = true; setTimeout(() => { deleteEntry(id); if(back) back(); }, 0); } }, ...(kind === "view" ? [] : [{ label: "Save", kind: "primary", onClick: save }])] });
  const all = root.querySelector("[data-hist-of]");
  if(all) all.onclick = () => openHistory(historyOf(l));
  const wire = () => {
    const f = root.querySelector(".entry-f");
    wireNumFields(f); wireTimeFields(f);
    const redraw = next => { rows = next; f.innerHTML = body(); wire(); f.querySelector("[data-add]")?.focus({ preventScroll: true }); };
    const add = f.querySelector("[data-add]"), drop = f.querySelector("[data-drop]");
    if(add) add.onclick = () => { const cur = rawSetRows(f); redraw([...cur, { ...cur[cur.length - 1] }]); };
    if(drop) drop.onclick = () => redraw(rawSetRows(f).slice(0, -1));
  };
  wire();
}

// This week's WOD keeps its own copy of the result on Today.
function syncDayWod(id){
  const log = STATE.logs.find(l => l.id === id);
  const date = Object.keys(STATE.dayWods).find(d => STATE.dayWods[d] && STATE.dayWods[d].historyLogId === id);
  if(log && date && STATE.dayWods[date].result !== log.result) persistDayWods({ ...STATE.dayWods, [date]: { ...STATE.dayWods[date], result: log.result } });
}

// The max check after a test is logged or changed (audit S2): a result more
// than 15% from the current max waits for "Use it". The log is kept either
// way; "Fix it" (onFix) goes back to the numbers.
export function maxCheck(logId, onFix){
  const l = STATE.logs.find(x => x.id === logId);
  if(!l || !l.isTest || !l.exercise || l.type !== "strength") return;
  const p = (maxes()[l.exercise] || {}).pendingConfirm;
  if(!p || p.logId !== logId) return;
  const kg = n => `${Math.round(n * 10) / 10}`;
  openSheet({ title: t("today.maxCheck.title"),
    body: `<p class="small lh">${esc(t(p.pct >= 0 ? "today.maxCheck.above" : "today.maxCheck.below", { pct: Math.abs(p.pct), tm: kg(p.from), kg: kg(p.kg) }))}</p>`,
    actions: [
      { label: t("today.maxCheck.fix"), kind: "ghost", onClick: () => { setTimeout(onFix, 0); } },
      { label: t("today.maxCheck.use"), kind: "primary", onClick: () => { if(apply(LB.confirmTestMax(book(), logId))) renderMain(); } },
    ] });
}
