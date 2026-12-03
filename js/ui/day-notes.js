// Day notes (docs/spec/ux.md §5): free text per weekday for warm-up and
// rehab, shared by every program. Shown at the top of the day on Today and in
// each day on Program, and edited in place: the card becomes a textarea that
// saves as you type, closes on Done or when focus leaves it, and can copy
// its text to other days.

import { STATE, setDayNote } from "../state.js";
import { DAY_ORDER } from "../engine/dates.js";
import { DAY_NOTE_MAX } from "../store.js";
import { ICONS, esc } from "./html.js";
import { t } from "./strings.js";
import { openSheet, snackbar, sheetIsOpen } from "./sheet.js";

const COUNTER_FROM = 900;
const keyOf = (day, ctx) => `${day}@${ctx}`;

// "Tuesday", "Tuesday and Thursday", "Tuesday, Thursday and Friday".
export function dayList(days){
  const d = DAY_ORDER.filter(x => days.includes(x));
  return d.length <= 1 ? (d[0] || "") : `${d.slice(0, -1).join(", ")} and ${d[d.length - 1]}`;
}

function counter(n){
  return n >= COUNTER_FROM ? esc(t("notes.counter", { n })) : "";
}

function inner(day, ctx, training){
  const text = STATE.dayNotes[day] || "";
  const key = keyOf(day, ctx);
  if(STATE.notesEditing === key){
    return `<div class="notes-card editing">
      <label class="lbl" for="notes-ta-${ctx}-${day}">${esc(t("notes.title"))}</label>
      <textarea id="notes-ta-${ctx}-${day}" class="notes-ta" maxlength="${DAY_NOTE_MAX}" rows="4"
        placeholder="${esc(t("notes.placeholder"))}">${esc(text)}</textarea>
      <div class="notes-acts">
        <button class="linkbtn notes-copyto">${esc(t("notes.copyTo"))}</button>
        <span class="xs muted2 tab-num notes-count" aria-live="polite">${counter(text.length)}</span>
        <button class="btn btn-primary auto notes-done">${esc(t("common.done"))}</button>
      </div>
    </div>`;
  }
  if(!text.trim()){
    // Empty: a slim prompt on training days (and always on Program), nothing on Today's rest days.
    if(ctx === "today" && !training) return "";
    return `<button class="notes-empty notes-open">${esc(t("notes.empty", { weekday: day }))}</button>`;
  }
  const all = !!STATE.notesShowAll[day] || ctx !== "today";
  return `<div class="notes-card">
    <div class="notes-head">
      <div class="lbl">${esc(t("notes.title"))}</div>
      <button class="iconbtn notes-open" aria-label="${esc(`${t("common.edit")} ${day} notes`)}">${ICONS.pencil}</button>
    </div>
    <div class="notes-text ${all ? "" : "clamp"}">${esc(text)}</div>
    ${all ? "" : `<button class="linkbtn notes-more" hidden>${esc(t("common.showAll"))}</button>`}
  </div>`;
}

// ctx: "today" | "program". training: whether the day has a session.
export function renderDayNotes(day, ctx, training){
  return `<div class="notes-slot notes-${ctx}" data-notes-day="${esc(day)}" data-notes-ctx="${esc(ctx)}" data-notes-training="${training ? 1 : 0}">${inner(day, ctx, training)}</div>`;
}

function repaint(slot){
  slot.innerHTML = inner(slot.dataset.notesDay, slot.dataset.notesCtx, slot.dataset.notesTraining === "1");
  wire(slot);
}
function slotFor(key){
  return [...document.querySelectorAll(".notes-slot")].find(s => keyOf(s.dataset.notesDay, s.dataset.notesCtx) === key);
}

