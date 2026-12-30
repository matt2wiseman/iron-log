// Program tab: "Your week" (docs/spec/ux.md §3.2-3.3). Seven day rows with
// fatigue chips; tap a row to see its exercises (with Swap), day notes and
// any warning you accepted; Move, then tap a day, to move or swap sessions.
// Every target shows what the move would do before you tap it
// (validateMove); blocked ones say why, warned ones ask first. Moves save
// the standing layout (a test week's moves are for that week only), and the
// undo stack is shared with plan changes while the Program tab stays open.
//
// Re-renders keep the row you touched where it was on screen, so the page
// never jumps.

import * as G from "../gen/index.js";
import { STATE, renderMain, activeKey, activeProgram, weekSettings, weekLayout, recommendedLayout, saveWeekLayout, resetWeekLayout,
         planSnapshot, restorePlan, weekPlan, position, thisWeekId, setDayNote } from "../state.js";
import { DAY_ORDER } from "../engine/dates.js";
import { cardFor, logForCard } from "../engine/logbook.js";
import { plannedDatesIn } from "./cards.js";
import { ICONS, esc } from "./html.js";
import { openSheet, snackbar, sheetIsOpen } from "./sheet.js";
import { renderDayNotes, attachDayNotes } from "./day-notes.js";
import { openSwapSheet, SWAP_ICON } from "./swap-sheet.js";
import { condSwappable } from "./swap-cond.js";
import { tp } from "./strings-program.js";
import * as M from "./program-model.js";

const svg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const IC = {
  move: svg(`<path d="M5 9l-3 3 3 3M9 5l3-3 3 3M15 19l-3 3-3-3M19 9l3 3-3 3M2 12h20M12 2v20"/>`),
  lock: svg(`<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>`),
  check: ICONS.check, alert: ICONS.alert, swap: SWAP_ICON,
};

// ---------------------------------------------------------------- editor state
// moving: { from, targets, testWeek } while a move is in progress.
// undo: [{ kind, before, after, label, warned }] newest last (this visit to the tab).
const ed = { moving: null, expanded: new Set(), undo: [], popArmed: false };

export const isMoving = () => !!ed.moving;

// Leaving the tab ends any move and forgets the undo stack (ux §3.3).
export function clearEditor(){
  ed.moving = null;
  ed.undo = [];
  ed.expanded.clear();
  document.body.classList.remove("prog-moving");
}
if(typeof document !== "undefined"){
  document.addEventListener("click", e => {
    const tab = e.target.closest && e.target.closest("[data-tab]");
    if(tab && tab.dataset.tab !== "program") clearEditor();
  }, true);
  document.addEventListener("keydown", e => {
    if(e.key === "Escape" && ed.moving && !sheetIsOpen()){ e.preventDefault(); cancelMove(); }
  });
  window.addEventListener("popstate", () => { if(ed.moving){ ed.popArmed = false; cancelMove({ fromPop: true }); } });
}

// Re-render the tab, keeping `anchor` (a selector) at the same place on screen.
export function rerender(anchor, focus){
  const el = anchor && document.querySelector(anchor);
  const top = el ? el.getBoundingClientRect().top : null;
  renderMain();
  const el2 = anchor && document.querySelector(anchor);
  if(el2 && top != null) window.scrollBy(0, el2.getBoundingClientRect().top - top);
  const f = focus && document.querySelector(focus);
  if(f) f.focus({ preventScroll: true });
}

// ---------------------------------------------------------------- undo
export function pushUndo(entry){ ed.undo.push(entry); if(ed.undo.length > 20) ed.undo.shift(); }
const lastUndo = () => ed.undo[ed.undo.length - 1] || null;

// Snackbar with Undo (and an optional second action, e.g. "Move notes too").
export function undoSnack(text, extra){
  snackbar(text, { label: tp("common.undo"), onClick: () => undoLast() });
  if(!extra) return;
  const el = document.getElementById("snackbar");
  if(!el) return;
  const b = document.createElement("button");
  b.className = "snack-a"; b.textContent = extra.label;
  b.onclick = () => extra.onClick();
  el.appendChild(b);
}

export function undoLast(){
  const u = ed.undo.pop();
  if(!u) return;
  restorePlan(M.revertChange(planSnapshot(), u.before, u.after));
  if(u.notes) for(const [day, text] of Object.entries(u.notes)) setDayNote(day, text);
  ed.moving = null;
  rerender(u.anchor || "#prog-week");
  if(ed.undo.length) undoSnack(tp("plan.change.undone")); else snackbar(tp("plan.change.undone"));
}

