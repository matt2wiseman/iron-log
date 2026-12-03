// Settings > Data: save status, download a backup, restore from a file, and
// the automatic backups (7 daily plus the last 3 safety backups). Restoring
// always goes through the summary sheet, and the current data is backed up
// first so it can be undone.

import * as G from "../gen/index.js";
import { STATE, now, reloadFromStore, render, planPositionOf } from "../state.js";
import { programDef } from "../programs.js";
import { store, parseImport } from "../store.js";
import { ICONS, esc, relTime, fmtWhen, fmtDay } from "./html.js";
import { t, opts } from "./strings.js";
import { openSheet, snackbar } from "./sheet.js";

const SAFETY_REASON = { "before-upgrade": "upgrade", "before-import": "import", "before-restore": "restore", "before-repair": "repair" };
const VISIBLE_DAILY = 4;
let showAllDaily = false;
let dataMessage = null;   // { text, bad } shown under the buttons until the next render of another tab

// "1 session", not "1 sessions".
const one = (text, n) => n === 1 ? text.replace(/\b1 sessions\b/, "1 session") : text;

function saveStatus(){
  const failing = store.saveFailing;
  const saved = store.lastSavedAt;
  return `<i style="background:${failing ? "var(--warn)" : "var(--good)"}"></i>
      <span class="${failing ? "warnc" : ""}">${esc(failing ? t("set.data.bad") : t("set.data.ok", { relative: saved ? relTime(saved, now()) : "just now" }))}</span>`;
}
// Update the status line in place (no re-render, so nothing typed is lost).
export function refreshSaveStatus(){
  const el = document.getElementById("save-status");
  if(el) el.innerHTML = saveStatus();
}

export function renderDataGroup(){
  const repairs = store.repairs || [];
  return `<div class="card data-card" id="data-card">
    <div class="stat" id="save-status" role="status">${saveStatus()}</div>
    ${repairs.length ? `<div class="small warnc lh" style="margin-top:10px">${esc(t("set.data.repaired", { n: repairs.length }))}</div>` : ""}
    <div class="btn-pair" style="margin-top:12px">
      <button class="btn btn-ghost" id="export-btn">${ICONS.download}<span>${esc(t("set.data.download"))}</span></button>
      <button class="btn btn-ghost" id="import-btn">${ICONS.upload}<span>${esc(t("set.data.restore"))}</span></button>
    </div>
    <input type="file" id="import-file" accept="application/json,.json" hidden/>
    <div class="small lh ${dataMessage && dataMessage.bad ? "warnc" : "muted2"}" id="data-msg" role="alert" style="margin-top:8px">${esc(dataMessage ? dataMessage.text : "")}</div>
    <div class="xs muted2 lh" style="margin-top:4px">${esc(t("set.data.includes"))}</div>
    <div class="bak-head">
      <div class="lbl" style="margin:0">${esc(t("bak.title"))}</div>
      <div class="xs muted2">${esc(t("bak.help"))}</div>
    </div>
    <div id="backup-list" class="small muted2" aria-live="polite"></div>
  </div>`;
}

// ---------- Download ----------
// Phones with a share sheet for files (iOS) get the share sheet, so the file
// can go to Files or iCloud; everything else downloads it.
// `payload` defaults to the current data; the upgrade-failure screen passes
// store.exportOld() so the download holds the untouched old data.
export async function downloadExport(payload = null){
  const { filename, json } = payload || store.exportData(now());
  const coarse = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
  if(coarse && typeof File === "function" && navigator.canShare && navigator.share){
    try{
      const file = new File([json], filename, { type: "application/json" });
      if(navigator.canShare({ files: [file] })){
        await navigator.share({ files: [file], title: filename });
        return filename;
      }
    }catch(e){
      if(e && e.name === "AbortError") return filename;   // the user closed the share sheet
    }
  }
  const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return filename;
}

