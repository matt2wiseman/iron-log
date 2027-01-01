// Swap sheet (docs/spec/ux.md §4): pick a substitute for one planned
// exercise, choose where it applies, see the estimated starting weight, and
// apply it through the engine (swapCandidates / resolveSwap).
//
// openSwapSheet({ exercise, slotId, planDate, origin })
//   exercise  LIB id currently done in the slot (the substitute if swapped)
//   slotId    `${program}:${sessionKey}:${partId}` (a ":test" suffix is fine)
//   planDate  "YYYY-MM-DD" the slot is planned on (Today's card date; for the
//             Program tab, any date in the current week the session falls on)
//   origin    "today" | "program" (scope choices differ, ux §4.2 / §3.4)
//   movement  for a conditioning or run part, the movement to open on
//             (those parts get their own sheet: swap-cond.js, ux §4.3)
//
// A swap is a record in the active program state's `swaps` (engine.md §a.2).
// A ratio estimate for the substitute is a tmSet seed marked with the swap's
// id, so Undo takes both back. Logs are never touched.

import * as G from "../gen/index.js";
import { STATE, now, renderMain, activeKey, activeState, activeProgram, settingsFor, dayPlan, weekPlan, maxes, position,
         persistProgramStates, persistSetTicks } from "../state.js";
import { DAY_ORDER } from "../engine/dates.js";
import { openSheet, closeSheet, snackbar } from "./sheet.js";
import { esc, fmtDate } from "./html.js";
import { ts } from "./strings-setup.js";
import { engineEquipment, missingGear } from "./onboarding-gym.js";
import { openCondSwapSheet } from "./swap-cond.js";

export const SWAP_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3 4 7l4 4M4 7h16M16 21l4-4-4-4M20 17H4"/></svg>`;

const LIB = () => G.defaultData().library;
const nameOf = id => G.exerciseName(LIB(), id);
const baseSlot = id => String(id || "").replace(/:test$/, "");
const SHORT = i => DAY_ORDER[i].slice(0, 3);
const LEVELS = ["beginner", "intermediate", "advanced", "elite"];
const levelName = l => ts(`level.${l}`);
const FOCUS = [["strength", "Strength"], ["hypertrophy", "Muscle size"], ["power", "Power"], ["joint-friendly", "Easy on joints"], ["home-gym", "Home gym"]];
const EQUIP_WORD = { barbell: "barbell", dumbbell: "dumbbells", kettlebell: "kettlebell", machine: "machine", cable: "cable",
  band: "band", sled: "sled", erg: "erg", "medicine-ball": "med ball", sandbag: "sandbag" };

// The planned part a slot stands for on a date, with its program definition.
export function findSlot(slotId, planDate){
  const day = dayPlan(planDate);
  for(const x of day.sessions) for(const p of x.parts){
    if(baseSlot(p.slotId) !== baseSlot(slotId)) continue;
    const prog = activeProgram();
    const def = prog.sessions[x.sessionKey] || prog.sessions[String(x.sessionKey).replace(/~\d+$/, "")];
    const raw = (def && def.parts.find(q => q.id === p.partId)) || { kind: p.kind, lift: p.lift, id: p.partId };
    return { day, session: x, part: p, raw };
  }
  return null;
}

// Swap key for a scope (engine.md §h.1).
function keyFor(c, scope){
  if(c.part.kind === "lift") return G.swapKey(c.raw, "program");
  return G.swapKey(c.raw, scope === "program" ? "program" : "session", c.session.sessionKey);
}

// Weekdays this week where a swap with this key and scope would apply.
function daysFor(c, scope){
  if(scope === "today") return [G.weekdayOf(c.planDate)];
  const key = keyFor(c, scope), prog = activeProgram(), out = new Set();
  for(const d of weekPlan(G.weekIdAt(c.planDate))) for(const x of d.sessions){
    if(scope === "session" && x.sessionKey !== c.session.sessionKey) continue;
    for(const p of x.parts){
      const def = prog.sessions[x.sessionKey];
      const raw = def && def.parts.find(q => q.id === p.partId);
      if(raw && (raw.kind === "lift" || raw.kind === "accessory") && G.swapKey(raw, scope === "program" ? "program" : "session", x.sessionKey) === key) out.add(d.weekday);
    }
  }
  return [...out].sort((a, b) => a - b);
}

