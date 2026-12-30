// The WOD section on the Today tab: paste, parse, save and log a workout.
// Saved WODs are kept by date ("YYYY-MM-DD") for the current training week.

import { STATE, now, renderMain, persistDayWods, book, ctx, apply, dateFor, dayOfDate } from "../state.js";
import * as LB from "../engine/logbook.js";
import { needsWeight, findWodHistoryLog } from "../engine/wod.js";
import { isThisTrainingWeek } from "../engine/dates.js";
import { parseWod, MAX_WOD_CHARS } from "../api.js";
import { esc, iconSpan, numInput } from "./html.js";
import { snackbar } from "./sheet.js";
import { t } from "./strings.js";

// Per-date editor state, so a parse started on Monday lands on Monday even if
// you've moved to Tuesday, and each day has its own button and error.
//   { parsing, error, draft, editing, raw, result }
export function wodUi(date){
  if(!STATE.wod[date]) STATE.wod[date] = { parsing:false, error:null, draft:null, editing:false, raw:null, result:null };
  return STATE.wod[date];
}
function resetWodUi(date){ delete STATE.wod[date]; }

export function wodEditor(date, existing){
  const day = dayOfDate(date);
  const st = wodUi(date);
  const draft = st.draft;
  const raw = st.raw ?? (existing ? existing.rawText || '' : '');
  const result = st.result ?? (draft ? draft.result || '' : existing ? existing.result || '' : '');
  let html = `<div class="card">
    <p class="xsmall muted" style="margin:0 0 10px">Paste today's WOD and I'll break it into movements. It stays on ${esc(day)} until Sunday 11pm.</p>
    <textarea id="wod-raw" rows="5" aria-label="Workout text" maxlength="${MAX_WOD_CHARS}" placeholder="e.g.&#10;For Time:&#10;21-15-9&#10;Thrusters 42.5kg&#10;Pull-ups">${esc(raw)}</textarea>
    <button class="btn btn-primary" id="wod-parse-btn" style="margin-top:10px" ${st.parsing?'disabled':''}>${st.parsing?'Reading...':'Read &amp; Break Down'}</button>
    <div id="wod-error" class="xsmall accent" role="alert" style="margin-top:8px">${esc(st.error||'')}</div>`;

  if(draft){
    html += `<div style="margin-top:14px;border-top:1px solid #33363C;padding-top:12px">
      <div class="disp" style="font-size:16px;font-weight:600">${esc(draft.title)}</div>
      <div class="xsmall accent" style="margin-top:2px">${esc(draft.format||'')}${draft.timeCap?` - cap ${esc(draft.timeCap)}`:''}</div>
      <div style="margin-top:10px">`;
    (draft.movements||[]).forEach((m,i)=>{
      const wantsWeight = needsWeight(m.name);
      html += `<div class="setrow" data-move="${i}" style="grid-template-columns:1fr 90px">
        <div class="small" style="color:#d6d3d1">${esc(m.scheme||'')} ${esc(m.name)}
          ${m.rx?`<span class="xsmall muted" style="margin-left:4px">${esc(m.rx)}</span>`:''}
          ${wantsWeight?'':`<span class="chip" style="margin-left:4px">no load</span>`}</div>
        ${wantsWeight ? numInput('f-load', m.load ?? '', 'kg', `aria-label="${esc(m.name)} load kg"`) : `<div></div>`}
      </div>`;
    });
    html += `</div>
      <div class="lbl" style="margin-top:8px">Your result</div>
      <input type="text" id="wod-result" placeholder="Time, rounds, or score" aria-label="Your result" value="${esc(result)}"/>
      <button class="btn btn-primary" id="wod-save-btn" style="margin-top:10px">Save to ${esc(day)}</button>
    </div>`;
  } else {
    html += `<div class="lbl" style="margin-top:12px">Your result</div>
      <input type="text" id="wod-result" placeholder="Time, rounds, or score" aria-label="Your result" value="${esc(result)}"/>
      <button class="linkbtn" id="wod-skip-btn" style="margin-top:8px;width:100%">Save as raw text without parsing</button>`;
  }
  if(existing) html += `<button class="linkbtn" id="wod-cancel-edit" style="width:100%;margin-top:4px">Cancel</button>`;
  html += `</div>`;
  return html;
}

export function savedWodCard(date, w){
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
      // The weight you used if you gave one, else the prescription as written.
      const load = m.load ? ` <span class="accent">@ ${esc(m.load)}kg</span>`
        : m.rx ? ` <span class="xsmall muted">${esc(m.rx)}</span>` : '';
      html += `<div class="small" style="color:#d6d3d1;padding:3px 0">${esc(m.scheme||'')} ${esc(m.name)}${load}</div>`;
    });
    html += `</div>`;
  } else if(w.rawText){
    html += `<div class="small muted" style="margin-top:10px;white-space:pre-line">${esc(w.rawText)}</div>`;
  }
  html += `<div class="card sub" style="margin-top:10px"><div class="lbl">Result</div>
    <div class="small" style="color:#d6d3d1;margin-top:2px">${esc(w.result||'Not logged yet')}</div></div>
    <div class="flex-gap" style="margin-top:10px">
      <button class="btn btn-ghost" id="wod-edit-btn" style="flex:1">Edit</button>
      <button class="btn btn-ghost" id="wod-clear-btn" aria-label="Delete this WOD" style="flex:0 0 44px;padding:10px 0">${iconSpan('trash',14,'#8B8F96')}</button>
    </div>
    ${historyLogFor(date, w)
      ? `<div class="xsmall good" style="text-align:center;margin-top:8px">Saved to history - edits update it</div>`
      : `<button class="btn btn-primary" id="wod-history-btn" style="margin-top:8px">Save to History</button>`}
  </div>`;
  return html;
}