// ---------- Restore (file or automatic backup) ----------
// A session is one day's training: every log on the same date counts once.
function sessionCount(logs){
  if(!Array.isArray(logs)) return 0;
  const days = new Set();
  for(const l of logs){
    const d = new Date(l && l.date);
    days.add(isNaN(d) ? `?${l && l.id}` : `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`);
  }
  return days.size;
}
// Counts for the restore summary. Schema 2 derives PRs and maxes from the
// logs and the active program's events; schema 1 (an old backup) stored them.
function counts(data){
  const arr = k => Array.isArray(data && data[k]) ? data[k].length : 0;
  if(data && data.programStates){
    let prs = arr("legacyPrs"), maxes = 0;
    try{
      const logs = Array.isArray(data.logs) ? data.logs : [];
      prs += G.personalRecords(logs).length;
      const key = data.profile.activeProgram;
      maxes = Object.keys(G.trainingMaxes(data.programStates[key], logs, G.planDateKey(now()), { ctxFor: G.tmCtxFor(programDef(key)) })).length;
    }catch{}
    return { logs: sessionCount(data.logs), prs, journal: arr("journal"), maxes };
  }
  const maxes = data && data.oneRMs && typeof data.oneRMs === "object" ? Object.values(data.oneRMs).filter(v => v > 0).length : 0;
  return { logs: sessionCount(data && data.logs), prs: arr("prs"), journal: arr("journal"), maxes };
}

// Typed but unlogged values on Today, or ticked sets not yet logged.
function hasUnsavedSets(){
  if(Object.keys(STATE.drafts || {}).length) return true;
  return Object.values(STATE.setTicks || {}).some(a => Array.isArray(a) && a.some(Boolean));
}

function summaryTable(fileData, fileSavedAt){
  const phone = store.snapshot().data;
  const at = now();
  const f = counts(fileData), p = counts(phone);
  const [rSaved, rProgram, rLogs, rPrs, rJournal, rMaxes] = opts("imp.rows");
  const savedText = fileSavedAt ? `${fmtDay(fileSavedAt, at)}, ${new Date(fileSavedAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}` : "No date";
  const rows = [
    [rSaved, savedText, "Now"],
    [rProgram, planPositionOf(fileData, at), planPositionOf(phone, at)],
    [rLogs, f.logs, p.logs], [rPrs, f.prs, p.prs], [rJournal, f.journal, p.journal], [rMaxes, f.maxes, p.maxes],
  ];
  return `<div class="cmp" role="table" aria-label="${esc(t("imp.title"))}">
    <div class="cmp-row cmp-head" role="row"><span role="columnheader"></span><span role="columnheader">${esc(t("imp.col.file"))}</span><span role="columnheader">${esc(t("imp.col.phone"))}</span></div>
    ${rows.map(([k, a, b]) => `<div class="cmp-row" role="row"><span role="rowheader">${esc(k)}</span><span class="tab-num" role="cell">${esc(a)}</span><span class="tab-num" role="cell">${esc(b)}</span></div>`).join("")}
  </div>`;
}

export function confirmRestore(fileData, { savedAt, reason }){
  const body = `${summaryTable(fileData, savedAt)}
    <p class="small lh" style="margin:14px 0 0">${esc(t("imp.body"))}</p>
    ${hasUnsavedSets() ? `<p class="small lh warnc" style="margin:10px 0 0">${esc(t("imp.unsaved"))}</p>` : ""}`;
  openSheet({
    title: t("imp.title"), body,
    actions: [
      { label: t("common.cancel"), kind: "ghost" },
      { label: t("imp.confirm"), kind: "danger", onClick: () => replaceWith(fileData, reason) },
    ],
  });
}

async function replaceWith(data, reason){
  const before = store.snapshot();
  if(store.backups) await store.backups.add(before, reason, now());
  await store.replaceAll(data, { now: now() });
  reloadFromStore();
  dataMessage = null;
  render();
  snackbar(one(t("imp.done", { n: counts(data).logs }), counts(data).logs), { label: t("common.undo"), onClick: async () => {
    if(store.backups) await store.backups.add(store.snapshot(), "before-restore", now());
    await store.replaceAll(before.data, { now: now() });
    reloadFromStore();
    render();
    snackbar(t("common.undone"));
  }});
}

