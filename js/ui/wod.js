// The WOD section on the Today tab: paste, parse, save and log a workout.

import { STATE, now, renderMain, persistDayWods, persistLogs } from "../state.js";
import { uid } from "../engine/logbook.js";
import { needsWeight } from "../engine/wod.js";
import { parseWodWithClaude } from "../api.js";
import { esc, iconSpan, numInput } from "./html.js";

export function wodEditor(day, existing){
  const draft = STATE.wodDraft;
  let html = `<div class="card">
    <p class="xsmall muted" style="margin:0 0 10px">Paste today's WOD and I'll break it into movements. It stays on ${day} until Sunday 11pm.</p>
    <textarea id="wod-raw" rows="5" placeholder="e.g.&#10;For Time:&#10;21-15-9&#10;Thrusters 42.5kg&#10;Pull-ups">${existing? esc(existing.rawText||'') : ''}</textarea>
    <button class="btn btn-primary" id="wod-parse-btn" style="margin-top:10px">${STATE.wodParsing?'Reading...':'Read &amp; Break Down'}</button>
    <div id="wod-error" class="xsmall accent" style="margin-top:8px"></div>`;

  if(draft){
    html += `<div style="margin-top:14px;border-top:1px solid #33363C;padding-top:12px">
      <div class="disp" style="font-size:16px;font-weight:600">${esc(draft.title)}</div>
      <div class="xsmall accent" style="margin-top:2px">${esc(draft.format||'')}${draft.timeCap?` - cap ${esc(draft.timeCap)}`:''}</div>
      <div style="margin-top:10px">`;
    (draft.movements||[]).forEach((m,i)=>{
      const wantsWeight = needsWeight(m.name);
      html += `<div class="setrow" data-move="${i}" style="grid-template-columns:1fr 90px">
        <div class="small" style="color:#d6d3d1">${esc(m.scheme||'')} ${esc(m.name)}
          ${wantsWeight?'':`<span class="chip" style="margin-left:4px">no load</span>`}</div>
        ${wantsWeight ? numInput('f-load', m.load ?? '', 'kg') : `<div></div>`}
      </div>`;
    });
    html += `</div>
      <div class="lbl" style="margin-top:8px">Your result</div>
      <input type="text" id="wod-result" placeholder="Time, rounds, or score" value="${esc(draft.result||'')}"/>
      <button class="btn btn-primary" id="wod-save-btn" style="margin-top:10px">Save to ${day}</button>
    </div>`;
  } else {
    html += `<button class="linkbtn" id="wod-skip-btn" style="margin-top:8px;width:100%">Save raw text without parsing</button>`;
  }
  if(existing) html += `<button class="linkbtn" id="wod-cancel-edit" style="width:100%;margin-top:4px">Cancel</button>`;
  html += `</div>`;
  return html;
}

export function savedWodCard(day, w){
  let html = `<div class="card">
    <div style="display:flex;justify-content:space-between;align-items:flex-start">
      <div>
        <div class="disp" style="font-size:16px;font-weight:600">${esc(w.title)}</div>
        <div class="xsmall accent" style="margin-top:2px">${esc(w.format||'')}${w.timeCap?` - cap ${esc(w.timeCap)}`:''}</div>
      </div>
      <span class="chip">saved</span>
    </div>`;
  if((w.movements||[]).length){
    html += `<div style="margin-top:10px">`;
    w.movements.forEach(m=>{
      html += `<div class="small" style="color:#d6d3d1;padding:3px 0">${esc(m.scheme||'')} ${esc(m.name)}${m.load?` <span class="accent">@ ${esc(m.load)}kg</span>`:''}</div>`;
    });
    html += `</div>`;
  } else if(w.rawText){
    html += `<div class="small muted" style="margin-top:10px;white-space:pre-line">${esc(w.rawText)}</div>`;
  }
  html += `<div class="card sub" style="margin-top:10px"><div class="lbl">Result</div>
    <div class="small" style="color:#d6d3d1;margin-top:2px">${esc(w.result||'Not logged yet')}</div></div>
    <div class="flex-gap" style="margin-top:10px">
      <button class="btn btn-ghost" id="wod-edit-btn" style="flex:1">Edit</button>
      <button class="btn btn-ghost" id="wod-clear-btn" style="flex:0 0 44px;padding:10px 0">${iconSpan('trash',14,'#8B8F96')}</button>
    </div>
    ${w.savedToHistory
      ? `<div class="xsmall good" style="text-align:center;margin-top:8px">Saved to history</div>`
      : `<button class="btn btn-primary" id="wod-history-btn" style="margin-top:8px">Save to History</button>`}
  </div>`;
  return html;
}

