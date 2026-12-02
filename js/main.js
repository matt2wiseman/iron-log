// App entry: renders the shell and tab bar, routes tabs, and boots state.

import { STATE, hooks, loadState } from "./state.js";
import { ACCENT, ICONS, iconSpan } from "./ui/html.js";
import { renderToday, attachTodayHandlers } from "./ui/today.js";
import { renderProgram, attachProgramHandlers } from "./ui/program.js";
import { renderLifts, attachLiftsHandlers } from "./ui/lifts.js";
import { renderLog, attachLogHandlers } from "./ui/log.js";

function render(){
  const root = document.getElementById('app');
  if(!STATE.loaded){
    root.innerHTML = `<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;color:#8B8F96;font-size:13px;text-transform:uppercase;letter-spacing:0.1em;">Loading...</div>`;
    return;
  }
  root.innerHTML = `
    <header class="hdr"><div class="wrap">
      <div class="row">${iconSpan('flame',20,ACCENT)}<h1 class="disp">Iron Log</h1></div>
      <p>Hyrox strength &amp; conditioning</p>
    </div></header>
    <main><div class="wrap" id="main-content"></div></main>
    <nav class="tabbar"><div class="row">
      ${tabBtn('today','calendar','Today')}
      ${tabBtn('program','chevron','Program')}
      ${tabBtn('lifts','dumbbell','Lifts')}
      ${tabBtn('log','notebook','Log')}
    </div></nav>
  `;
  renderMain();
  document.querySelectorAll('[data-tab]').forEach(btn=>{
    btn.onclick = () => { STATE.tab = btn.dataset.tab; render(); };
  });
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

function renderMain(){
  const el = document.getElementById('main-content');
  const t = TABS[STATE.tab];
  if(t){ el.innerHTML = t[0](); t[1](); }
}

hooks.render = render;
hooks.renderMain = renderMain;

async function boot(){
  render();
  await loadState();
  render();
}

boot();