// The last day of the block the plan date is in, or null (no block).
function blockEnd(c){
  const pos = position(c.planDate);
  const lp = pos && pos.staggered && c.part.lift ? pos.perLift && pos.perLift[c.part.lift] : pos;
  if(!lp || lp.weekIndex == null || !lp.blockWeeks) return null;
  return G.addDays(G.weekIdAt(c.planDate), (lp.blockWeeks - lp.weekIndex) * 7 - 1);
}

function scopesFor(c){
  if(c.part.kind === "lift") return c.origin === "program" ? ["program"] : ["program", "today"];
  return c.origin === "program" ? ["program", "session"] : ["program", "session", "today"];
}
const weekdayName = c => DAY_ORDER[G.weekdayOf(c.planDate)];
function scopeLabel(c, scope){
  if(scope === "today") return ts("swap.scope.today");
  if(scope === "session") return ts("swap.scope.weekday", { weekday: weekdayName(c) });
  return ts(c.part.kind === "lift" ? "swap.scope.block" : "swap.scope.everywhere");
}
function scopeSentence(c, scope){
  const original = nameOf(c.def);
  if(scope === "today") return ts("swap.scope.today.desc", { original });
  if(scope === "session") return ts("swap.scope.weekday.desc", { original, weekday: weekdayName(c) });
  const days = daysFor(c, scope).map(SHORT).join(", ") || SHORT(G.weekdayOf(c.planDate));
  if(c.part.kind === "lift"){
    const end = blockEnd(c);
    return end ? ts("swap.scope.block.desc", { original, days, date: fmtDate(end) }) : ts("swap.scope.block.descOpen", { original, days });
  }
  return ts("swap.scope.everywhere.desc", { original, days });
}

// Badges for a candidate row: at most two (ux §4.2 table).
function badges(r, ex){
  const out = [];
  const rir = r.loadMode === "rir" || ex.loadMode === "rir";
  if(r.estimate && r.estimate.kind === "ownMax") out.push(`<span class="badge good">${esc(ts("swap.badge.ownMax", { kg: r.estimate.kg }))}</span>`);
  else if(!rir && r.estimate && r.estimate.kind === "ratio") out.push(`<span class="badge warn">${esc(ts("swap.badge.estimate", { kg: r.estimate.kg }))}</span>`);
  else if(rir || (r.estimate && r.estimate.kind === "find")) out.push(`<span class="badge new">${esc(ts("swap.badge.new"))}</span>`);
  const noGear = (ex.equipment || []).every(x => x === "bodyweight") && !(ex.gear || []).length;
  if(noGear) out.push(`<span class="badge new">${esc(ts("swap.badge.noEquip"))}</span>`);
  if(r.patternDiffers) out.push(`<span class="badge diff">${esc(ts("swap.badge.diffMove"))}</span>`);
  return out.slice(0, 2).join("");
}

function hiddenWhy(r, ex, level, gym){
  if(r.hidden && r.hidden.reason === "level"){
    const below = LEVELS.indexOf(level) < LEVELS.indexOf(ex.tierMin);
    return below ? ts("swap.tierHidden", { level: levelName(ex.tierMin) }) : ts("swap.tierHidden.below", { level: levelName(ex.tierMax) });
  }
  if(r.hidden && r.hidden.reason === "equipment") return ts("swap.needs", { gear: missingGear(ex, gym).join(", ") || "more equipment" });
  return "";
}