// ---------------------------------------------------------------- the week
// Everything the rows need, worked out once per render.
export function weekCtx(){
  const key = activeKey(), program = activeProgram(), week = thisWeekId();
  const s = weekSettings(week);
  const pos = position();
  const testWeek = !!pos && !pos.staggered && pos.weekType === "X";
  const layout = weekLayout(week).map(d => d.slice());
  const rec = recommendedLayout(week);
  const standing = G.dayLayoutFor({ ...STATE.programStates[key] }, s);      // without this week's own
  const weekOnly = testWeek && !M.layoutsEqual(layout, standing);
  const n = M.layoutDays(layout).length;
  const set = s.templateSet && s.templateSet !== "standard" ? s.templateSet : undefined;
  const template = G.templateForProgram(program, s.tier, n, set);
  const plans = weekPlan(week);
  const days = plans.map((d, i) => dayInfo(d, i, program));
  const opts = { program: key, tier: s.tier, templateSet: s.templateSet, days: n, testWeek };
  let accepted = [];
  try{ accepted = M.acceptedWarnings(G.checkLayout(layout, opts), G.checkLayout(rec, opts)); }catch{ accepted = []; }
  return { key, program, week, s, pos, testWeek, layout, rec, standing, weekOnly, n, template, plans, days, accepted,
    custom: !M.layoutsEqual(testWeek ? standing : layout, rec) };
}

function dayInfo(d, i, program){
  const tags = d.sessions.flatMap(x => [...(x.tags || [])]);
  // A course's first weeks are light dumbbells: the session's "Heavy legs" chip isn't true yet.
  const learning = program.course && !d.sessions.some(x => x.parts.some(p => p.kind === "lift"));
  const chips = learning ? [] : M.chipLabels(G.dayFatigueChips(tags), G.defaultData().rules);
  let parts = 0, logged = 0, loggedTest = false;
  for(const x of d.sessions) for(const p of x.parts){
    if(p.kind === "note") continue;
    parts++;
    if(logForCard(STATE.logs, cardFor(d, x, p), { weekOf: G.weekIdAt, plannedDates: d.weekId ? plannedDatesIn(d.weekId) : null })){ logged++; if(p.isTest) loggedTest = true; }
  }
  return { i, name: DAY_ORDER[i], short: M.WD_SHORT[i].toUpperCase(), date: d.date, rest: !d.sessions.length,
    title: d.sessions.map(x => x.label).join(" + "), chips, done: parts > 0 && logged === parts, loggedTest, plan: d };
}

const chipHtml = chips => chips.length ? `<span class="tags">${chips.map(c => `<span class="tag">${esc(c)}</span>`).join("")}</span>` : "";
const warnDays = ctx => new Set(ctx.accepted.flatMap(i => i.days || []));

// A plan change waiting for Monday: the rows below are still this week's, so
// say when the new week starts.
const weekShape = s => JSON.stringify([s.tier, s.daysPerWeek, s.preferredWeekdays, s.templateSet]);
function pendingLine(){
  const next = G.addWeeks(thisWeekId(), 1);
  return weekShape(weekSettings()) === weekShape(weekSettings(next)) ? "" : `<p class="small lh prog-pending">${esc(tp("prog.pending", { date: M.fmtDateKey(next) }))}</p>`;
}

export function renderWeek(ctx){
  const m = ed.moving;
  const wd = warnDays(ctx);
  let h = `<section id="prog-week" class="prog-week" aria-labelledby="prog-week-t">
    <div class="prog-sec-h"><h2 class="lbl" id="prog-week-t">${esc(tp("prog.week.title"))}</h2>
      ${ctx.custom ? `<span class="chip">${esc(tp("prog.week.custom"))}</span>` : ""}
      ${ctx.weekOnly ? `<span class="chip info">${esc(tp("prog.day.testWeekOnly"))}</span>` : ""}</div>
    ${pendingLine()}<div class="week">`;
  ctx.days.forEach(d => { h += m ? moveRow(ctx, d, m) : dayRow(ctx, d, wd.has(d.i)); });
  h += `</div>`;
  const resetOn = ctx.weekOnly || ctx.custom;
  h += `<div class="${m ? "dim" : ""}" ${m ? "inert" : ""}>
      <p class="xs muted2 lh prog-hint">${esc(tp("prog.week.hint"))}</p>
      <button class="linkbtn prog-reset" ${resetOn ? "" : "disabled"}>${esc(tp(resetOn ? "reset.link" : "reset.disabled"))}</button>
    </div></section>`;
  if(m){
    const src = ctx.days[m.from];
    h += `<div class="movebar dock" role="status" aria-live="polite">
      <span class="mb-ic">${IC.move}</span>
      <span class="txt">${m.testWeek ? esc(tp("move.bar.test")) : esc(tp("move.bar")).replace("{session}", `<b>${esc(src.title)}</b>`)}</span>
      <button class="btn btn-ghost auto mb-cancel">${esc(tp("move.cancel"))}</button>
    </div>`;
  }
  return h;
}