export function attachWodHandlers(){
  const day = STATE.selectedDay;
  const parseBtn = document.getElementById('wod-parse-btn');
  const rawEl = document.getElementById('wod-raw');
  const errEl = document.getElementById('wod-error');

  if(parseBtn && rawEl){
    parseBtn.onclick = async () => {
      const raw = rawEl.value;
      if(!raw.trim()) return;
      STATE.wodParsing = true;
      parseBtn.textContent = "Reading..."; parseBtn.disabled = true; errEl.textContent = '';
      try{
        const p = await parseWodWithClaude(raw);
        p.rawText = raw;
        p.movements = (p.movements||[]).map(m=>({ ...m, load: m.load ?? '' }));
        STATE.wodDraft = p;
        STATE.wodParsing = false;
        renderMain();
      }catch(e){
        STATE.wodParsing = false;
        errEl.textContent = (e.message||"Couldn't read that") + " - you can still save it as raw text.";
        parseBtn.textContent = "Read & Break Down"; parseBtn.disabled = false;
      }
    };
  }

  const skipBtn = document.getElementById('wod-skip-btn');
  if(skipBtn && rawEl){
    skipBtn.onclick = () => {
      if(!rawEl.value.trim()) return;
      saveDayWod(day, { title:"Custom WOD", format:null, timeCap:null, movements:[], rawText:rawEl.value, result:"" });
    };
  }

  const saveBtn = document.getElementById('wod-save-btn');
  if(saveBtn){
    saveBtn.onclick = () => {
      const d = STATE.wodDraft; if(!d) return;
      const moves = (d.movements||[]).map((m,i)=>{
        const row = document.querySelector(`.setrow[data-move="${i}"] .f-load`);
        return { ...m, load: row ? row.value : (m.load||'') };
      });
      const result = document.getElementById('wod-result')?.value || "";
      saveDayWod(day, { ...d, movements:moves, result });
    };
  }

  const editBtn = document.getElementById('wod-edit-btn');
  if(editBtn) editBtn.onclick = () => {
    const w = STATE.dayWods[day];
    STATE.wodDraft = w && (w.movements||[]).length ? { ...w } : null;
    STATE.wodEditing = true; renderMain();
  };
  const cancelBtn = document.getElementById('wod-cancel-edit');
  if(cancelBtn) cancelBtn.onclick = () => { STATE.wodEditing=false; STATE.wodDraft=null; renderMain(); };

  const clearBtn = document.getElementById('wod-clear-btn');
  if(clearBtn) clearBtn.onclick = () => {
    const next = { ...STATE.dayWods }; delete next[day];
    persistDayWods(next); STATE.wodDraft=null; STATE.wodEditing=false; renderMain();
  };

  const histBtn = document.getElementById('wod-history-btn');
  if(histBtn) histBtn.onclick = () => {
    const w = STATE.dayWods[day]; if(!w) return;
    persistLogs([{ id:uid(now()), date:now().toISOString(), day, type:"customWod",
      title:w.title, format:w.format, timeCap:w.timeCap, movements:w.movements,
      rawText:w.rawText, result:w.result }, ...STATE.logs]);
    persistDayWods({ ...STATE.dayWods, [day]: { ...w, savedToHistory:true } });
    renderMain();
  };
}

export function saveDayWod(day, wod){
  persistDayWods({ ...STATE.dayWods, [day]: { ...wod, savedAt: now().toISOString(), savedToHistory:false } });
  STATE.wodDraft = null; STATE.wodEditing = false;
  renderMain();
}
