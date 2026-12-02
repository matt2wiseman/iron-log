// "Data" card: export, import and restore from automatic backups.
// Shown at the bottom of the Lifts tab for now; self-contained so it can move
// to a Settings screen later.

import { store, parseImport } from "../store.js";
import { now, reloadFromStore, render } from "../state.js";
import { esc } from "./html.js";

const REASON = { auto:"Daily", "before-import":"Before import", "before-restore":"Before restore", "before-repair":"Before repair" };

function summaryText(s){
  const range = s.from ? (s.from === s.to ? `on ${s.from}` : `from ${s.from} to ${s.to}`) : "no dates";
  return `${s.logs} log${s.logs === 1 ? "" : "s"}, ${s.prs} PR${s.prs === 1 ? "" : "s"}, ${range}`;
}

export function renderDataCard(){
  const repairs = store.repairs || [];
  return `<div class="card" id="data-card" style="margin-top:24px">
    <div class="disp" style="font-size:17px;font-weight:600;text-transform:uppercase">Data</div>
    <p class="xsmall muted" style="margin:4px 0 10px;line-height:1.45">Everything is stored in this browser only. Export a backup file now and then - a daily backup of the last 7 days is also kept on this device.</p>
    ${repairs.length ? `<div class="xsmall accent" style="margin-bottom:8px">Fixed ${repairs.length} damaged stored value${repairs.length === 1 ? "" : "s"} when the app loaded (details in the browser console).</div>` : ""}
    <div class="flex-gap">
      <button class="btn btn-ghost" id="export-btn" style="flex:1">Export backup</button>
      <button class="btn btn-ghost" id="import-btn" style="flex:1">Import backup</button>
    </div>
    <input type="file" id="import-file" accept="application/json,.json" style="display:none"/>
    <div class="xsmall" id="data-msg" style="margin-top:8px"></div>
    <div class="lbl" style="margin-top:12px">Restore backup</div>
    <div id="backup-list" class="xsmall muted">Loading...</div>
  </div>`;
}

function say(msg, good){
  const el = document.getElementById("data-msg");
  if(el){ el.textContent = msg; el.className = "xsmall " + (good ? "good" : "accent"); }
}

export function downloadExport(){
  const { filename, json } = store.exportData(now());
  const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return filename;
}

async function replaceWith(data, reason){
  if(store.backups) await store.backups.add(store.snapshot(), reason, now());
  await store.replaceAll(data);
  reloadFromStore();
  render();
}

async function paintBackups(){
  const el = document.getElementById("backup-list");
  if(!el) return;
  const all = store.backups ? await store.backups.list() : [];
  // Daily backups first, then the safety backups (before import/restore/repair).
  const list = [...all.filter(b => b.reason === "auto"), ...all.filter(b => b.reason !== "auto")];
  if(!document.body.contains(el)) return;
  if(!list.length){ el.textContent = "No backups on this device yet."; return; }
  el.innerHTML = list.map(b => `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 0;border-top:1px solid #26292E">
      <div><div style="color:#d6d3d1">${esc(new Date(b.createdAt).toLocaleString(undefined, { month:"short", day:"numeric", hour:"2-digit", minute:"2-digit" }))} - ${esc(REASON[b.reason] || b.reason)}</div>
        <div class="muted">${esc(summaryText(b.summary || {}))}</div></div>
      <button class="linkbtn restore-btn" data-backup="${esc(b.id)}">Restore</button></div>`).join("");
  el.querySelectorAll(".restore-btn").forEach(btn => {
    btn.onclick = async () => {
      const rec = store.backups ? await store.backups.get(btn.dataset.backup) : null;
      if(!rec){ say("That backup couldn't be read."); return; }
      if(!confirm(`Restore the backup from ${new Date(rec.createdAt).toLocaleString()}?\n\n${summaryText(rec.summary || {})}.\n\nThis replaces all current data. Your current data is backed up first.`)) return;
      const parsed = parseImport(JSON.stringify({ app:"iron-log", schemaVersion: rec.schemaVersion || 0, data: rec.data }));
      if(!parsed.ok){ say(parsed.error); return; }
      await replaceWith(parsed.data, "before-restore");
      say("Backup restored.", true);
    };
  });
}

export function attachDataCard(){
  const exp = document.getElementById("export-btn");
  if(exp) exp.onclick = () => { const f = downloadExport(); say(`Saved ${f}.`, true); };
  const file = document.getElementById("import-file");
  const imp = document.getElementById("import-btn");
  if(imp && file){
    imp.onclick = () => { file.value = ""; file.click(); };
    file.onchange = async () => {
      const f = file.files && file.files[0];
      if(!f) return;
      let text;
      try{ text = await f.text(); }catch{ say("Couldn't read that file."); return; }
      const res = parseImport(text);
      if(!res.ok){ say(res.error); return; }
      const msg = `Import ${f.name}?\n\n${summaryText(res.summary)}.`
        + (res.repairs.length ? `\n${res.repairs.length} damaged value(s) in the file will be fixed or skipped.` : "")
        + `\n\nThis replaces all data in this browser. A backup of your current data is saved first.`;
      if(!confirm(msg)) return;
      await replaceWith(res.data, "before-import");
      say(`Imported ${summaryText(res.summary)}.`, true);
    };
  }
  paintBackups();
}