function dayRow(ctx, d, warned){
  const open = ed.expanded.has(d.i);
  const icons = `${warned ? `<span class="di warn" role="img" aria-label="${esc(tp("prog.day.warned"))}">${IC.alert}</span>` : ""}${d.done ? `<span class="di good" role="img" aria-label="${esc(tp("prog.day.logged"))}">${IC.check}</span>` : ""}`;
  const canMove = !d.rest && !(ctx.testWeek && d.loggedTest);
  let h = `<div class="dayrow-wrap ${open ? "open" : ""}" id="prog-day-${d.i}">
    <div class="dayrow ${d.rest ? "rest" : ""}">
      <button class="dr-main" data-expand="${d.i}" aria-expanded="${open}" aria-controls="prog-dayx-${d.i}">
        <span class="d">${esc(d.short)}</span>
        <span class="dr-body"><span class="ttl">${esc(d.rest ? tp("prog.day.rest") : d.title)}</span>${chipHtml(d.chips)}</span>
        <span class="dr-icons">${icons}</span>
      </button>
      ${canMove ? `<button class="btn btn-ghost auto dr-move" data-move="${d.i}" aria-label="${esc(`${tp("prog.day.move")} ${d.name}: ${d.title}`)}">${IC.move}<span>${esc(tp("prog.day.move"))}</span></button>`
        : !d.rest ? `<span class="dr-done xs muted2">${esc(tp("prog.day.done"))}</span>` : ""}
    </div>`;
  if(open) h += `<div class="dr-x" id="prog-dayx-${d.i}">${expanded(ctx, d)}</div>`;
  return h + `</div>`;
}

// The expanded day: exercises with Swap, day notes, accepted warnings.
function expanded(ctx, d){
  let h = "";
  if(d.rest) h += `<p class="xs muted2">${esc(tp("prog.day.empty"))}</p>`;
  const multi = d.plan.sessions.length > 1;
  const bouts = new Set(d.plan.sessions.map(x => x.boutVisit));
  d.plan.sessions.forEach((x, si) => {
    if(multi) h += `<div class="lbl dr-sess">${bouts.size > 1 ? esc(x.boutVisit === 1 ? tp("prog.day.am") : tp("prog.day.pm")) + " · " : ""}${esc(x.label)}</div>`;
    x.parts.forEach((p, pi) => {
      const rx = (p.prescription && p.prescription.text) || "";
      if(p.kind === "note"){ if(rx) h += `<p class="xs muted2 dr-note">${esc(rx)}</p>`; return; }
      const swappable = ((p.kind === "lift" || p.kind === "accessory") && !!p.exercise) || condSwappable(p);
      const from = p.swapped && p.swapped.from ? (p.swapped.all || [p.swapped]).map(a => G.exerciseName(G.defaultData().library, a.from)).join(", ") : null;
      h += `<div class="dr-ex">
        <div class="dr-ex-t"><div class="small dr-ex-n">${esc(p.name)}</div>
          ${from ? `<div class="xs"><span class="chip swap">${esc(tp("prog.day.swapped"))}</span> <span class="muted2">${esc(tp("prog.day.for", { original: from }))}</span></div>` : ""}
          ${rx ? `<div class="xs muted2 tab-num">${esc(rx)}</div>` : ""}</div>
        ${swappable ? `<button class="btn btn-ghost auto dr-swap" data-swap="${d.i}:${si}:${pi}" aria-label="${esc(`${tp("prog.day.swap")} ${p.name}`)}">${IC.swap}<span>${esc(tp("prog.day.swap"))}</span></button>` : ""}
      </div>`;
    });
  });
  h += renderDayNotes(d.name, "program", !d.rest);
  const mine = ctx.accepted.filter(i => (i.days || []).includes(d.i));
  if(mine.length){
    const u = lastUndo();
    h += `<div class="dr-warns"><div class="lbl">${esc(tp("prog.day.accepted"))}</div>`;
    mine.forEach(i => {
      const w = M.issueWords(i, { program: ctx.program, template: ctx.template });
      const undoable = u && u.kind === "move" && (u.warned || []).includes(issueKey(i));
      h += `<div class="dr-warn"><span class="di warn">${IC.alert}</span><div><div class="xs">${esc(w.long)}</div>
        ${undoable ? `<button class="linkbtn link-accent dr-undo">${esc(tp("move.undoThis"))}</button>` : ""}</div></div>`;
    });
    h += `</div>`;
  }
  return h;
}
const issueKey = i => `${i.ruleId}|${(i.days || []).join(",")}`;

