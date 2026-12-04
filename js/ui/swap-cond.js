// Swap sheet for a movement inside a conditioning or run part (ux §4.3, and
// the owner's "substitute exercises for similar ones ... for ALL exercises").
// A Hyrox station lists only its alternatives, in order, each with what it
// needs; other movements list the library's substitutions. The engine
// rewrites the plan text and converts the amount (js/gen/cond-swap.js); the
// part's slot, and so its logs, never change.
//
// openCondSwapSheet(found, { planDate, origin, movement })
//   found     findSlot() result: { day, session, part, raw }
//   movement  the movement id to open on (default: the first swapped one, else the first)

import * as G from "../gen/index.js";
import { STATE, now, renderMain, activeKey, activeState, settingsFor, weekPlan, engineProfile,
         persistProgramStates, persistSetTicks } from "../state.js";
import { DAY_ORDER } from "../engine/dates.js";
import { openSheet, closeSheet, snackbar } from "./sheet.js";
import { esc } from "./html.js";
import { ts } from "./strings-setup.js";
import { engineEquipment, gearWord } from "./onboarding-gym.js";

const LIB = () => G.defaultData().library;
const nameOf = id => (LIB().byId[id] || {}).name || id;
const SHORT = i => DAY_ORDER[i].slice(0, 3);
const weekdayName = c => DAY_ORDER[G.weekdayOf(c.planDate)];
const needWord = id => (id === "hill" ? "a hill" : gearWord(id));
// Off your feet, for the Hybrid key-run notice.
const ON_FEET = new Set(["run", "treadmill-run", "hill-sprint"]);

const movementsOf = part => (part.prescription && part.prescription.movements) || [];
export const condSwappable = part => !!part && (part.kind === "conditioning" || part.kind === "run") && !part.isTest && movementsOf(part).length > 0;

const mvOf = c => c.movements.find(m => m.id === c.mv) || c.movements[0];
const scopesFor = c => (c.origin === "program" ? ["program", "session"] : ["program", "session", "today"]);
const keyFor = (c, scope) => scope === "program" ? G.condSwapKey(c.mv) : G.condSwapKey(c.mv, "session", c.session.sessionKey, c.part.partId);

function scopeLabel(c, scope){
  if(scope === "today") return ts("swap.scope.today");
  if(scope === "session") return ts("swap.scope.weekday", { weekday: weekdayName(c) });
  return ts("swap.scope.everywhere");
}

// Weekdays this week where the movement is planned (for "Everywhere").
function daysWith(c){
  const out = new Set();
  for(const d of weekPlan(G.weekIdAt(c.planDate))) for(const x of d.sessions) for(const p of x.parts)
    if(movementsOf(p).some(m => m.id === c.mv)) out.add(G.weekdayOf(d.date));
  return [...out].sort((a, b) => a - b);
}
function scopeSentence(c){
  const original = nameOf(c.mv);
  if(c.scope === "today") return ts("swap.scope.today.desc", { original });
  if(c.scope === "session") return ts("swap.scope.weekday.desc", { original, weekday: weekdayName(c) });
  const days = daysWith(c).map(SHORT).join(", ") || SHORT(G.weekdayOf(c.planDate));
  return ts("swap.scope.everywhere.desc", { original, days });
}

// The sheet's title: a Hyrox station names its race standard (ux §4.3).
function title(c){
  const original = mvOf(c).name;
  if(activeKey() === "hyrox"){
    const standard = G.raceStandard(c.mv, (settingsFor().hyrox || {}).division || null);
    if(standard) return ts("swap.title.hyrox", { station: original, standard });
  }
  return ts("swap.title", { exercise: original });
}