function openEditor(slot){
  const prev = STATE.notesEditing && slotFor(STATE.notesEditing);
  STATE.notesEditing = keyOf(slot.dataset.notesDay, slot.dataset.notesCtx);
  if(prev && prev !== slot) repaint(prev);
  repaint(slot);
  const ta = slot.querySelector("textarea");
  if(ta){ ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
}
function closeEditor(key){
  if(STATE.notesEditing !== key) return;
  STATE.notesEditing = null;
  const slot = slotFor(key);
  if(slot) repaint(slot);
}

function copyToOtherDays(source){
  const text = STATE.dayNotes[source] || "";
  const picked = new Set();
  const body = `<p class="small muted2 lh" style="margin:0 0 12px">${esc(source)}</p>
    <div class="day-chips">${DAY_ORDER.filter(d => d !== source).map(d =>
      `<button class="fchip" aria-pressed="false" data-copyday="${d}">${d.slice(0, 3)}</button>`).join("")}</div>`;
  const root = openSheet({
    title: t("notes.copyTo"), body,
    actions: [
      { label: t("common.cancel"), kind: "ghost" },
      { label: t("change.confirm"), kind: "primary", onClick: () => {
        const days = [...picked];
        if(!days.length) return false;
        const replaced = days.filter(d => (STATE.dayNotes[d] || "").trim() && STATE.dayNotes[d] !== text);
        const apply = () => {
          days.forEach(d => setDayNote(d, text));
          snackbar(t("notes.copyTo.done", { days: dayList(days) }));
          document.querySelectorAll(".notes-slot").forEach(s => { if(days.includes(s.dataset.notesDay)) repaint(s); });
        };
        if(!replaced.length){ apply(); return; }
        // Replacing notes someone wrote: ask first.
        setTimeout(() => openSheet({
          title: t("notes.copyTo.confirm", { days: dayList(replaced) }),
          actions: [ { label: t("common.cancel"), kind: "ghost" }, { label: t("change.confirm"), kind: "danger", onClick: apply } ],
        }), 0);
      } },
    ],
  });
  const confirmBtn = root.querySelector('[data-sheet-action="1"]');
  confirmBtn.disabled = true;
  root.querySelectorAll("[data-copyday]").forEach(b => {
    b.onclick = () => {
      const d = b.dataset.copyday;
      if(picked.has(d)) picked.delete(d); else picked.add(d);
      b.classList.toggle("on", picked.has(d));
      b.setAttribute("aria-pressed", String(picked.has(d)));
      confirmBtn.disabled = !picked.size;
    };
  });
}

function wire(slot){
  const day = slot.dataset.notesDay;
  const key = keyOf(day, slot.dataset.notesCtx);
  const card = slot.querySelector(".notes-card");
  slot.querySelectorAll(".notes-open").forEach(b => { b.onclick = e => { e.stopPropagation(); openEditor(slot); }; });
  // Tapping the card itself also edits (but not its buttons).
  if(card && !card.classList.contains("editing")) card.onclick = e => { if(!e.target.closest("button")) openEditor(slot); };

  const text = slot.querySelector(".notes-text.clamp");
  const more = slot.querySelector(".notes-more");
  if(text && more){
    more.hidden = !(text.scrollHeight > text.clientHeight + 1);
    more.onclick = e => { e.stopPropagation(); STATE.notesShowAll[day] = true; repaint(slot); };
  }

  const ta = slot.querySelector("textarea");
  if(!ta) return;
  const count = slot.querySelector(".notes-count");
  const grow = () => { ta.style.height = "auto"; ta.style.height = `${Math.max(ta.scrollHeight, 96)}px`; };
  grow();
  ta.addEventListener("input", () => {
    setDayNote(day, ta.value);
    count.innerHTML = counter(ta.value.length);
    grow();
  });
  // Saving happens as you type; leaving the field closes the editor, unless
  // focus moved to its own buttons or the copy sheet.
  ta.addEventListener("blur", () => {
    setDayNote(day, ta.value);
    setTimeout(() => {
      if(STATE.notesEditing !== key || sheetIsOpen()) return;
      const s = slotFor(key);
      if(s && s.contains(document.activeElement)) return;
      closeEditor(key);
    }, 250);
  });
  slot.querySelector(".notes-done").onclick = () => { setDayNote(day, ta.value); closeEditor(key); };
  slot.querySelector(".notes-copyto").onclick = () => { setDayNote(day, ta.value); copyToOtherDays(day); };
}

export function attachDayNotes(scope = document){
  scope.querySelectorAll(".notes-slot").forEach(wire);
}