// A row while moving: the source, or a target showing what tapping it does.
function moveRow(ctx, d, m){
  if(d.i === m.from){
    return `<div class="dayrow src" id="prog-day-${d.i}" aria-current="true">
      <span class="d">${esc(d.short)}</span>
      <span class="dr-body"><span class="ttl">${esc(d.title)}</span>${chipHtml(d.chips)}</span>
      <span class="act">${IC.move}${esc(tp("move.source"))}</span>
    </div>`;
  }
  const t = m.view[d.i];
  const icon = t.state === "block" ? IC.lock : t.state === "warn" ? IC.alert : d.rest ? IC.check : IC.swap;
  const label = `${d.name}, ${d.rest ? tp("prog.day.rest") : d.title}. ${t.state === "block" ? t.line : t.state === "warn" ? `${t.line} ${t.label}.` : `${t.label}.`}`;
  return `<button class="dayrow ${t.state} ${d.rest ? "rest" : ""}" id="prog-day-${d.i}" data-target="${d.i}" ${t.state === "block" ? `aria-disabled="true"` : ""} aria-label="${esc(label)}">
    <span class="d">${esc(d.short)}</span>
    <span class="dr-body"><span class="ttl">${esc(d.rest ? tp("prog.day.rest") : d.title)}</span>${chipHtml(d.chips)}</span>
    <span class="act">${icon}${esc(t.label)}</span>
    ${t.line ? `<span class="why">${esc(t.line)}</span>` : ""}
  </button>`;
}

// ---------------------------------------------------------------- moving
function startMove(ctx, from){
  const r = G.validateMove(ctx.layout, { day: from }, { program: ctx.key, tier: ctx.s.tier, templateSet: ctx.s.templateSet, days: ctx.n });
  const view = {};
  for(const t of r.targets){
    const d = ctx.days[t.day];
    let v = M.targetView(t, { testWeek: ctx.testWeek, program: ctx.program, template: ctx.template, sourceTitle: ctx.days[from].title, targetTitle: d.title });
    if(ctx.testWeek && d.loggedTest){
      const short = tp("move.loggedTest", { weekday: d.name });
      v = { state: "block", label: tp("move.blocked.label"), line: tp("move.blocked.prefix", { short }), issues: [{ short, long: short }] };
    }
    view[t.day] = { ...v, target: t };
  }
  ed.moving = { from, view, testWeek: ctx.testWeek };
  try{ history.pushState({ ironLogMove: true }, ""); ed.popArmed = true; }catch{ ed.popArmed = false; }
  rerender(`#prog-day-${from}`, `#prog-day-${from}`);
}

export function cancelMove({ fromPop = false } = {}){
  if(!ed.moving) return;
  const from = ed.moving.from;
  ed.moving = null;
  leaveHistory(fromPop);
  rerender(`#prog-day-${from}`, `[data-move="${from}"]`);
}
function leaveHistory(fromPop){
  if(!fromPop && ed.popArmed){ ed.popArmed = false; try{ if(history.state && history.state.ironLogMove) history.back(); }catch{} }
  ed.popArmed = false;
}

function tapTarget(ctx, day){
  const m = ed.moving;
  if(!m) return;
  const v = m.view[day];
  if(!v) return;
  if(v.state === "block"){
    snackbar(tp("move.blocked.toast", { long: v.issues.map(i => i.long).join(" ") }));
    return;
  }
  if(v.state === "warn"){
    openSheet({ title: tp("move.warn.title"),
      body: `<div class="prog-warnlist">${v.issues.map(i => `<p class="small">${esc(i.long)}</p>`).join("")}</div>`,
      actions: [{ label: tp("move.warn.confirm"), kind: "primary", onClick: () => { commitMove(ctx, day); } },
                { label: tp("common.cancel"), kind: "ghost" }] });
    return;
  }
  commitMove(ctx, day);
}

