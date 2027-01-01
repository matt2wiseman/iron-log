// Log tab: everything logged, a list per day, and the journal. Tapping an
// entry opens it to correct or delete (entry-sheet.js).

import * as G from "../gen/index.js";
import { STATE, renderMain, book, ctx, apply } from "../state.js";
import { logName } from "../engine/copytext.js";
import * as LB from "../engine/logbook.js";
import { ICONS, esc, pageHead } from "./html.js";
import { snackbar } from "./sheet.js";
import { swappedFromName } from "./cards.js";
import { entryRow, wireEntryRows, dayHeading } from "./entry-sheet.js";
import { t } from "./strings.js";

// History lists the newest 60 first; "Show older" adds 60 more (release QA:
// an upgraded user's old sessions dropped off the list after a few weeks).
const PAGE = 60;
let shown = PAGE;

export function renderLog(){
  const sub = STATE.logSubTab;
  const html = pageHead(t("tab.log")) + `<div class="seg log-seg" role="group" aria-label="${esc(t("tab.log"))}">
    ${["history", "journal"].map(k => `<button type="button" class="${sub === k ? "on" : ""}" aria-pressed="${sub === k}" data-logsub="${k}">${esc(t(`log.${k}`))}</button>`).join("")}</div>`;
  if(sub === "history") return html + `<div class="search">${ICONS.search}
      <input type="text" id="log-search" value="${esc(STATE.logSearch)}" placeholder="${esc(t("log.search"))}" aria-label="${esc(t("log.search"))}"/></div>
    <div id="log-results"></div>`;
  return html + `<div class="jr"><input type="text" id="journal-input" placeholder="${esc(t("log.note"))}" aria-label="${esc(t("log.note"))}"/>
      <button type="button" class="btn btn-primary" id="journal-add-btn">${esc(t("log.note.add"))}</button></div>
    ${STATE.journal.length ? `<div class="list">${STATE.journal.map(note).join("")}</div>` : `<p class="empty">${esc(t("log.note.none"))}</p>`}`;
}

function note(j){
  const editing = STATE.editingJournal === j.id;
  return `<div class="jn" data-journal="${esc(j.id)}">
    <div class="jn-h"><span>${esc(dayHeading(j.date))}${j.editedAt ? ", edited" : ""}</span>
      ${editing ? "" : `<span><button type="button" class="journal-edit-btn iconhit" aria-label="Edit note">${ICONS.pencil}</button><button type="button" class="journal-del-btn iconhit" aria-label="Delete note">${ICONS.trash}</button></span>`}</div>
    ${editing ? `<div style="padding-right:10px"><textarea class="journal-edit-input" rows="3" aria-label="Note">${esc(j.text)}</textarea>
        <div class="form-error" role="alert"></div>
        <div class="btn-pair" style="margin-top:8px"><button type="button" class="btn btn-primary journal-save-btn">Save</button><button type="button" class="btn btn-ghost journal-cancel-btn">Cancel</button></div></div>`
      : `<div class="jn-t">${esc(j.text)}</div>`}
  </div>`;
}

function results(){
  const q = STATE.logSearch.trim().toLowerCase();
  const found = STATE.logs.filter(l => `${logName(l)} ${swappedFromName(l)}`.toLowerCase().includes(q));
  if(!found.length) return `<p class="empty">${esc(t(STATE.logs.length ? "log.noMatch" : "log.empty"))}</p>`;
  const days = new Map();
  for(const l of found.slice(0, shown)){
    const k = G.dateKeyOf(l.date);
    if(!days.has(k)) days.set(k, []);
    days.get(k).push(l);
  }
  const more = found.length - shown;
  return [...days.values()].map(list => `<h2 class="day-h">${esc(dayHeading(list[0].date))}</h2><div class="list">${list.map(l => entryRow(l)).join("")}</div>`).join("")
    + (more > 0 ? `<button type="button" class="btn btn-ghost" id="log-more" style="margin-top:16px">${esc(t("log.older", { n: more }))}</button>` : "");
}

export function attachLogHandlers(){
  document.querySelectorAll("[data-logsub]").forEach(b => {
    b.onclick = () => {
      STATE.logSubTab = b.dataset.logsub;
      renderMain();
      // Straight to writing: a note is what Journal is opened for.
      (document.getElementById("journal-input") || document.querySelector(`[data-logsub="${b.dataset.logsub}"]`))?.focus({ preventScroll: true });
    };
  });
  if(STATE.logSubTab === "history") return attachHistory();

  const inp = document.getElementById("journal-input");
  const add = () => { if(apply(LB.addJournal(book(), inp.value, ctx()))) renderMain(); document.getElementById("journal-input")?.focus(); };
  document.getElementById("journal-add-btn").onclick = add;
  inp.onkeydown = e => { if(e.key === "Enter") add(); };
  document.querySelectorAll("[data-journal]").forEach(card => {
    const id = card.dataset.journal;
    const on = (sel, fn) => { const b = card.querySelector(sel); if(b) b.onclick = fn; };
    on(".journal-edit-btn", () => { STATE.editingJournal = id; renderMain(); document.querySelector(".journal-edit-input")?.focus(); });
    on(".journal-del-btn", () => {
      const at = STATE.journal.findIndex(j => j.id === id), gone = STATE.journal[at];
      if(!apply(LB.deleteJournal(book(), id))) return;
      renderMain();
      snackbar(t("log.note.deleted"), { label: t("common.undo"), onClick: () => { apply(LB.restoreJournal(book(), gone, at)); renderMain(); } });
    });
    on(".journal-save-btn", () => {
      const text = card.querySelector(".journal-edit-input").value;
      if(!text.trim()){ card.querySelector(".form-error").textContent = "A note can't be empty - delete it instead."; return; }
      apply(LB.updateJournal(book(), id, text, ctx()));
      STATE.editingJournal = null; renderMain();
    });
    on(".journal-cancel-btn", () => { STATE.editingJournal = null; renderMain(); });
  });
}

function attachHistory(){
  const res = document.getElementById("log-results"), s = document.getElementById("log-search");
  const paint = () => {
    res.innerHTML = results();
    wireEntryRows(res);
    const more = document.getElementById("log-more");
    if(more) more.onclick = () => { shown += PAGE; paint(); document.getElementById("log-more")?.focus({ preventScroll: true }); };
  };
  paint();
  s.oninput = () => { STATE.logSearch = s.value; shown = PAGE; paint(); };
}