// What the selected row's first session will look like (ux §4.4).
function estimateText(c, id){
  const r = G.resolveSwap({ program: activeKey(), lift: c.part.lift, kind: c.part.kind, defaultExercise: c.def }, id, activeState(),
    { tms: c.tms, bodyweightKg: STATE.profile.bodyweightKg ?? null });
  const ex = LIB().byId[id] || {};
  const e = r.estimate || {};
  let text;
  if(e.kind === "ownMax") text = ts("swap.est.ownMax", { substitute: ex.name, kg: e.kg });
  else if(r.loadMode === "bodyweight") text = ts("swap.est.bodyweightOnly");
  else if(e.kind === "ratio" && r.loadMode === "tm") text = ts("swap.est.ratio", { substitute: ex.name, kg: e.kg, original: nameOf(e.fromId), y: c.tms[e.fromId] ? c.tms[e.fromId].kg : "" });
  else text = ts("swap.est.find");
  return { text, resolved: r };
}

// Program-rule notices for the chosen substitute (warn, never block).
function notices(c, id){
  if(!id) return [];
  const out = [];
  const lib = LIB(), ex = lib.byId[id] || {}, orig = lib.byId[c.def] || {};
  const original = orig.name || c.def, substitute = ex.name || id;
  const program = activeKey(), level = c.level;
  const { resolved } = estimateText(c, id);
  const max = c.tms[c.def] ? c.tms[c.def].kg : "-";
  if((resolved.warnings || []).some(w => w.code === "competitionLift")) out.push({ kind: "warn", text: ts("swap.warn.pl", { original, substitute, max }) });
  else if(program === "powerlifting" && (lib.programRules?.powerlifting?.allowedWithinFamily?.[c.def] || []).includes(id))
    out.push({ kind: "info", text: ts("swap.note.plFamily", { original, substitute }) });
  if(program === "hybrid" && orig.pattern === "olympic-clean" && ex.pattern !== "olympic-clean") out.push({ kind: "info", text: ts("swap.note.hybridClean", { substitute }) });
  if((program === "crossfit" || program === "crossfitClass") && ["advanced", "elite"].includes(level) && /^olympic-/.test(orig.pattern || "") && ex.pattern !== orig.pattern)
    out.push({ kind: "info", text: ts("swap.note.cfOly", { family: (lib.patternById[orig.pattern]?.name || "lift").toLowerCase() }) });
  if(program === "strength" && orig.pattern && ex.pattern !== orig.pattern)
    out.push({ kind: "info", text: ts("swap.note.shPattern", { original, substitute, pattern: (lib.patternById[orig.pattern]?.name || orig.pattern).toLowerCase() }) });
  if(c.part.isTest && c.testMode === "substitute") out.push({ kind: "info", text: ts("swap.note.testWeek", { original, substitute }) });
  return out;
}

// The next step down in a progression, when filters leave nothing.
function stepDown(def){
  for(const p of Object.values(LIB().progressions || {})){
    const i = (p.steps || []).findIndex(s => s.id === def);
    if(i > 0) return p.steps[i - 1].id;
  }
  return null;
}

function rowsFor(c){
  const gym = c.gymOnly ? engineEquipment(STATE.profile) : null;
  const res = G.swapCandidates({ program: activeKey(), lift: c.part.lift, kind: c.part.kind, defaultExercise: c.def },
    { level: c.level, gym, focus: c.focus, scope: c.scope, tms: c.tms });
  const lib = LIB();
  const rows = res.rows.filter(r => r.id !== c.current);
  const focusOk = r => !c.focus || ((lib.byId[r.id] || {}).focus || []).includes(c.focus);
  const visible = rows.filter(r => !r.hidden);
  const blocked = rows.filter(r => r.hidden && r.hidden.reason !== "focus" && focusOk(r));
  const focusHidden = rows.filter(r => r.hidden && r.hidden.reason === "focus");
  return { visible, blocked, focusHidden, gym };
}

