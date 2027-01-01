// The WOD section on the Today tab: paste, parse, save and log a workout.
// Saved WODs are kept by date ("YYYY-MM-DD") for the current training week.

import { STATE, now, renderMain, persistDayWods, book, ctx, apply, selectedDate, dayOfDate } from "../state.js";
import * as LB from "../engine/logbook.js";
import { needsWeight, findWodHistoryLog } from "../engine/wod.js";
import { isThisTrainingWeek } from "../engine/dates.js";
import { parseWod, MAX_WOD_CHARS } from "../api.js";
import { ICONS, esc, numInput } from "./html.js";
import { snackbar } from "./sheet.js";
import { t } from "./strings.js";

// Per-date editor state, so a parse started on Monday lands on Monday even if
// you've moved to Tuesday, and each day has its own button and error.
//   { open, parsing, error, draft, editing, raw, result }
export function wodUi(date){
  if(!STATE.wod[date]) STATE.wod[date] = { open:false, parsing:false, error:null, draft:null, editing:false, raw:null, result:null };
  return STATE.wod[date];
}
function resetWodUi(date){ delete STATE.wod[date]; }

// The WOD part of a day on Today: a quiet "Add a WOD" line, the editor, or
// the saved workout.
export function renderWod(date){
  const saved = STATE.dayWods[date], st = wodUi(date);
  if(saved && !st.editing) return savedWodCard(date, saved);
  if(saved || st.open || st.raw || st.draft || st.parsing) return wodEditor(date, saved);
  return `<button type="button" class="quiet" id="wod-open-btn">${ICONS.plus}<span>${esc(t("wod.add"))}</span></button>`;
}

const formatLine = w => [w.format, w.timeCap ? `cap ${w.timeCap}` : ""].filter(Boolean).join(" \u00b7 ");

function wodEditor(date, existing){
  const st = wodUi(date);
  const draft = st.draft;
  const raw = st.raw ?? (existing ? existing.rawText || '' : '');
  const result = st.result ?? (draft ? draft.result || '' : existing ? existing.result || '' : '');
  const resultField = `<div class="lbl" style="margin-top:12px">Your result</div>
      <input type="text" id="wod-result" placeholder="Time, rounds or score (add it later if you like)" aria-label="Your result" value="${esc(result)}"/>`;
  let html = `<div class="wod"><div class="wod-h"><h2>${esc(existing ? t("wod.edit") : t("wod.new"))}</h2>
      <button type="button" class="iconbtn" id="wod-cancel-edit" aria-label="${esc(t("common.cancel"))}">${ICONS.x}</button></div>
    <textarea id="wod-raw" rows="5" aria-label="Workout text" maxlength="${MAX_WOD_CHARS}" placeholder="Paste or type the workout, e.g.&#10;For time: 21-15-9&#10;Thrusters 42.5kg&#10;Pull-ups">${esc(raw)}</textarea>`;
  if(!draft) html += resultField;
  html += `<div class="btn-pair" style="margin-top:12px">
      <button type="button" class="btn ${draft ? "btn-ghost" : "btn-primary"}" id="wod-parse-btn" ${st.parsing?'disabled':''}>${st.parsing?'Reading...':draft ? 'Read it again' : 'Break it down'}</button>
      ${draft ? "" : `<button type="button" class="btn btn-ghost" id="wod-skip-btn">Save as typed</button>`}</div>
    <div id="wod-error" class="form-error" role="alert">${esc(st.error||'')}</div>`;
  if(draft){
    html += `<div style="margin-top:16px"><h2 class="disp" style="font-size:17px">${esc(draft.title)}</h2>
      ${formatLine(draft) ? `<div class="small muted">${esc(formatLine(draft))}</div>` : ""}<div style="margin-top:10px">`;
    (draft.movements||[]).forEach((m,i)=>{
      const wantsWeight = needsWeight(m.name);
      html += `<div class="wod-move" data-move="${i}">
        <div>${esc([m.scheme, m.name].filter(Boolean).join(" "))}${m.rx?` <span class="small muted">${esc(m.rx)}</span>`:''}</div>
        ${wantsWeight ? numInput('f-load', m.load ?? '', 'kg', `aria-label="${esc(m.name)} load kg"`) : `<div></div>`}
      </div>`;
    });
    html += `</div>${resultField}
      <button type="button" class="btn btn-primary" id="wod-save-btn" style="margin-top:12px">Save</button></div>`;
  }
  return html + `</div>`;
}

