// App entry: renders the shell and tab bar, routes tabs, boots state, and
// keeps the app usable when something goes wrong (render errors stay inside
// the tab; failed saves show a persistent banner).

import { STATE, hooks, loadState, autoBackup, markSeen, rollover, activeProgram } from "./state.js";
import { store } from "./store.js";
import { ACCENT, ICONS, esc, iconSpan } from "./ui/html.js";
import { renderToday, attachTodayHandlers } from "./ui/today.js";
import { renderProgram, attachProgramHandlers } from "./ui/program.js";
import { renderLifts, attachLiftsHandlers } from "./ui/lifts.js";
import { renderLog, attachLogHandlers } from "./ui/log.js";
import { downloadExport } from "./ui/data-card.js";

function render(){
  const root = document.getElementById('app');
  if(!STATE.loaded){
    root.innerHTML = `<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;color:#8B8F96;font-size:13px;text-transform:uppercase;letter-spacing:0.1em;">Loading...</div>`;
    return;
  }
  root.innerHTML = `
    <div id="save-banner" class="save-banner" role="alert" ${store.saveFailing ? "" : "hidden"}>
      <strong>Your data isn't saving.</strong> This browser's storage is full or blocked, so anything you log now will be lost when the app closes. Export a backup from Lifts &rarr; Data.
    </div>
    <header class="hdr"><div class="wrap">
      <div class="row">${iconSpan('flame',20,ACCENT)}<h1 class="disp">Iron Log</h1></div>
      <p id="hdr-program">${esc(programName())}</p>
    </div></header>
    <main><div class="wrap" id="main-content"></div></main>
    <nav class="tabbar"><div class="row">
      ${tabBtn('today','calendar','Today')}
      ${tabBtn('program','chevron','Program')}
      ${tabBtn('lifts','dumbbell','Lifts')}
      ${tabBtn('log','notebook','Log')}
    </div></nav>
  `;
  // Wire the tab bar before rendering the tab, so a tab that fails to render
  // can never take navigation down with it.
  document.querySelectorAll('[data-tab]').forEach(btn=>{
    btn.onclick = () => { STATE.tab = btn.dataset.tab; render(); };
  });
  renderMain();
}

function tabBtn(id,icon,label){
  return `<button data-tab="${id}" class="${STATE.tab===id?'active':''}">${ICONS[icon]}<span>${label}</span></button>`;
}

const TABS = {
  today: [renderToday, attachTodayHandlers],
  program: [renderProgram, attachProgramHandlers],
  lifts: [renderLifts, attachLiftsHandlers],
  log: [renderLog, attachLogHandlers],
};

function errorCard(where, err){
  return `<div class="card warn error-card">
    <div class="disp" style="font-size:16px;font-weight:600">Something went wrong</div>
    <div class="small muted" style="margin-top:4px">${esc(where)} couldn't be shown. Your data is safe - the other tabs still work.</div>
    <div class="xsmall muted" style="margin-top:6px">${esc(err && err.message ? err.message : String(err))}</div>
    <button class="btn btn-ghost error-export-btn" style="margin-top:10px">Export backup</button>
  </div>`;
}

// Header subtitle: the active program's name.
function programName(){
  try{ return activeProgram().name; }catch{ return ""; }
}

function renderMain(){
  const el = document.getElementById('main-content');
  if(!el) return;
  rollover();
  const sub = document.getElementById('hdr-program');
  if(sub) sub.textContent = programName();
  const t = TABS[STATE.tab] || TABS.today;
  try{
    el.innerHTML = t[0]();
    t[1]();
  }catch(err){
    console.error("Iron Log: render failed", err);
    el.innerHTML = errorCard("This tab", err);
    el.querySelector('.error-export-btn').onclick = () => downloadExport();
  }
}

hooks.render = render;
hooks.renderMain = renderMain;

// Persistent banner while any key fails to save.
store.subscribe(ev => {
  if(ev.type !== "saveError" && ev.type !== "recovered") return;
  const b = document.getElementById('save-banner');
  if(b) b.hidden = !store.saveFailing;
});

// Errors thrown by event handlers: log them and show a small notice rather
// than failing silently.
function showToast(msg){
  let t = document.getElementById('toast');
  if(!t){ t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; document.body.appendChild(t); }
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => { t.hidden = true; }, 5000);
}
window.addEventListener('error', e => showToast(`Something went wrong: ${e.message || 'unknown error'}`));
window.addEventListener('unhandledrejection', e => showToast(`Something went wrong: ${(e.reason && e.reason.message) || e.reason || 'unknown error'}`));

async function boot(){
  render();
  try{
    await loadState();
  }catch(err){
    // Repair should make this unreachable; if not, still show the app shell.
    console.error("Iron Log: startup failed", err);
    STATE.loaded = true;
    render();
    const el = document.getElementById('main-content');
    if(el){ el.innerHTML = errorCard("Your data", err); el.querySelector('.error-export-btn').onclick = () => downloadExport(); }
    return;
  }
  markSeen();
  render();
  autoBackup();
}

// Coming back to the app after midnight (or after Sunday 23:00) refreshes it.
function checkRollover(){
  if(STATE.loaded && rollover()) render();
}
document.addEventListener('visibilitychange', () => { if(document.visibilityState === 'visible') checkRollover(); });
window.addEventListener('focus', checkRollover);

boot();