function candRow(c, r, dim, gym){
  const ex = LIB().byId[r.id] || {};
  const on = c.choice === r.id;
  const eq = (ex.equipment || []).filter(x => x !== "bodyweight").map(x => EQUIP_WORD[x] || x)[0];
  const why = dim ? hiddenWhy(r, ex, c.level, gym) : "";
  const est = on ? estimateText(c, r.id).text : "";
  const open = c.expanded.has(r.id);
  return `<div class="cand ${on ? "on" : ""} ${dim ? "dim" : ""}" role="radio" aria-checked="${on}" tabindex="0" data-cand="${esc(r.id)}">
    <span class="radio" aria-hidden="true"></span>
    <div style="min-width:0">
      <div class="nm">${esc(ex.name || r.id)}${eq ? `<span class="eq">${esc(eq)}</span>` : ""}</div>
      ${why ? `<div class="why">${esc(why)}</div>` : ""}
      ${r.reason ? `<div class="rs ${open ? "open" : ""}">${esc(r.reason)}</div>${r.reason.length > 90 && !open ? `<button class="linkbtn more" data-more="${esc(r.id)}">${esc(ts("swap.more"))}</button>` : ""}` : ""}
      <div class="badges">${badges(r, ex)}</div>
      ${est ? `<div class="estbox">${esc(est)}</div>` : ""}
    </div>
  </div>`;
}

function bodyHtml(c){
  const original = nameOf(c.def);
  const pos = position(c.planDate);
  const lp = pos && pos.staggered && c.part.lift ? pos.perLift && pos.perLift[c.part.lift] : pos;
  const role = c.part.isTest ? "Test" : c.part.kind === "accessory" ? "Accessory" : (c.part.role ? c.part.role[0].toUpperCase() + c.part.role.slice(1) : "Lift");
  const context = lp && lp.weekIndex != null && lp.blockWeeks
    ? ts("swap.context", { session: c.session.label, weekday: weekdayName(c), role, w: lp.weekIndex + 1, total: lp.blockWeeks })
    : `${c.session.label} · ${weekdayName(c)} · ${role}`;
  let h = `<div class="swap-ctx">${esc(context)}</div>`;
  if(c.part.swapped){
    h += `<div class="swap-current"><div class="small lh">${esc(ts("swap.current", { substitute: nameOf(c.current), original }))}</div>
      <button class="btn btn-ghost swap-revert" style="margin-top:8px">${esc(ts("swap.revert", { original }))}</button></div>`;
  }
  for(const n of notices(c, c.choice))
    h += `<div class="swap-notice ${n.kind}" role="note">${esc(n.text)}</div>`;

  // Scope, or on a test day what to do with the test (ux §4.4).
  if(c.part.isTest && c.origin === "today"){
    const sub = c.choice ? nameOf(c.choice) : original;
    const ex = c.choice ? LIB().byId[c.choice] || {} : {};
    const heavy = ex.loadMode === "rir" || ex.estimateMax === false;
    h += `<div class="seg swap-seg" role="radiogroup" aria-label="${esc(ts("swap.scope.label"))}" style="grid-template-columns:1fr 1fr">
      <button role="radio" aria-checked="${c.testMode === "substitute"}" class="${c.testMode === "substitute" ? "on" : ""}" data-test-mode="substitute">${esc(ts(heavy ? "swap.test.heavySet" : "swap.test.substitute", { substitute: c.choice ? sub : "the swap" }))}</button>
      <button role="radio" aria-checked="${c.testMode === "postpone"}" class="${c.testMode === "postpone" ? "on" : ""}" data-test-mode="postpone">${esc(ts("swap.test.postpone"))}</button></div>`;
    const max = c.tms[c.def] ? c.tms[c.def].kg : "-";
    h += `<div class="swap-scope-desc">${esc(c.testMode === "postpone"
      ? ts("swap.test.postpone.desc", { substitute: sub, original, max })
      : ts("swap.test.substitute.desc", { substitute: sub, original, max: c.tms[c.def] ? `${max} kg` : "unchanged" }))}</div>`;
  } else {
    const scopes = scopesFor(c);
    if(scopes.length > 1){
      h += `<div class="seg swap-seg" role="radiogroup" aria-label="${esc(ts("swap.scope.label"))}" style="grid-template-columns:repeat(${scopes.length},1fr)">
        ${scopes.map(s => `<button role="radio" aria-checked="${c.scope === s}" class="${c.scope === s ? "on" : ""}" data-scope="${s}">${esc(scopeLabel(c, s))}</button>`).join("")}</div>`;
    }
    h += `<div class="swap-scope-desc">${esc(scopeSentence(c, c.scope))}${c.origin === "program" && c.part.kind === "lift" ? ` ${esc(ts("swap.scope.programNote"))}` : ""}</div>`;
  }

  // Filters.
  h += `<div class="fchips swap-chips" role="group" aria-label="Filters">
    <button class="fchip ${c.gymOnly ? "on" : ""}" data-gym aria-pressed="${c.gymOnly}">${esc(ts("swap.filter.gym"))}</button>
    <button class="fchip ${!c.focus ? "on" : ""}" data-focus="" aria-pressed="${!c.focus}">${esc(ts("swap.filter.all"))}</button>
    ${FOCUS.map(([id, label]) => `<button class="fchip ${c.focus === id ? "on" : ""}" data-focus="${id}" aria-pressed="${c.focus === id}">${esc(label)}</button>`).join("")}
  </div>`;

  // Candidates.
  const { visible, blocked, focusHidden, gym } = rowsFor(c);
  if(c.part.isTest && c.testMode === "postpone") h += `<div class="xsmall muted" style="margin:-4px 0 8px">${esc(ts("swap.postpone.optional"))}</div>`;
  h += `<div class="cands" role="radiogroup" aria-label="Exercises">`;
  h += visible.map(r => candRow(c, r, false, gym)).join("");
  if(!visible.length && !c.showAll){
    const next = stepDown(c.def);
    h += `<div class="swap-empty small muted">${esc(next ? ts("swap.empty") : ts("swap.empty.none"))}</div>`;
    if(next){
      const r = blocked.find(b => b.id === next) || { id: next, estimate: null, loadMode: "rir", patternDiffers: false };
      h += candRow(c, r, false, gym);
    }
  }
  if(c.showAll) h += blocked.map(r => candRow(c, r, true, gym)).join("");
  h += `</div>`;
  if(blocked.length && !c.showAll)
    h += `<div class="swap-hidden xsmall muted">${esc(ts("swap.hidden", { n: blocked.length }))} <button class="linkbtn link-accent" data-show-all>Show all</button></div>`;
  else if(focusHidden.length && c.focus)
    h += `<div class="swap-hidden xsmall muted">${esc(ts("swap.hidden.focus", { n: focusHidden.length }))}</div>`;
  return h;
}