// ---------- Automatic backups ----------
async function paintBackups(){
  const el = document.getElementById("backup-list");
  if(!el) return;
  const all = store.backups ? await store.backups.list() : [];
  const daily = all.filter(b => b.reason === "auto");
  const safety = all.filter(b => b.reason !== "auto");
  const shownDaily = showAllDaily ? daily : daily.slice(0, VISIBLE_DAILY);
  // Each row names the plan position at the time of the backup, which needs its data.
  const recs = new Map();
  await Promise.all([...shownDaily, ...safety].map(async b => { recs.set(b.id, store.backups ? await store.backups.get(b.id) : null); }));
  if(!document.body.contains(el)) return;
  if(!all.length){ el.innerHTML = `<div style="padding:10px 0 2px">${esc(t("bak.empty"))}</div>`; return; }
  const at = now();
  const row = (b, title) => {
    const rec = recs.get(b.id);
    const n = rec ? sessionCount(rec.data && rec.data.logs) : ((b.summary && b.summary.logs) || 0);
    const position = rec ? planPositionOf(rec.data, new Date(b.createdAt)) : "-";
    return `<div class="li bak-row">
      <div><div class="small">${esc(title)}</div><div class="sub2 tab-num">${esc(one(`${n} sessions · ${position}`, n))}</div></div>
      <button class="btn btn-ghost auto restore-btn" data-backup="${esc(b.id)}">${ICONS.refresh}<span>${esc(t("bak.restore"))}</span></button>
    </div>`;
  };
  let html = shownDaily.map(b => row(b, fmtWhen(b.createdAt, at))).join("");
  if(!showAllDaily && daily.length > VISIBLE_DAILY){
    html += `<button class="linkbtn" id="bak-more">${esc(t("common.showMore", { n: daily.length - VISIBLE_DAILY }))}</button>`;
  }
  html += safety.map(b => row(b, t("bak.safety", { reason: SAFETY_REASON[b.reason] || "restore", date: fmtDay(b.createdAt, at) }))).join("");
  el.innerHTML = html;
  const more = document.getElementById("bak-more");
  if(more) more.onclick = () => { showAllDaily = true; paintBackups(); };
  el.querySelectorAll(".restore-btn").forEach(btn => {
    btn.onclick = async () => {
      const rec = store.backups ? await store.backups.get(btn.dataset.backup) : null;
      const parsed = rec ? parseImport(JSON.stringify({ app: "iron-log", schemaVersion: rec.schemaVersion || 0, data: rec.data }), { now: now() }) : { ok: false, code: "invalid" };
      if(!parsed.ok){ say(t(parsed.code === "newer" ? "imp.newer" : "imp.invalid"), true); return; }
      confirmRestore(parsed.data, { savedAt: rec.createdAt, reason: "before-restore" });
    };
  });
}

function say(text, bad){
  dataMessage = { text, bad };
  const el = document.getElementById("data-msg");
  if(el){ el.textContent = text; el.className = `small lh ${bad ? "warnc" : "muted2"}`; }
}

export function attachDataGroup(){
  const exp = document.getElementById("export-btn");
  if(exp) exp.onclick = () => { say("", false); downloadExport(); };
  const file = document.getElementById("import-file");
  const imp = document.getElementById("import-btn");
  if(imp && file){
    imp.onclick = () => { file.value = ""; file.click(); };
    file.onchange = async () => {
      const f = file.files && file.files[0];
      if(!f) return;
      let text;
      try{ text = await f.text(); }catch{ say(t("imp.invalid"), true); return; }
      const res = parseImport(text, { now: now() });
      if(!res.ok){ say(t(res.code === "newer" ? "imp.newer" : "imp.invalid"), true); return; }
      say("", false);
      confirmRestore(res.data, { savedAt: res.exportedAt, reason: "before-import" });
    };
  }
  paintBackups();
}

// Leaving Settings clears an old import error.
export function clearDataMessage(){ dataMessage = null; }
