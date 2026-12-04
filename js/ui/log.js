// Log tab: searchable history and the journal.

import { STATE, renderMain, book, ctx, apply } from "../state.js";
import { logLine, logName } from "../engine/copytext.js";
import * as LB from "../engine/logbook.js";
import { ACCENT, ICONS, esc, fmtDate, iconSpan } from "./html.js";
import { swappedFromName } from "./cards.js";

// History lists the newest 60 first; "Show older" adds 60 more (release QA:
// an upgraded user's old sessions dropped off the list after a few weeks).
const PAGE = 60;
let shown = PAGE;

export function renderLog(){
  let html = `<div class="flex-gap" style="margin-bottom:16px">
    <button class="pill ${STATE.logSubTab==='history'?'active':''}" data-logsub="history">History</button>
    <button class="pill ${STATE.logSubTab==='journal'?'active':''}" data-logsub="journal">Journal</button></div>`;
  if(STATE.logSubTab==="history"){
    html += `<div style="position:relative;margin-bottom:12px">
      <span style="position:absolute;left:10px;top:50%;transform:translateY(-50%);width:14px;height:14px;color:#8B8F96">${ICONS.search}</span>
      <input type="text" id="log-search" value="${esc(STATE.logSearch)}" placeholder="Search by exercise or WOD name" style="padding-left:32px"/>
    </div><div id="log-results"></div>`;
  } else {
    html += `<div class="flex-gap">
      <input type="text" id="journal-input" placeholder="Quick note or thought" style="flex:1"/>
      <button id="journal-add-btn" style="background:${ACCENT};border:none;border-radius:12px;width:40px;height:36px;display:flex;align-items:center;justify-content:center;cursor:pointer">${iconSpan('plus',18,'#121316')}</button>
    </div>`;
    if(!STATE.journal.length){
      html += `<div class="card small muted" style="margin-top:12px">No notes yet.</div>`;
    } else {
      html += `<div style="margin-top:12px">`;
      STATE.journal.forEach(j=>{
        const editing = STATE.editingJournal === j.id;
        html += `<div class="card" style="padding:12px" data-journal="${esc(j.id)}">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px">
            <div class="xsmall muted">${fmtDate(j.date)}${j.day?` - ${esc(j.day)}`:''}${j.editedAt?' (edited)':''}</div>
            ${editing ? '' : `<div style="display:flex;gap:12px">
              <button class="journal-edit-btn" title="Edit" aria-label="Edit note" style="background:none;border:none;cursor:pointer;padding:0;line-height:1">${iconSpan('pencil',13,'#5c6067')}</button>
              <button class="journal-del-btn" title="Delete" aria-label="Delete note" style="background:none;border:none;cursor:pointer;padding:0;line-height:1">${iconSpan('trash',13,'#5c6067')}</button></div>`}
          </div>
          ${editing
            ? `<textarea class="journal-edit-input" rows="3">${esc(j.text)}</textarea>
               <div class="xsmall accent form-error" role="alert"></div>
               <div class="flex-gap" style="margin-top:8px">
                 <button class="btn btn-primary journal-save-btn" style="flex:1">Save</button>
                 <button class="btn btn-ghost journal-cancel-btn" style="flex:1">Cancel</button></div>`
            : `<div class="small" style="color:#e7e5e4;white-space:pre-line">${esc(j.text)}</div>`}
        </div>`;
      });
      html += `</div>`;
    }
  }
  return html;
}

function renderLogResults(){
  const q = STATE.logSearch.toLowerCase();
  const filtered = STATE.logs.filter(l => `${logName(l)} ${swappedFromName(l)}`.toLowerCase().includes(q));
  if(!filtered.length){
    return `<div class="card small muted">${STATE.logs.length===0 ? "Nothing logged yet." : "No matches for that search."}</div>`;
  }
  const more = filtered.length - shown;
  return filtered.slice(0,shown).map(l=>`<div class="card" style="padding:12px">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
      <div class="small" style="font-weight:500;flex:1">${esc(logName(l))}
        ${l.isTest?`<span class="xsmall good" style="margin-left:6px">TEST</span>`:''}${swappedFromName(l) ? `<div class="xsmall muted">${esc(swappedFromName(l, true))}</div>` : ''}</div>
      <div class="xsmall muted" style="white-space:nowrap">${fmtDate(l.date)}${l.day?` - ${l.day.slice(0,3)}`:''}</div>
      <button class="hist-del-btn" data-logid="${esc(l.id)}" title="Delete"
        style="background:none;border:none;cursor:pointer;padding:0;line-height:1">${iconSpan('trash',13,'#5c6067')}</button>
    </div>
    <div class="xsmall muted tab-num" style="margin-top:2px;white-space:pre-line">${esc(logLine(l))}</div></div>`).join('')
    + (more > 0 ? `<button class="btn btn-ghost" id="log-more">Show older (${more} more)</button>` : '');
}

export function attachLogHandlers(){
  document.querySelectorAll('[data-logsub]').forEach(b=>{
    b.onclick = () => { STATE.logSubTab = b.dataset.logsub; renderMain(); };
  });
  if(STATE.logSubTab==="history"){
    const res = document.getElementById('log-results');
    const paint = () => {
      res.innerHTML = renderLogResults();
      const more = document.getElementById('log-more');
      if(more) more.onclick = () => { shown += PAGE; paint(); document.getElementById('log-more')?.focus(); };
      res.querySelectorAll('.hist-del-btn').forEach(b=>{
        b.onclick = () => {
          const entry = STATE.logs.find(l=>l.id===b.dataset.logid);
          if(entry && confirm(`Delete this ${logName(entry)} entry?${!entry.isTest ? "" : entry.type === "run" ? " Your paces and block position go back to what they were before this time trial." : " The max and block position go back to what they were before this test."}`)){ apply(LB.deleteLog(book(), b.dataset.logid)); paint(); }
        };
      });
    };
    paint();
    const s = document.getElementById('log-search');
    s.oninput = () => { STATE.logSearch = s.value; shown = PAGE; paint(); };
  } else {
    const add = document.getElementById('journal-add-btn');
    const inp = document.getElementById('journal-input');
    const go = () => { apply(LB.addJournal(book(), inp.value, ctx())); inp.value=''; renderMain(); };
    add.onclick = go;
    inp.onkeydown = (e) => { if(e.key==='Enter') go(); };
    document.querySelectorAll('[data-journal]').forEach(card => {
      const id = card.dataset.journal;
      const editBtn = card.querySelector('.journal-edit-btn');
      if(editBtn) editBtn.onclick = () => { STATE.editingJournal = id; renderMain(); card.ownerDocument.querySelector(`[data-journal] .journal-edit-input`)?.focus(); };
      const delBtn = card.querySelector('.journal-del-btn');
      if(delBtn) delBtn.onclick = () => {
        if(confirm("Delete this note?")){ apply(LB.deleteJournal(book(), id)); if(STATE.editingJournal === id) STATE.editingJournal = null; renderMain(); }
      };
      const save = card.querySelector('.journal-save-btn');
      if(save) save.onclick = () => {
        const text = card.querySelector('.journal-edit-input').value;
        if(!text.trim()){ card.querySelector('.form-error').textContent = "A note can't be empty - delete it instead."; return; }
        apply(LB.updateJournal(book(), id, text, ctx())); STATE.editingJournal = null; renderMain();
      };
      const cancel = card.querySelector('.journal-cancel-btn');
      if(cancel) cancel.onclick = () => { STATE.editingJournal = null; renderMain(); };
    });
  }
}