// Notices (warn, never block; ux §4.2).
function notices(c){
  const out = [];
  const s = settingsFor();
  const race = s.hyrox && s.hyrox.raceDate;
  if(activeKey() === "hyrox" && race && c.mv !== "run"){
    const days = Math.round((Date.parse(`${String(race).slice(0, 10)}T12:00:00Z`) - Date.parse(`${c.planDate}T12:00:00Z`)) / 864e5);
    const n = Math.ceil(days / 7);
    if(days > 0 && n <= 4) out.push({ kind: "warn", text: ts("swap.warn.hyroxRace", { n, station: mvOf(c).name }) });
  }
  if(activeKey() === "hybrid" && c.mv === "run" && c.choice && !ON_FEET.has(c.choice)){
    let n = 1;
    for(const d of weekPlan(G.weekIdAt(c.planDate))) for(const x of d.sessions) for(const p of x.parts){
      if(p.kind !== "run" || p.isTest || (d.date === c.planDate && p.slotId === c.part.slotId)) continue;
      if(p.swapped && !ON_FEET.has(p.exercise)) n++;
    }
    const g = STATE.profile.runGoal || {};
    const distance = g.distanceM === 21097.5 ? "half marathon" : g.distanceM === 42195 ? "marathon" : g.distanceM ? `${g.distanceM / 1000}k` : "race";
    if(n >= 2) out.push({ kind: "warn", text: ts("swap.warn.hybridRuns", { n, distance }) });
  }
  return out;
}

function rowsFor(c){
  const gym = engineEquipment(STATE.profile);
  const { rows } = G.movementCandidates(c.mv, { program: activeKey(), gym, qty: mvOf(c).qty });
  const current = mvOf(c).to || c.mv;
  const all = rows.filter(r => r.id !== current);
  const ok = r => !r.missing.length;
  return { visible: c.gymOnly ? all.filter(ok) : all, hidden: c.gymOnly ? all.filter(r => !ok(r)) : [] };
}

// What the session will say with this swap (the engine's own rewrite).
function preview(c, id){
  const st = activeState();
  const rec = record(c, id, "preview");
  const swaps = [...(st.swaps || []).filter(s => !sameTarget(s, rec)), rec];
  const day = G.sessionsForDate({ ...st, swaps }, engineProfile(), null, STATE.logs, c.planDate, { dayNotes: STATE.dayNotes });
  for(const x of day.sessions) for(const p of x.parts) if(p.slotId === c.part.slotId) return p.prescription && p.prescription.text;
  return "";
}

function candRow(c, r, dim){
  const on = c.choice === r.id;
  const needs = r.needs.length ? ts("swap.needs", { gear: r.needs.map(needWord).join(", ") })
    : r.missing.length ? ts("swap.needs", { gear: r.missing.map(needWord).join(", ") }) : "";
  // The converted amount, when it differs from the plan's ("2.5 km", "20 cal", "10 + 10").
  const q = mvOf(c).qty, changed = r.amount && q && (r.amount.n !== q.n || r.amount.unit !== q.unit);
  const amount = !changed ? "" : mvOf(c).id === "burpee-broad-jump" && r.id === "burpee" ? `${r.amount.n} + ${r.amount.n}` : r.amountText;
  const text = on ? preview(c, r.id) : "";
  return `<div class="cand ${on ? "on" : ""} ${dim ? "dim" : ""}" role="radio" aria-checked="${on}" tabindex="0" data-cand="${esc(r.id)}">
    <span class="radio" aria-hidden="true"></span>
    <div style="min-width:0">
      <div class="nm">${esc(r.name)}${amount ? `<span class="eq">${esc(amount)}</span>` : ""}</div>
      ${needs && !r.noEquipment ? `<div class="${dim ? "why" : "rs"}">${esc(needs)}</div>` : ""}
      ${r.note ? `<div class="rs">${esc(r.note)}</div>` : ""}
      ${r.noEquipment ? `<div class="badges"><span class="badge new">${esc(ts("swap.badge.noEquip"))}</span></div>` : ""}
      ${text ? `<div class="estbox">${esc(ts("swap.cond.preview", { text }))}</div>` : ""}
    </div>
  </div>`;
}

