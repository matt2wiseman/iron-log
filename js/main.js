// App entry: renders the shell and tab bar, routes tabs, boots state, and
// keeps the app usable when something goes wrong (render errors stay inside
// the tab; failed saves show a persistent banner).

import { STATE, hooks, loadState, autoBackup, markSeen, rollover, activeProgram, now, syncFromOtherTab } from "./state.js";
import { store } from "./store.js";
import { ACCENT, ICONS, esc, iconSpan } from "./ui/html.js";
import { renderToday, attachTodayHandlers } from "./ui/today.js";
import { renderProgram, attachProgramHandlers } from "./ui/program.js";
import { renderLifts, attachLiftsHandlers } from "./ui/lifts.js";
import { renderLog, attachLogHandlers } from "./ui/log.js";
import { renderSettings, attachSettingsHandlers } from "./ui/settings.js";
import { downloadExport, clearDataMessage, refreshSaveStatus } from "./ui/data-card.js";
import { t } from "./ui/strings.js";
import { snackbar, closeSheet } from "./ui/sheet.js";
import { setupScreen } from "./ui/onboarding.js";

function render(){
  const root = document.getElementById('app');
  if(!STATE.loaded){
    root.innerHTML = `<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;color:#8B8F96;font-size:13px;text-transform:uppercase;letter-spacing:0.1em;">Loading...</div>`;
    return;
  }
  // Onboarding and the upgrade screen are full screen, with no tab bar.
  if(!STATE.bootError && setupScreen(root)) return;
  root.innerHTML = `
    <header class="hdr"><div class="wrap">
      <div class="row">${iconSpan('flame',20,ACCENT)}<h1 class="disp">Iron Log</h1></div>
      <p id="hdr-program">${esc(programName())}</p>
    </div></header>
    <main><div class="wrap">${saveBanner()}<div id="main-content"></div></div></main>
    <nav class="tabbar" aria-label="Tabs"><div class="row">
      ${tabBtn('today','calendar')}
      ${tabBtn('program','chevron')}
      ${tabBtn('lifts','dumbbell')}
      ${tabBtn('log','notebook')}
      ${tabBtn('settings','gear')}
    </div></nav>
  `;
  // Wire the tab bar before rendering the tab, so a tab that fails to render
  // can never take navigation down with it.
  document.querySelectorAll('[data-tab]').forEach(btn=>{
    btn.onclick = () => {
      if(STATE.tab !== btn.dataset.tab){ STATE.settingsOpen = null; clearDataMessage(); }
      STATE.tab = btn.dataset.tab;
      closeSheet();
      render();
      window.scrollTo(0, 0);
    };
  });
  wireSaveBanner();
  renderMain();
}

function tabBtn(id,icon){
  const on = STATE.tab===id;
  return `<button data-tab="${id}" class="${on?'active':''}" ${on?'aria-current="page"':''}>${ICONS[icon]}<span>${esc(t('tab.'+id))}</span></button>`;
}

// Save failure: shown at the top of every tab until a save succeeds.
function saveBanner(){
  return `<div id="save-banner" class="banner warn" role="alert" ${store.saveFailing ? "" : "hidden"}>
    <div class="banner-row">${iconSpan('alert',18,'var(--warn)')}
      <span><b class="warnc">${esc(t('save.fail.title'))}</b> ${esc(t('save.fail.body'))}</span></div>
    <div class="acts">
      <button class="btn btn-primary" id="save-download">${ICONS.download}<span>${esc(t('save.fail.download'))}</span></button>
      <button class="btn btn-ghost auto" id="save-retry">${esc(t('save.fail.retry'))}</button>
    </div>
  </div>`;
}
function wireSaveBanner(){
  const d = document.getElementById('save-download');
  if(d) d.onclick = () => downloadExport();
  const r = document.getElementById('save-retry');
  if(r) r.onclick = () => { store.retry(); };
}

const TABS = {
  today: [renderToday, attachTodayHandlers],
  program: [renderProgram, attachProgramHandlers],
  lifts: [renderLifts, attachLiftsHandlers],
  log: [renderLog, attachLogHandlers],
  settings: [renderSettings, attachSettingsHandlers],
};

function errorCard(where, err){
  return `<div class="card warn error-card">
    <div class="disp" style="font-size:16px;font-weight:600">Something went wrong</div>
    <div class="small muted" style="margin-top:4px">${esc(where)} couldn't be shown. Your data is safe - the other tabs still work.</div>
    <div class="xsmall muted" style="margin-top:6px">${esc(err && err.message ? err.message : String(err))}</div>
    <button class="btn btn-ghost error-export-btn" style="margin-top:10px">${esc(t('save.fail.download'))}</button>
  </div>`;
}

// Startup failed, so there is no data for the tabs to show.
//   upgrade-failed: the old data couldn't be upgraded. Nothing was written -
//   the old keys are as they were and a backup was taken first - so the
//   download is that old data, exactly as stored.
function renderBootError(el, err){
  document.querySelectorAll('[data-tab]').forEach(b => { b.disabled = true; });
  if(err && err.code === "upgrade-failed"){
    el.innerHTML = upgradeFailedCard();
    el.querySelector('.error-export-btn').onclick = () => downloadExport(store.exportOld(now()));
    return;
  }
  el.innerHTML = errorCard("Your data", err);
  el.querySelector('.error-export-btn').onclick = () => downloadExport();
}

function upgradeFailedCard(){
  return `<div class="card warn error-card" role="alert">
    <div class="disp" style="font-size:16px;font-weight:600">${esc(t('upg.failed.title'))}</div>
    <div class="small muted" style="margin-top:4px">${esc(t('upg.failed'))}</div>
    <button class="btn btn-primary error-export-btn" style="margin-top:10px">${ICONS.download}<span>${esc(t('save.fail.download'))}</span></button>
  </div>`;
}

// Header subtitle: the active program's name.
function programName(){
  try{ return activeProgram().name; }catch{ return ""; }
}

function renderMain(){
  const el = document.getElementById('main-content');
  if(!el) return;
  if(STATE.bootError){ renderBootError(el, STATE.bootError); return; }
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

// Persistent banner while any key fails to save; a snackbar once it recovers.
store.subscribe(ev => {
  if(ev.type !== "saveError" && ev.type !== "recovered") return;
  const b = document.getElementById('save-banner');
  const wasShown = b && !b.hidden;
  if(b) b.hidden = !store.saveFailing;
  if(ev.type === "recovered" && wasShown && !store.saveFailing) snackbar(t('save.recovered'));
  refreshSaveStatus();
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
    STATE.bootError = err;
    render();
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

// Another tab saved. Take its data so this tab never writes stale data back
// over it (the last write used to win). While a save is failing this tab
// keeps its own unsaved data. A field being typed in keeps its focus: the
// data is current at once, and the screen catches up on the next render.
window.addEventListener('storage', e => {
  if(!STATE.loaded || STATE.bootError || store.saveFailing) return;
  if(e.key !== null && !/^ironlog:(v2:|archive:)/.test(e.key)) return;
  syncFromOtherTab();
  const a = document.activeElement;
  if(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && document.visibilityState === 'visible') return;
  render();
});
window.addEventListener('focus', checkRollover);

boot();