// The saved WOD's history entry, if it has one that still exists.
function historyLogFor(date, w){
  return findWodHistoryLog(STATE.logs, dayOfDate(date), w, d => isThisTrainingWeek(d, now()));
}

export function attachWodHandlers(){
  const day = STATE.selectedDay;
  const date = dateFor(day);
  const st = wodUi(date);
  const parseBtn = document.getElementById('wod-parse-btn');
  const rawEl = document.getElementById('wod-raw');
  const resultEl = document.getElementById('wod-result');

  // Keep typing across re-renders.
  if(rawEl) rawEl.oninput = () => { st.raw = rawEl.value; };
  if(resultEl) resultEl.oninput = () => { st.result = resultEl.value; };
  document.querySelectorAll('.setrow[data-move] .f-load').forEach(inp => {
    inp.addEventListener('input', () => {
      const i = Number(inp.closest('[data-move]').dataset.move);
      if(st.draft && st.draft.movements[i]) st.draft.movements[i] = { ...st.draft.movements[i], load: inp.value };
    });
  });

  if(parseBtn && rawEl){
    parseBtn.onclick = async () => {
      if(st.parsing) return;
      const raw = rawEl.value;
      st.raw = raw; st.error = null;
      if(!raw.trim()){ st.error = "Paste a workout first."; renderMain(); return; }
      st.parsing = true;
      renderMain();
      const r = await parseWod(raw, undefined, { sex: STATE.profile && STATE.profile.sex });
      // The result belongs to the day the parse started on, wherever you are now.
      const cur = wodUi(date);
      cur.parsing = false;
      if(r.wod){
        cur.draft = { ...r.wod, rawText: raw };
        cur.error = null;
      } else {
        cur.error = `${r.error} You can still save it as raw text.`;
      }
      if(STATE.tab === "today" && STATE.selectedDay === day) renderMain();
    };
  }

  const skipBtn = document.getElementById('wod-skip-btn');
  if(skipBtn && rawEl){
    skipBtn.onclick = () => {
      if(!rawEl.value.trim()){ st.error = "Paste a workout first."; renderMain(); return; }
      const existing = STATE.dayWods[date];
      saveDayWod(date, { title: (existing && existing.title) || "Custom WOD", format:null, timeCap:null, movements:[],
                        rawText: rawEl.value, result: resultEl ? resultEl.value : "" });
    };
  }

  const saveBtn = document.getElementById('wod-save-btn');
  if(saveBtn){
    saveBtn.onclick = () => {
      const d = st.draft; if(!d) return;
      const moves = (d.movements||[]).map((m,i)=>{
        const row = document.querySelector(`.setrow[data-move="${i}"] .f-load`);
        return { ...m, load: row ? row.value : (m.load||'') };
      });
      saveDayWod(date, { ...d, movements:moves, result: resultEl ? resultEl.value : "" });
    };
  }

  const editBtn = document.getElementById('wod-edit-btn');
  if(editBtn) editBtn.onclick = () => {
    const w = STATE.dayWods[date];
    resetWodUi(date);
    const fresh = wodUi(date);
    fresh.draft = w && (w.movements||[]).length ? { ...w, movements: w.movements.map(m => ({ ...m })) } : null;
    fresh.editing = true;
    renderMain();
  };
  const cancelBtn = document.getElementById('wod-cancel-edit');
  if(cancelBtn) cancelBtn.onclick = () => { resetWodUi(date); renderMain(); };

  const clearBtn = document.getElementById('wod-clear-btn');
  if(clearBtn) clearBtn.onclick = () => {
    const gone = STATE.dayWods[date];
    const next = { ...STATE.dayWods }; delete next[date];
    persistDayWods(next); resetWodUi(date); renderMain();
    snackbar("WOD deleted.", { label: t("common.undo"), onClick: () => {
      if(gone && !STATE.dayWods[date]){ persistDayWods({ ...STATE.dayWods, [date]: gone }); renderMain(); snackbar(t("common.undone")); }
    } });
  };

  const histBtn = document.getElementById('wod-history-btn');
  if(histBtn) histBtn.onclick = () => {
    const w = STATE.dayWods[date]; if(!w) return;
    const { id, patch } = LB.logWod(book(), w, { ...ctx(), day, date });
    apply(patch);
    persistDayWods({ ...STATE.dayWods, [date]: { ...w, savedToHistory:true, historyLogId:id } });
    renderMain();
  };
}

// Save the day's WOD. If the previous version was already in the history,
// that entry is updated in place rather than left stale or duplicated.
export function saveDayWod(date, wod){
  const prev = STATE.dayWods[date];
  const linked = historyLogFor(date, prev);
  const { savedToHistory, historyLogId, editing, ...clean } = wod;
  let next = { ...clean, savedAt: now().toISOString(), savedToHistory:false };
  if(linked && apply(LB.updateWodLog(book(), linked.id, next, ctx()))){
    next = { ...next, savedToHistory:true, historyLogId: linked.id };
  }
  persistDayWods({ ...STATE.dayWods, [date]: next });
  resetWodUi(date);
  renderMain();
}