function savedWodCard(date, w){
  const inHistory = historyLogFor(date, w);
  let html = `<div class="wod"><div class="wod-h"><div><h2>${esc(w.title)}</h2>
      ${formatLine(w) ? `<div class="small muted">${esc(formatLine(w))}</div>` : ""}</div>
      <div class="flex-gap" style="gap:0;margin-right:-10px"><button type="button" class="iconbtn" id="wod-edit-btn" aria-label="Edit this WOD">${ICONS.pencil}</button>
      <button type="button" class="iconbtn" id="wod-clear-btn" aria-label="Delete this WOD">${ICONS.trash}</button></div></div>`;
  if((w.movements||[]).length){
    html += `<ul class="wod-moves">${w.movements.map(m=>{
      // The weight you used if you gave one, else the prescription as written.
      const load = m.load ? ` <span class="muted">@ ${esc(m.load)} kg</span>` : m.rx ? ` <span class="small muted">${esc(m.rx)}</span>` : '';
      return `<li>${esc([m.scheme, m.name].filter(Boolean).join(" "))}${load}</li>`;
    }).join("")}</ul>`;
  } else if(w.rawText) html += `<div class="wod-moves" style="white-space:pre-line">${esc(w.rawText)}</div>`;
  if(w.result && inHistory) html += `<p class="small good" style="margin-top:10px">${esc(t("wod.logged", { result: w.result }))}</p>`;
  else html += `<div class="field-row" style="margin-top:12px"><input type="text" class="inp" id="wod-quick-result" placeholder="Time, rounds or score" aria-label="Your result" value="${esc(w.result || "")}"/>
      <button type="button" class="btn btn-primary auto" id="wod-log-btn" style="min-height:48px">Log it</button></div>`;
  return html + `</div>`;
}

// The saved WOD's history entry, if it has one that still exists.
function historyLogFor(date, w){
  return findWodHistoryLog(STATE.logs, dayOfDate(date), w, d => isThisTrainingWeek(d, now()));
}

export function attachWodHandlers(){
  const day = STATE.selectedDay;
  const date = selectedDate();
  const st = wodUi(date);
  const parseBtn = document.getElementById('wod-parse-btn');
  const rawEl = document.getElementById('wod-raw');
  const resultEl = document.getElementById('wod-result');

  const openBtn = document.getElementById('wod-open-btn');
  if(openBtn) openBtn.onclick = () => { st.open = true; renderMain(); document.getElementById('wod-raw')?.focus(); };

  // Keep typing across re-renders.
  if(rawEl) rawEl.oninput = () => { st.raw = rawEl.value; };
  if(resultEl) resultEl.oninput = () => { st.result = resultEl.value; };
  document.querySelectorAll('.wod-move .f-load').forEach(inp => {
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
        cur.error = `${r.error} You can still save it as typed.`;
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
        const row = document.querySelector(`.wod-move[data-move="${i}"] .f-load`);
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

  // Log it: the result goes on the day and into the history together.
  const logBtn = document.getElementById('wod-log-btn'), quick = document.getElementById('wod-quick-result');
  if(logBtn) logBtn.onclick = () => {
    const w = STATE.dayWods[date];
    if(w) saveDayWod(date, { ...w, result: quick.value.trim() || t("card.result.done") });
  };
}

// Save the day's WOD. With a result it's done, so it goes into the history
// too: the day's copy is cleared on Sunday night, and a result that lived
// only there was lost (until 2.2 this took a second "Save to History" tap).
// If it was already in the history, that entry is updated in place rather
// than left stale or duplicated.
export function saveDayWod(date, wod){
  const prev = STATE.dayWods[date];
  const linked = historyLogFor(date, prev);
  const { savedToHistory, historyLogId, editing, ...clean } = wod;
  let next = { ...clean, savedAt: now().toISOString(), savedToHistory:false };
  if(linked && apply(LB.updateWodLog(book(), linked.id, next, ctx()))){
    next = { ...next, savedToHistory:true, historyLogId: linked.id };
  } else if(String(next.result || "").trim()){
    const { id, patch } = LB.logWod(book(), next, { ...ctx(), day: dayOfDate(date), date });
    if(apply(patch)) next = { ...next, savedToHistory:true, historyLogId: id };
  }
  persistDayWods({ ...STATE.dayWods, [date]: next });
  resetWodUi(date);
  renderMain();
}