// ---------- Applying, undoing and reverting ----------

const sameTarget = (a, b) => a.scope === b.scope && a.key === b.key && (a.sessionKey || null) === (b.sessionKey || null) && (a.date || null) === (b.date || null) && (a.testMode || null) === (b.testMode || null);

function writeActive(fn){
  const key = activeKey(), st = activeState();
  persistProgramStates({ ...STATE.programStates, [key]: fn(st) });
}

// Fresh values for the swapped card: what was typed was for the old exercise.
function clearCard(cardKey){
  if(STATE.drafts) delete STATE.drafts[cardKey];
  if(STATE.setTicks && STATE.setTicks[cardKey]){ const t = { ...STATE.setTicks }; delete t[cardKey]; persistSetTicks(t); }
}

function removeSwaps(ids){
  const drop = new Set(ids);
  writeActive(st => ({ ...st, swaps: (st.swaps || []).filter(s => !drop.has(s.id)), events: (st.events || []).filter(e => !(e.swapId && drop.has(e.swapId))) }));
}

function apply(c){
  const at = now().toISOString();
  const id = `sw-${Date.now().toString(36)}`;
  const records = [], events = [];
  const postpone = c.part.isTest && c.origin === "today" && c.testMode === "postpone";
  const scope = c.part.isTest && c.origin === "today" ? "today" : c.scope;
  const base = { scope, key: keyFor(c, scope), ...(scope !== "program" ? { sessionKey: c.session.sessionKey } : {}), ...(scope === "today" ? { date: c.planDate } : {}),
    from: c.def, origin: "user", at };
  if(c.choice) records.push({ id, ...base, exercise: c.choice });
  if(postpone) records.push({ id: `${id}-p`, ...base, exercise: c.def, testMode: "postpone" });
  if(!records.length) return;
  if(c.choice){
    const { resolved } = estimateText(c, c.choice);
    const e = resolved.estimate || {};
    if(e.kind === "ratio" && resolved.loadMode === "tm" && e.kg > 0)
      // Dated no later than the planned day, so a swap made for earlier in
      // the week still loads that day's card from the estimate.
      events.push({ ...G.estimateEvent(c.choice, e.kg, { now: Math.min(now().getTime(), new Date(`${c.planDate}T00:00:00`).getTime()), from: { fromId: e.fromId, ratio: e.ratio } }), swapId: id });
  }
  const replaced = (activeState().swaps || []).filter(s => records.some(r => sameTarget(s, r)));
  writeActive(st => ({ ...st, swaps: [...(st.swaps || []).filter(s => !records.some(r => sameTarget(s, r))), ...records],
    events: events.length ? [...(st.events || []), ...events].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0)) : st.events }));
  clearCard(c.cardKey);
  closeSheet();
  renderMain();
  const original = nameOf(c.def), substitute = c.choice ? nameOf(c.choice) : original;
  const msg = postpone && !c.choice ? ts("swap.done.postpone", { original })
    : scope === "today" ? ts("swap.done.today", { original, substitute })
    : scope === "session" ? ts("swap.done.weekday", { original, substitute, weekday: weekdayName(c) })
    : ts(c.part.kind === "lift" ? "swap.done.block" : "swap.done.everywhere", { original, substitute });
  snackbar(msg, { label: "Undo", onClick: () => {
    removeSwaps(records.map(r => r.id));
    if(replaced.length) writeActive(st => ({ ...st, swaps: [...(st.swaps || []), ...replaced] }));
    clearCard(c.cardKey);
    renderMain();
  } });
}