function bodyHtml(c){
  const mv = mvOf(c);
  let h = `<div class="swap-ctx">${esc(`${c.session.label} · ${weekdayName(c)} · ${c.part.name}`)}</div>`;
  if(c.movements.length > 1){
    h += `<div class="lbl">${esc(ts("swap.cond.which"))}</div>
      <div class="fchips swap-chips" role="radiogroup" aria-label="${esc(ts("swap.cond.which"))}" style="margin-top:6px">
      ${c.movements.map(m => `<button class="fchip ${m.id === c.mv ? "on" : ""}" role="radio" aria-checked="${m.id === c.mv}" data-mv="${esc(m.id)}">${esc(m.to ? `${nameOf(m.to)} (${m.name})` : m.name)}</button>`).join("")}
    </div>`;
  }
  if(mv.to){
    h += `<div class="swap-current"><div class="small lh">${esc(ts("swap.current", { substitute: nameOf(mv.to), original: mv.name }))}</div>
      <button class="btn btn-ghost swap-revert" style="margin-top:8px">${esc(ts("swap.revert", { original: mv.name }))}</button></div>`;
  }
  for(const n of notices(c)) h += `<div class="swap-notice ${n.kind}" role="note">${esc(n.text)}</div>`;
  const scopes = scopesFor(c);
  h += `<div class="seg swap-seg" role="radiogroup" aria-label="${esc(ts("swap.scope.label"))}" style="grid-template-columns:repeat(${scopes.length},1fr)">
    ${scopes.map(s => `<button role="radio" aria-checked="${c.scope === s}" class="${c.scope === s ? "on" : ""}" data-scope="${s}">${esc(scopeLabel(c, s))}</button>`).join("")}</div>`;
  h += `<div class="swap-scope-desc">${esc(scopeSentence(c))}</div>`;
  h += `<div class="fchips swap-chips" role="group" aria-label="Filters">
    <button class="fchip ${c.gymOnly ? "on" : ""}" data-gym aria-pressed="${c.gymOnly}">${esc(ts("swap.filter.gym"))}</button></div>`;
  const { visible, hidden } = rowsFor(c);
  h += `<div class="cands" role="radiogroup" aria-label="Exercises">${visible.map(r => candRow(c, r, false)).join("")}`;
  if(!visible.length && !c.showAll) h += `<div class="swap-empty small muted">${esc(ts("swap.empty.none"))}</div>`;
  if(c.showAll) h += hidden.map(r => candRow(c, r, true)).join("");
  h += `</div>`;
  if(hidden.length && !c.showAll)
    h += `<div class="swap-hidden xsmall muted">${esc(ts("swap.cond.hidden", { n: hidden.length }))} <button class="linkbtn link-accent" data-show-all>Show all</button></div>`;
  return h;
}

// ---------- Applying, undoing and switching back ----------

const sameTarget = (a, b) => a.scope === b.scope && a.key === b.key && (a.sessionKey || null) === (b.sessionKey || null) && (a.date || null) === (b.date || null);

function record(c, exercise, id){
  return { id, scope: c.scope, key: keyFor(c, c.scope), ...(c.scope !== "program" ? { sessionKey: c.session.sessionKey } : {}),
    ...(c.scope === "today" ? { date: c.planDate } : {}), from: c.mv, exercise, origin: "user", at: now().toISOString() };
}

function writeActive(fn){
  const key = activeKey();
  persistProgramStates({ ...STATE.programStates, [key]: fn(activeState()) });
}
// The card's typed result was for the old movement.
function clearCard(cardKey){
  if(STATE.drafts) delete STATE.drafts[cardKey];
  if(STATE.setTicks && STATE.setTicks[cardKey]){ const t = { ...STATE.setTicks }; delete t[cardKey]; persistSetTicks(t); }
}

function apply(c){
  if(!c.choice) return;
  const rec = record(c, c.choice, `sw-${Date.now().toString(36)}`);
  const replaced = (activeState().swaps || []).filter(s => sameTarget(s, rec));
  writeActive(st => ({ ...st, swaps: [...(st.swaps || []).filter(s => !sameTarget(s, rec)), rec] }));
  clearCard(c.cardKey);
  closeSheet();
  renderMain();
  const original = mvOf(c).name, substitute = nameOf(c.choice);
  const msg = c.scope === "today" ? ts("swap.done.today", { original, substitute })
    : c.scope === "session" ? ts("swap.done.weekday", { original, substitute, weekday: weekdayName(c) })
    : ts("swap.done.everywhere", { original, substitute });
  snackbar(msg, { label: "Undo", onClick: () => {
    writeActive(st => ({ ...st, swaps: [...(st.swaps || []).filter(s => s.id !== rec.id), ...replaced] }));
    clearCard(c.cardKey);
    renderMain();
  } });
}