function commitMove(ctx, day){
  const m = ed.moving;
  if(!m) return;
  const v = m.view[day], t = v.target;
  const src = ctx.days[m.from], dst = ctx.days[day];
  const before = planSnapshot();
  saveWeekLayout(t.layout, { weekId: m.testWeek ? ctx.week : null });
  const after = planSnapshot();
  // Accepted warnings, as they'll read in the new layout (for "Undo this move").
  const warned = (t.warned || []).map(issueKey);
  ed.moving = null;
  leaveHistory(false);
  const notes = STATE.dayNotes[src.name] || "";
  const entry = { kind: "move", before, after, warned, anchor: `#prog-day-${day}` };
  pushUndo(entry);
  rerender(`#prog-day-${m.from}`, `#prog-day-${day} .dr-main`);
  const text = m.testWeek ? tp("move.thisWeekOnly", { session: src.title, weekday: dst.name })
    : t.action === "move" ? tp("move.done", { session: src.title, weekday: dst.name })
    : tp("move.swapped", { a: src.title, b: dst.title });
  undoSnack(text, notes.trim() ? { label: tp("move.notesToo"), onClick: () => moveNotes(entry, src.name, dst.name, t.action) } : null);
}

// "Move notes too": the source day's notes go with the session (swapped on a swap).
function moveNotes(entry, from, to, action){
  const a = STATE.dayNotes[from] || "", b = STATE.dayNotes[to] || "";
  entry.notes = { [from]: a, [to]: b };
  setDayNote(to, a);
  setDayNote(from, action === "move" ? "" : b);
  rerender(`#prog-day-${DAY_ORDER.indexOf(to)}`);
  undoSnack(tp("move.notesMoved"));
}

// ---------------------------------------------------------------- reset
function openReset(ctx){
  const days = M.dayListShort(M.layoutDays(ctx.rec));
  openSheet({ title: tp("reset.title"), body: `<p class="small lh">${esc(tp("reset.body", { n: ctx.n, days }))}</p>`,
    actions: [{ label: tp("reset.confirm"), kind: "primary", onClick: () => {
      const before = planSnapshot();
      resetWeekLayout({ weekId: ctx.weekOnly ? ctx.week : null });
      if(ctx.weekOnly && ctx.custom) resetWeekLayout();
      pushUndo({ kind: "reset", before, after: planSnapshot() });
      rerender("#prog-week");
      undoSnack(tp("reset.done"));
    } }, { label: tp("common.cancel"), kind: "ghost" }] });
}

// ---------------------------------------------------------------- handlers
export function attachWeek(ctx){
  document.body.classList.toggle("prog-moving", !!ed.moving);
  attachDayNotes();
  const root = document.getElementById("prog-week");
  if(!root) return;
  root.querySelectorAll("[data-expand]").forEach(b => {
    b.onclick = () => {
      const i = Number(b.dataset.expand);
      if(ed.expanded.has(i)) ed.expanded.delete(i); else ed.expanded.add(i);
      rerender(`#prog-day-${i}`, `[data-expand="${i}"]`);
    };
  });
  root.querySelectorAll("[data-move]").forEach(b => { b.onclick = () => startMove(ctx, Number(b.dataset.move)); });
  root.querySelectorAll("[data-target]").forEach(b => { b.onclick = () => tapTarget(ctx, Number(b.dataset.target)); });
  root.querySelectorAll("[data-swap]").forEach(b => {
    b.onclick = () => {
      const [di, si, pi] = b.dataset.swap.split(":").map(Number);
      const d = ctx.days[di], x = d.plan.sessions[si], p = x && x.parts[pi];
      if(p) openSwapSheet({ exercise: p.exercise, slotId: p.slotId, planDate: d.date, origin: "program" });
    };
  });
  root.querySelectorAll(".dr-undo").forEach(b => { b.onclick = () => undoLast(); });
  const reset = root.querySelector(".prog-reset");
  if(reset) reset.onclick = () => openReset(ctx);
  const cancel = document.querySelector(".movebar .mb-cancel");
  if(cancel){ cancel.onclick = () => cancelMove(); }
}