function revert(c){
  const swapId = c.part.swapped && c.part.swapped.swapId;
  const sw = (activeState().swaps || []).find(s => s.id === swapId);
  if(!sw) return;
  const original = nameOf(c.def), substitute = nameOf(c.current);
  const go = () => {
    writeActive(st => ({ ...st, swaps: (st.swaps || []).filter(s => s.id !== swapId) }));
    clearCard(c.cardKey);
    closeSheet();
    renderMain();
    snackbar(ts("swap.reverted", { original }), { label: "Undo", onClick: () => {
      writeActive(st => ({ ...st, swaps: [...(st.swaps || []), sw] }));
      clearCard(c.cardKey);
      renderMain();
    } });
  };
  if(sw.scope === "today") return go();
  const pos = position(c.planDate);
  const lp = pos && pos.staggered && c.part.lift ? pos.perLift && pos.perLift[c.part.lift] : pos;
  const max = c.tms[c.def] ? c.tms[c.def].kg : null;
  const body = max != null && lp && lp.weekIndex != null
    ? ts("swap.revert.body", { original, w: lp.weekIndex + 1, max, substitute })
    : ts("swap.revert.bodyNoMax", { original, substitute });
  openSheet({ title: ts("swap.revert.title", { original }), body: `<p class="small lh" style="margin:0">${esc(body)}</p>`,
    actions: [{ label: ts("swap.revert.confirm"), kind: "primary", onClick: () => { go(); return false; } },
              { label: "Cancel", kind: "ghost" }] });
}

// ---------- The sheet ----------