function revert(c){
  const mv = mvOf(c);
  const sw = (activeState().swaps || []).find(s => s.id === mv.swapId);
  if(!sw) return;
  writeActive(st => ({ ...st, swaps: (st.swaps || []).filter(s => s.id !== sw.id) }));
  clearCard(c.cardKey);
  closeSheet();
  renderMain();
  snackbar(ts("swap.reverted", { original: mv.name }), { label: "Undo", onClick: () => {
    writeActive(st => ({ ...st, swaps: [...(st.swaps || []), sw] }));
    clearCard(c.cardKey);
    renderMain();
  } });
}

// ---------- The sheet ----------

export function openCondSwapSheet(found, { planDate, origin = "today", movement = null } = {}){
  const { part, session, raw } = found;
  if(!condSwappable(part)) return null;
  const movements = movementsOf(part);
  const first = movements.find(m => m.id === movement) || movements.find(m => m.to) || movements[0];
  const c = { origin: origin === "program" ? "program" : "today", planDate, part, session, raw, movements, mv: first.id,
    cardKey: `${planDate}|${part.slotId}`, choice: null, scope: "program", gymOnly: true, showAll: false };
  const resetScope = () => { const m = mvOf(c); c.scope = m.scope && m.scope !== "today" && scopesFor(c).includes(m.scope) ? m.scope : "program"; };
  resetScope();
  const root = openSheet({ title: title(c), body: "", className: "swap-sheet",
    actions: [{ label: ts("swap.confirm.disabled"), kind: "primary", onClick: () => { apply(c); return false; } }] });
  const sheet = root.querySelector(".sheet"), body = root.querySelector(".sheet-b"), foot = root.querySelector(".sheet-f");
  const head = root.querySelector("#sheet-title");
  const cons = document.createElement("div");
  cons.className = "swap-cons";
  sheet.insertBefore(cons, foot);
  const primary = foot.querySelector("[data-sheet-action]");

  const draw = (focusSel) => {
    const top = body.scrollTop;
    if(head) head.textContent = title(c);
    body.innerHTML = bodyHtml(c);
    body.scrollTop = top;
    primary.disabled = !c.choice;
    primary.textContent = c.choice ? ts("swap.confirm", { name: nameOf(c.choice) }) : ts("swap.confirm.disabled");
    cons.textContent = c.choice ? scopeSentence(c) : "";
    cons.hidden = !cons.textContent;
    wire();
    if(focusSel){ const el = body.querySelector(focusSel); if(el) el.focus({ preventScroll: true }); }
  };
  const wire = () => {
    body.querySelectorAll("[data-mv]").forEach(b => { b.onclick = () => { c.mv = b.dataset.mv; c.choice = null; c.showAll = false; resetScope(); draw(`[data-mv="${c.mv}"]`); }; });
    body.querySelectorAll("[data-scope]").forEach(b => { b.onclick = () => { c.scope = b.dataset.scope; draw(`[data-scope="${c.scope}"]`); }; });
    const gymChip = body.querySelector("[data-gym]");
    if(gymChip) gymChip.onclick = () => { c.gymOnly = !c.gymOnly; draw("[data-gym]"); };
    const all = body.querySelector("[data-show-all]");
    if(all) all.onclick = () => { c.showAll = true; draw(); };
    body.querySelectorAll("[data-cand]").forEach(row => {
      const pick = () => { c.choice = c.choice === row.dataset.cand ? null : row.dataset.cand; draw(`[data-cand="${row.dataset.cand}"]`); };
      row.onclick = pick;
      row.onkeydown = e => { if(e.key === "Enter" || e.key === " "){ e.preventDefault(); pick(); } };
    });
    const rv = body.querySelector(".swap-revert");
    if(rv) rv.onclick = () => revert(c);
  };
  draw();
  return root;
}