export function openSwapSheet({ exercise, slotId, planDate, origin = "today", movement = null } = {}){
  const found = findSlot(slotId, planDate);
  if(found && (found.part.kind === "conditioning" || found.part.kind === "run")) return openCondSwapSheet(found, { planDate, origin, movement });
  if(!found || !(found.part.kind === "lift" || found.part.kind === "accessory")) return null;
  const { part, session, raw } = found;
  const s = settingsFor();
  const c = {
    origin: origin === "program" ? "program" : "today", planDate, part, session, raw,
    cardKey: `${planDate}|${part.slotId}`,
    def: part.swapped ? part.swapped.from : part.exercise,
    current: exercise || part.exercise,
    level: s.tier || s.strengthTier || "intermediate",
    tms: maxes(planDate),
    scope: part.swapped && part.swapped.scope !== "today" && scopesFor({ part, origin }).includes(part.swapped.scope) ? part.swapped.scope : "program",
    testMode: "substitute", choice: null, gymOnly: true, focus: null, showAll: false, expanded: new Set(),
  };
  const root = openSheet({ title: ts("swap.title", { exercise: nameOf(c.def) }), body: "", className: "swap-sheet",
    actions: [{ label: ts("swap.confirm.disabled"), kind: "primary", onClick: () => { apply(c); return false; } }] });
  const sheet = root.querySelector(".sheet"), body = root.querySelector(".sheet-b"), foot = root.querySelector(".sheet-f");
  const cons = document.createElement("div");
  cons.className = "swap-cons";
  sheet.insertBefore(cons, foot);
  const primary = foot.querySelector("[data-sheet-action]");

  const draw = (focusSel) => {
    const top = body.scrollTop;
    body.innerHTML = bodyHtml(c);
    body.scrollTop = top;
    const postpone = c.part.isTest && c.origin === "today" && c.testMode === "postpone";
    const ready = !!c.choice || postpone;
    primary.disabled = !ready;
    primary.textContent = c.choice ? ts("swap.confirm", { name: nameOf(c.choice) }) : postpone ? ts("swap.test.postpone") : ts("swap.confirm.disabled");
    const desc = body.querySelector(".swap-scope-desc");
    cons.textContent = ready && desc ? desc.textContent : "";
    cons.hidden = !cons.textContent;
    wire();
    if(focusSel){ const el = body.querySelector(focusSel); if(el) el.focus({ preventScroll: true }); }
  };
  const wire = () => {
    body.querySelectorAll("[data-scope]").forEach(b => { b.onclick = () => { c.scope = b.dataset.scope; draw(`[data-scope="${c.scope}"]`); }; });
    body.querySelectorAll("[data-test-mode]").forEach(b => { b.onclick = () => { c.testMode = b.dataset.testMode; draw(`[data-test-mode="${c.testMode}"]`); }; });
    const gymChip = body.querySelector("[data-gym]");
    if(gymChip) gymChip.onclick = () => { c.gymOnly = !c.gymOnly; draw("[data-gym]"); };
    body.querySelectorAll("[data-focus]").forEach(b => { b.onclick = () => { c.focus = b.dataset.focus || null; draw(`[data-focus="${c.focus || ""}"]`); }; });
    const all = body.querySelector("[data-show-all]");
    if(all) all.onclick = () => { c.showAll = true; draw(); };
    body.querySelectorAll("[data-more]").forEach(b => { b.onclick = e => { e.stopPropagation(); c.expanded.add(b.dataset.more); draw(); }; });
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

// ---------- Badges shared with Today and Program ----------

// The SWAPPED chip under a card's name (ux §4.5), with a Change link.
export function swapBadge(card){
  if(!card.swapped) return "";
  const today = card.swapped.scope === "today";
  return `<div class="swap-badge"><span class="chip swap">${SWAP_ICON}${esc(ts(today ? "swap.badge.cardToday" : "swap.badge.card"))}</span>
    <span class="xsmall muted">${esc(ts("swap.badge.card.for", { original: (card.swapped.all || [card.swapped]).map(a => nameOf(a.from)).join(", ") }))}</span>
    <button class="linkbtn swap-change" data-swap-card="${esc(card.key)}">Change</button></div>`;
}

// The Swap button at the top right of a card that can be swapped.
export function swapButton(card){
  return `<button type="button" class="btn btn-ghost swapbtn" data-swap-card="${esc(card.key)}" aria-label="${esc(ts("swap.title", { exercise: card.name }))}">${SWAP_ICON}<span>${esc(ts("swap.btn"))}</span></button>`;
}
