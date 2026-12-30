// Program tab: the plan around the week (docs/spec/ux.md §3.1, §3.5). The
// summary, the block card with its week strip and "change week", the classic
// CrossFit week offer (Decision 1 / D24) and Plan settings. Every plan change
// opens a sheet that says, in plain words, what changes from when and what
// stays, before anything is saved; the snackbar's Undo puts it back.

import * as G from "../gen/index.js";
import { STATE, render, activeState, now, activeKey, activeProgram, settingsFor, position, weekPlan, thisWeekId, todayKey, setWeek, weekSettings,
         changePlan, changeProgram, previewChange, planSnapshot, templateOfferNow, dismissTemplateOffer, acceptTemplateOffer } from "../state.js";
import { PROGRAM_KEYS, programDef } from "../programs.js";
import { ICONS, esc } from "./html.js";
import { openSheet, closeSheet } from "./sheet.js";
import { tp } from "./strings-program.js";
import * as M from "./program-model.js";
import { pushUndo, undoSnack, rerender, weekCtx } from "./day-editor.js";
import { phaseOf, finishedCard, attachFinishedCard } from "./course.js";
import { openSettingsRow } from "./settings.js";

const MIN_BLOCK = 4, MAX_BLOCK = 12;
const tierName = t => M.TIER_LABEL[t] || t;
const loggedThisWeek = key => STATE.logs.some(l => (!l.programKey || l.programKey === key) && G.weekIdAt(l.planDate || G.dateKeyOf(l.date)) === thisWeekId());

// ---------------------------------------------------------------- summary
// "8 weeks · 3 days a week · Gym only"
const courseSummary = (p, s) => tp("prog.summary.course", { weeks: p.course.weeks, n: s.daysPerWeek, version: (G.courseVersion(p, s) || {}).name || "" });

export function renderSummary(ctx){
  const p = ctx.program, s = settingsFor();
  const line = p.course ? courseSummary(p, { ...s, daysPerWeek: ctx.n }) : G.isLinear(s)
    ? tp("prog.summary.beginner", { n: ctx.n })
    : tp("prog.summary", { level: tierName(ctx.s.tier), n: ctx.n, weeks: ctx.s.blockWeeks });
  return `<div class="prog-sum">
    <div class="prog-sum-t"><h2 class="disp prog-name">${esc(p.name)}</h2><p class="small muted2">${esc(line)}</p></div>
    <button class="btn btn-ghost auto prog-changeplan">${esc(tp("prog.changePlan"))}</button>
  </div>`;
}

// One dimmed line in place of the summary and block card while moving.
export function renderMoveHeader(ctx){
  const pos = ctx.pos, linear = G.isLinear(ctx.s);
  const at = pos && !pos.staggered && pos.weekIndex != null && !linear ? tp("prog.moveDim", { program: ctx.program.name, w: pos.weekIndex + 1, total: pos.blockWeeks }) : ctx.program.name;
  const word = pos && (linear && pos.weekType === "X" ? tp("prog.checkin.week") : G.WEEK_LABEL[pos.weekType] || (M.CELL[pos.weekType] || {}).word);
  const chip = pos && !pos.staggered && pos.weekType !== "W" && M.CELL[pos.weekType] ? `<span class="chip info">${esc(word)}</span>` : "";
  return `<div class="card dim prog-movehdr" inert><span class="small">${esc(at)}</span>${chip}</div>`;
}

// ---------------------------------------------------------------- block card
function strip(pos){
  const cells = [...(pos.layout || "")].map((c, i) => {
    const k = M.CELL[c] || M.CELL.W;
    const cls = ["wk", c === "W" ? "" : k.cls, i < pos.weekIndex ? "done" : "", i === pos.weekIndex ? "now" : ""].filter(Boolean).join(" ");
    return `<span class="${cls}" ${i === pos.weekIndex ? `aria-current="step"` : ""}>${esc(k.txt || String(i + 1))}</span>`;
  });
  return `<div class="wkstrip" style="grid-template-columns:repeat(${Math.max(cells.length, 1)},1fr)" role="img"
    aria-label="${esc(`Week ${pos.weekIndex + 1} of ${pos.blockWeeks}: ${[...(pos.layout || "")].map((c, i) => `${i + 1} ${(M.CELL[c] || M.CELL.W).word}`).join(", ")}`)}">${cells.join("")}</div>`;
}

// A lift's name ("Front Squat" for frontSquat), from the exercise it trains.
// Else the name it has in this week's plan (a level's own lift blocks).
const liftName = lift => {
  const ex = (activeProgram().lifts || {})[lift]?.exercise;
  try{ if(ex) return G.exerciseName(G.defaultData().library, ex) || lift; }catch{}
  for(const d of weekPlan()) for(const x of d.sessions) for(const p of x.parts) if(p.lift === lift && p.name) return p.name;
  return lift;
};

// Beginners: a Progress card in place of the block card (ux §3.1): weight
// added each session, the run of clean sessions and when the check-in is.
function progressCard(ctx){
  const pos = ctx.pos;
  const n = G.cleanSessionStreak(STATE.logs, ctx.key);
  let h = `<div class="prog-block-h"><span class="disp prog-block-t">${esc(tp("prog.progress"))}</span></div>`;
  h += `<p class="small prog-status">${esc(n > 1 ? tp("prog.beginner.card", { n }) : tp(n === 1 ? "prog.beginner.card.one" : "prog.beginner.card.none"))}</p>`;
  if(!pos.staggered){
    const status = M.blockStatus(pos, { linear: true });
    if(status) h += `<p class="small prog-status">${esc(status)}</p>`;
  } else for(const [lift, lp] of Object.entries(pos.perLift || {})){
    const left = (lp.layout || "").indexOf("X") - lp.weekIndex, name = liftName(lift);
    const line = lp.weekType === "X" || lp.overdue ? tp("prog.checkin.liftNow", { lift: name }) : left === 1 ? tp("prog.checkin.liftNext", { lift: name }) : left > 1 ? tp("prog.checkin.lift", { lift: name, n: left }) : "";
    if(line) h += `<p class="small prog-status">${esc(line)}</p>`;
  }
  return h;
}

export function renderBlock(ctx){
  const pos = ctx.pos;
  if(!pos) return "";
  let h = `<div class="card prog-block" id="prog-block">`;
  if(G.isLinear(ctx.s)) h += progressCard(ctx);
  else if(!pos.staggered){
    const course = pos.courseWeek != null;
    h += `<div class="prog-block-h"><span class="disp prog-block-t">${esc(course ? tp(pos.courseDone ? "prog.course.again" : "prog.course.week", { w: pos.weekIndex + 1, total: pos.blockWeeks }) : tp("prog.block", { b: Math.max(1, (pos.block ?? 0) + 1), w: pos.weekIndex + 1, total: pos.blockWeeks }))}</span></div>`;
    h += strip(pos);
    const phase = course && phaseOf(pos.courseWeek);
    if(phase) h += `<p class="small lh prog-status"><b>${esc(phase.label)}.</b> ${esc(phase.text)}</p>`;
    const status = M.blockStatus(pos);
    if(status) h += `<p class="small prog-status">${esc(status)}</p>`;
  } else {
    h += `<div class="prog-block-h"><span class="disp prog-block-t">${esc(tp("prog.block.staggered"))}</span></div>`;
    for(const [lift, lp] of Object.entries(pos.perLift || {})){
      const name = liftName(lift);
      h += `<div class="prog-lift"><div class="small">${esc(lp.weekType === "X" ? tp("prog.block.liftTest", { lift: name }) : tp("prog.block.lift", { lift: name, w: lp.weekIndex + 1, total: lp.blockWeeks }))}</div>${strip(lp)}</div>`;
    }
  }
  const race = ctx.s.raceDate;
  if(race && race >= todayKey()){
    const weeks = G.weeksBetween(thisWeekId(), G.weekIdAt(race));
    h += `<p class="small prog-status">${esc(tp(weeks > 1 ? "prog.race" : weeks === 1 ? "prog.race.next" : "prog.race.week", { n: weeks, date: M.fmtDateKey(race) }))}
      <button class="linkbtn link-accent prog-race-edit" aria-label="${esc(tp("prog.race.edit"))}">${esc(tp("common.edit"))}</button></p>`;
  }
  h += `<button class="linkbtn link-accent prog-changeweek">${esc(tp("prog.block.changeWeek"))}</button>`;
  return h + `</div>` + finishedCard();
}

// The week picker (was confirm()): tap a week, then confirm.
function openChangeWeek(ctx){
  const pos = ctx.pos;
  const rows = pos.staggered ? Object.entries(pos.perLift || {}).map(([lift, lp]) => ({ lift, lp })) : [{ lift: null, lp: pos }];
  const st = { pick: null };
  const body = () => `<p class="xs muted2 lh">${esc(tp("prog.block.weekHelp"))}</p>` + rows.map(({ lift, lp }) => `
    <div class="prog-pick-lift">${lift ? `<div class="lbl">${esc(liftName(lift))}</div>` : ""}
      <div class="prog-pills" role="group" aria-label="${esc(lift ? liftName(lift) : tp("prog.block.sheet"))}">
      ${[...(lp.layout || "")].map((c, i) => {
        const on = st.pick ? st.pick.lift === lift && st.pick.w === i + 1 : i === lp.weekIndex;
        const word = c === "W" ? "" : ` ${M.cellWord(c, G.isLinear(ctx.s))}`;
        return `<button class="pill ${on ? "active" : ""}" data-pickweek="${i + 1}" data-lift="${esc(lift || "")}" aria-pressed="${on}">${i + 1}${esc(word)}</button>`;
      }).join("")}</div></div>`).join("") +
    (st.pick ? `<p class="small lh prog-pick-body">${esc(tp("prog.block.setWeek.body", { w: st.pick.w, total: st.pick.total }))}</p>` : "");
  const root = openSheet({ title: tp("prog.block.sheet"), body: "", className: "prog-sheet",
    actions: [{ label: tp("change.confirm"), kind: "primary", onClick: () => {
      if(!st.pick) return false;
      const before = planSnapshot();
      setWeek(st.pick.w - 1, st.pick.lift);
      pushUndo({ kind: "plan", before, after: planSnapshot(), anchor: "#prog-block" });
      rerender("#prog-block");
      undoSnack(st.pick.lift ? tp("prog.block.setWeek.lift", { lift: liftName(st.pick.lift), w: st.pick.w }) : tp("prog.block.setWeek.done", { w: st.pick.w }));
    } }, { label: tp("common.cancel"), kind: "ghost" }] });
  const b = root.querySelector(".sheet-b"), primary = root.querySelector('[data-sheet-action="0"]');
  const draw = focus => {
    b.innerHTML = body();
    primary.disabled = !st.pick;
    primary.textContent = st.pick ? tp("prog.block.setWeek.confirm", { who: st.pick.lift ? liftName(st.pick.lift) : tp("prog.block.setWeek.whole"), w: st.pick.w }) : tp("change.confirm");
    b.querySelectorAll("[data-pickweek]").forEach(p => {
      p.onclick = () => {
        const lift = p.dataset.lift || null, w = Number(p.dataset.pickweek);
        const lp = rows.find(r => r.lift === lift).lp;
        st.pick = w === lp.weekIndex + 1 ? null : { lift, w, total: lp.blockWeeks };
        draw(`[data-pickweek="${w}"][data-lift="${lift || ""}"]`);
      };
    });
    const f = focus && b.querySelector(focus);
    if(f) f.focus({ preventScroll: true });
  };
  draw();
}

// ---------------------------------------------------------------- classic offer
export function renderOffer(ctx){
  const offer = templateOfferNow();
  if(!offer) return "";
  return `<div class="card prog-offer" id="prog-offer">
    <div class="disp prog-offer-t">${esc(tp("offer.title"))}</div>
    <p class="small lh">${esc(offer.text)}</p>
    <div class="btn-pair"><button class="btn btn-primary prog-offer-yes">${esc(tp("offer.accept"))}</button>
      <button class="btn btn-ghost prog-offer-no">${esc(tp("offer.dismiss"))}</button></div>
  </div>`;
}

function offerSheet(ctx){
  const offer = templateOfferNow();
  if(!offer) return;
  const dry = acceptTemplateOffer({ dry: true });
  const ps = dry.profile.programs[activeKey()];
  const weekId = G.effectiveWeekFor({ type: "templateSet" }, { now: new Date(), logs: STATE.logs, program: activeKey() });
  const pv = M.offerPreview({ thisWeek: thisWeekId(), weekId, n: ps.daysPerWeek, days: ps.preferredWeekdays || [], offerText: offer.text });
  openPlanSheet({ title: tp("offer.sheet.title"), body: () => "", preview: () => pv, anchor: "#prog-week",
    apply: () => { acceptTemplateOffer(); return tp("offer.done", { date: M.fmtDateKey(weekId) }); } });
}

// ---------------------------------------------------------------- plan settings
const chev = `<span class="prog-chev" aria-hidden="true">${ICONS.chevron}</span>`;
const row = (id, label, value) => `<button class="prog-row" data-plan="${id}"><span class="prog-row-l">${esc(label)}</span><span class="prog-row-v">${esc(value)}</span>${chev}</button>`;

export function renderPlanSettings(ctx){
  const key = ctx.key, s = settingsFor();
  const hybrid = key === "hybrid" && s.strengthTier && s.runTier;
  let h = `<section class="prog-plan" id="prog-plan" aria-labelledby="prog-plan-t"><h2 class="lbl" id="prog-plan-t">${esc(tp("plan.title"))}</h2><div class="prog-rows">`;
  h += row("program", tp("settings.row.program"), ctx.program.name);
  // A course has one level and one length; what can change is what it includes.
  if(ctx.program.course) h += row("version", tp("plan.row.version"), (G.courseVersion(ctx.program, s) || {}).name || "");
  else if(hybrid){
    h += row("strengthTier", tp("plan.row.strength"), tierName(s.strengthTier));
    h += row("runTier", tp("plan.row.run"), tierName(s.runTier));
  } else h += row("tier", tp("settings.row.level"), tierName(s.tier));
  const days = M.layoutDays(ctx.layout);
  h += row("days", tp("settings.row.days"), tp("plan.row.days.value", { n: days.length, days: M.dayListShort(days) }));
  if(!G.isLinear(s) && !ctx.program.course) h += row("block", tp("settings.row.block"), tp("plan.row.block.value", { n: s.blockWeeks }));
  if(key === "crossfit" || key === "crossfitClass") h += row("mode", tp("settings.row.mode"), tp(key === "crossfit" ? "plan.mode.full" : "plan.mode.class"));
  return h + `</div></section>`;
}

// A plan sheet: choices on top, then the preview (what changes, from when,
// what stays) and any effective-date choice; Confirm applies it.
//   body(st) -> html of the choices; wire(el, st, draw) wires them
//   preview(st) -> M.*Preview result, or null while nothing is chosen
//   apply(st, pv) -> the snackbar text after saving
function openPlanSheet({ title, body, wire, preview, apply, anchor = "#prog-plan", st = {} }){
  const root = openSheet({ title, body: "", className: "prog-sheet",
    actions: [{ label: tp("change.confirm"), kind: "primary", onClick: () => {
      const pv = safePreview();
      if(!pv) return false;
      const before = planSnapshot();
      const done = apply(st, pv);
      pushUndo({ kind: "plan", before, after: planSnapshot(), anchor });
      closeSheet();
      rerender(anchor);
      undoSnack(done);
    } }, { label: tp("common.cancel"), kind: "ghost" }] });
  const el = root.querySelector(".sheet-b"), primary = root.querySelector('[data-sheet-action="0"]');
  const safePreview = () => { try{ return preview(st); }catch(err){ console.error("Iron Log: plan preview failed", err); return null; } };
  const draw = focus => {
    const top = el.scrollTop;
    const pv = safePreview();
    el.innerHTML = body(st) + (pv ? previewHtml(pv, st) : "");
    el.scrollTop = top;
    primary.disabled = !pv;
    primary.textContent = pv ? pv.confirm : tp("change.confirm");
    if(wire) wire(el, st, draw);
    el.querySelectorAll("[data-pvopt]").forEach(b => { b.onclick = () => { st.opt = b.dataset.pvopt; draw(`[data-pvopt="${st.opt}"]`); }; });
    const f = focus && el.querySelector(focus);
    if(f) f.focus({ preventScroll: true });
  };
  draw();
  return { root, draw };
}

function previewHtml(pv, st){
  let h = `<div class="prog-pv" aria-live="polite"><p class="prog-pv-h">${esc(pv.heading)}</p>`;
  if(pv.options){
    h += `<div class="seg" role="radiogroup" aria-label="${esc(tp("plan.days.when"))}">${pv.options.map(o => {
      const on = (pv.opt || st.opt || pv.options[0].id) === o.id;
      return `<button class="seg-b ${on ? "on" : ""}" role="radio" aria-checked="${on}" data-pvopt="${esc(o.id)}">${esc(o.label)}</button>`;
    }).join("")}</div>`;
  }
  for(const g of pv.groups){
    if(!g.lines.length) continue;
    h += `<div class="prog-pv-g"><div class="lbl">${esc(g.title)}</div><ul>${g.lines.map(l => `<li class="small lh">${esc(l)}</li>`).join("")}</ul></div>`;
  }
  return h + `</div>`;
}

const optRow = (attr, value, on, name, how, extra = "") => `<button class="opt popt ${on ? "on" : ""}" role="radio" aria-checked="${on}" ${attr}="${esc(value)}">
  <span class="radio" aria-hidden="true"></span><span class="popt-b"><span class="popt-n">${esc(name)}${extra}</span>${how ? `<span class="popt-h">${esc(how)}</span>` : ""}</span></button>`;

// ---- Program and mode
function programSheet(ctx, keys = PROGRAM_KEYS, title = tp("plan.pick.program"), pick = null){
  const cur = activeKey();
  const st = { key: pick && pick !== cur ? pick : null, version: null };
  // The version a course would start in: the one picked, else the one it had.
  const versionFor = s => { const c = s.key && programDef(s.key).course; return c ? s.version || (settingsFor(s.key) || {}).templateSet || "standard" : undefined; };
  const { root } = openPlanSheet({ title, st, anchor: "#prog-root",
    body: () => `<div role="radiogroup" aria-label="${esc(title)}">${keys.map(k => {
      const p = programDef(k);
      const label = keys.length === 2 ? tp(k === "crossfit" ? "plan.mode.full" : "plan.mode.class") : p.name;
      return optRow("data-prog", k, (st.key || cur) === k, label, p.blurb || "", k === cur ? ` <span class="chip">${esc(tp("plan.current"))}</span>` : "")
        + (p.course && st.key === k ? `<div class="prog-versions" role="radiogroup" aria-label="${esc(tp("plan.pick.version"))}">${versionRows(p, versionFor(st))}</div>` : "");
    }).join("")}</div>`,
    wire: (el, s, draw) => {
      el.querySelectorAll("[data-prog]").forEach(b => { b.onclick = () => { s.key = b.dataset.prog === cur ? null : b.dataset.prog; draw(`[data-prog="${b.dataset.prog}"]`); }; });
      el.querySelectorAll("[data-version]").forEach(b => { b.onclick = () => { s.version = b.dataset.version; draw(`[data-version="${s.version}"]`); }; });
    },
    preview: s => {
      if(!s.key) return null;
      const dry = changeProgram(s.key, { dry: true, templateSet: versionFor(s) });
      const nps = dry.profile.programs[s.key];
      const newPos = G.positionAt(dry.programStates[s.key], STATE.logs, todayKey(), { settings: nps });
      const np = programDef(s.key);
      const summary = np.course ? courseSummary(np, nps) : G.isLinear(nps) ? tp("prog.summary.beginner", { n: nps.daysPerWeek }) : tp("prog.summary", { level: tierName(nps.tier), n: nps.daysPerWeek, weeks: nps.blockWeeks });
      return M.programPreview({ oldName: ctx.program.name, newName: programDef(s.key).name, oldPos: ctx.pos, resume: dry, newPos, newSummary: summary, created: dry.created,
        swapped: dry.created ? (dry.programStates[s.key].swaps || []).filter(w => w.origin === "course").map(w => ({ from: G.exerciseName(G.defaultData().library, w.from), to: G.exerciseName(G.defaultData().library, w.exercise) })) : [] });
    },
    apply: s => { changeProgram(s.key, { templateSet: versionFor(s) }); return tp("plan.program.done", { new: programDef(s.key).name }); },
  });
  if(st.key) root.querySelector(`[data-prog="${st.key}"]`)?.scrollIntoView({ block: "start" });
}

const versionRows = (p, on, cur = null) => p.course.versions.map(v => optRow("data-version", v.id, on === v.id, v.name, v.blurb, v.id === cur ? ` <span class="chip">${esc(tp("plan.current"))}</span>` : "")).join("");

// From a course's "finished" card: the program sheet, on the suggested one.
export function openProgramSheet(key = null){
  if(STATE.tab !== "program"){ STATE.tab = "program"; render(); window.scrollTo(0, 0); }
  programSheet(weekCtx(), PROGRAM_KEYS, tp("plan.pick.program"), key);
}

// ---- Version of a course (gym only, with cardio, with running)
function versionSheet(ctx){
  const key = ctx.key, s = settingsFor(), cur = s.templateSet || "standard";
  const o = { now: now(), logs: STATE.logs };
  openPlanSheet({ title: tp("plan.pick.version"), st: { version: null }, anchor: "#prog-week",
    body: st => `<div role="radiogroup" aria-label="${esc(tp("plan.pick.version"))}">${versionRows(ctx.program, st.version || cur, cur)}</div>`,
    wire: (el, st, draw) => el.querySelectorAll("[data-version]").forEach(b => { b.onclick = () => { st.version = b.dataset.version === cur ? null : b.dataset.version; draw(`[data-version="${b.dataset.version}"]`); }; }),
    preview: st => {
      if(!st.version) return null;
      const change = { type: "templateSet", templateSet: st.version };
      const weekId = G.effectiveWeekFor(change, { ...o, program: key });
      const ns = G.applyPlanChange(activeState(), STATE.profile, change, o).profile.programs[key];
      const newLayout = G.defaultLayout(key, ns.tier, ns.daysPerWeek, ns.preferredWeekdays, { templateSet: ns.templateSet }).layout;
      return M.versionPreview({ name: G.courseVersion(ctx.program, ns).name, pos: ctx.pos, thisWeek: thisWeekId(), weekId, n: ns.daysPerWeek, days: ns.preferredWeekdays,
        sameDays: ns.daysPerWeek === ctx.n, custom: ctx.custom, oldLayout: ctx.layout, newLayout,
        oldView: M.weekView(key, { tier: ctx.s.tier, templateSet: ctx.s.templateSet, layout: ctx.layout }), newView: M.weekView(key, { tier: ns.tier, templateSet: ns.templateSet, layout: newLayout }) });
    },
    apply: (st, pv) => {
      changePlan({ type: "templateSet", templateSet: st.version, weekId: pv.weekId }, { resetLayout: true });
      return tp("plan.version.done", { name: G.courseVersion(ctx.program, { templateSet: st.version }).name });
    },
  });
}

// ---- Level (tier; hybrid strength or running level)
function levelSheet(ctx, field){
  const key = ctx.key, s = settingsFor();
  const cur = s[field] || s.tier;
  const tiers = M.TIERS.filter(t => ctx.program.tiers[t]);
  const st = { level: null, opt: "next", n: null };
  const titles = { tier: tp("plan.pick.level"), strengthTier: tp("plan.row.strength"), runTier: tp("plan.row.run") };
  const effOf = level => field === "tier" ? level : M.TIERS[Math.min(M.TIERS.indexOf(field === "strengthTier" ? level : s.strengthTier), M.TIERS.indexOf(field === "runTier" ? level : s.runTier))];
  const countsFor = level => G.validDayCounts(key, effOf(level));
  const needsDays = level => !countsFor(level).options.some(o => o.n === ctx.n);
  const nextMonday = G.addWeeks(thisWeekId(), 1);
  openPlanSheet({ title: titles[field], st,
    body: s2 => {
      let h = `<div role="radiogroup" aria-label="${esc(titles[field])}">${tiers.map(t => optRow("data-level", t, (s2.level || cur) === t, tierName(t), M.levelHow(t, { min: MIN_BLOCK, max: MAX_BLOCK }),
        t === cur ? ` <span class="chip">${esc(tp("plan.current"))}</span>` : "")).join("")}</div>`;
      if(s2.level && needsDays(s2.level)){
        const c = countsFor(s2.level), min = Math.min(...c.options.map(o => o.n)), max = Math.max(...c.options.map(o => o.n));
        h += `<p class="small lh prog-needs">${esc(tp("plan.days.levelNeeds", { level: tierName(effOf(s2.level)), min, max }))}</p>
          <div class="prog-pills" role="radiogroup" aria-label="${esc(tp("plan.pick.days"))}">${c.options.map(o => `<button class="pill ${s2.n === o.n ? "active" : ""}" role="radio" aria-checked="${s2.n === o.n}" data-n="${o.n}">${o.n}</button>`).join("")}</div>`;
      }
      return h;
    },
    wire: (el, s2, draw) => {
      el.querySelectorAll("[data-level]").forEach(b => { b.onclick = () => { s2.level = b.dataset.level === cur ? null : b.dataset.level; s2.n = null; draw(`[data-level="${b.dataset.level}"]`); }; });
      el.querySelectorAll("[data-n]").forEach(b => { b.onclick = () => { s2.n = Number(b.dataset.n); draw(`[data-n="${s2.n}"]`); }; });
    },
    preview: s2 => {
      if(!s2.level) return null;
      const days = needsDays(s2.level);
      if(days && !s2.n) return null;
      const eff = effOf(s2.level);
      const resets = ctx.custom || previewChange({ type: "tier", [field]: s2.level }).resetsLayout || days;
      return M.levelPreview({ program: ctx.program, cur: { tier: s.tier || ctx.s.tier, blockWeeks: s.blockWeeks || ctx.s.blockWeeks }, field, level: s2.level, pos: ctx.pos, thisWeek: thisWeekId(),
        opt: s2.opt, resetsLayout: resets, effTier: field === "tier" ? null : eff, daysLine: days ? tp("plan.days.done", { n: s2.n, date: M.fmtDateKey(nextMonday) }) : null });
    },
    apply: (s2, pv) => {
      const changes = [{ type: "tier", [field]: s2.level, weekId: pv.weekId }];
      if(needsDays(s2.level)) changes.push({ type: "days", days: s2.n, weekId: pv.weekId });
      changePlan(changes, { start: pv.start, resetLayout: true });
      return tp("plan.level.done", { level: tierName(s2.level), date: M.fmtDateKey(pv.weekId) });
    },
  });
}

// ---- Days per week and which weekdays
function daysSheet(ctx){
  const key = ctx.key, s = ctx.s;
  const counts = G.validDayCounts(key, s.tier, { templateSet: settingsFor().templateSet || s.templateSet });
  const curDays = M.layoutDays(ctx.layout);
  const st = { n: ctx.n, days: curDays.slice(), opt: "next", suggest: null, suggestFor: null };
  const thisWeek = thisWeekId(), logged = loggedThisWeek(key);
  const set = settingsFor().templateSet || s.templateSet;     // a template change waiting for Monday counts
  const layoutFor = (n, days) => G.defaultLayout(key, s.tier, n, days, { templateSet: set });
  const oldView = M.weekView(key, { tier: s.tier, templateSet: s.templateSet, layout: ctx.layout });
  const sheet = openPlanSheet({ title: tp("plan.pick.days"), st, anchor: "#prog-week",
    body: s2 => {
      let h = `<div class="prog-counts" role="radiogroup" aria-label="${esc(tp("plan.pick.days"))}">${counts.options.map(o =>
        optRow("data-count", o.n, s2.n === o.n, `${o.n} days`, o.description.replace(/^\d+ days?: /, ""), o.recommended ? ` <span class="chip good">${esc(tp("onb.days.chip"))}</span>` : "")).join("")}</div>`;
      if(counts.unavailable.length) h += `<p class="xs muted2 lh">${esc(tp("onb.days.unavailable", { list: counts.unavailable.map(u => `${u.n} days (${u.reason.toLowerCase()})`).join(", ") }))}</p>`;
      const k = s2.days.length;
      h += `<div class="lbl prog-which">${esc(tp("plan.pick.which"))} · ${esc(tp("onb.which.count", { n: s2.n, k }))}</div>
        <div class="prog-wd" role="group" aria-label="${esc(tp("plan.pick.which"))}">${M.WD_SHORT.map((d, i) => {
          const on = s2.days.includes(i);
          return `<button class="pill wd ${on ? "active" : ""}" aria-pressed="${on}" data-wd="${i}" aria-label="${esc(M.WD_LONG[i])}">${esc(d)}</button>`;
        }).join("")}</div>`;
      if(k !== s2.n){
        const diff = s2.n - k;
        h += `<p class="xs muted2">${esc(diff > 0 ? tp(diff === 1 ? "onb.which.more" : "onb.which.more.n", { n: diff }) : tp(-diff === 1 ? "onb.which.fewer" : "onb.which.fewer.n", { n: -diff }))}</p>`;
      } else {
        const r = layoutFor(s2.n, s2.days);
        if(r.blocked.length){
          const w = M.issueWords(r.blocked[0], { program: ctx.program, template: G.templateForProgram(ctx.program, s.tier, s2.n, set !== "standard" ? set : undefined) });
          h += `<div class="prog-clash"><div class="lbl">${esc(tp("plan.days.clashTitle"))}</div><p class="small lh">${esc(w.short)}</p>`;
          const sk = `${s2.n}|${s2.days.join("")}`;
          if(s2.suggestFor !== sk){ h += `<p class="xs muted2">${esc(tp("plan.days.finding"))}</p>`; }
          else if(!s2.suggest.length) h += `<p class="xs muted2">${esc(tp("plan.days.none", { n: s2.n }))}</p>`;
          else h += `<div class="lbl">${esc(tp("plan.days.suggest"))}</div><div class="prog-pills">${s2.suggest.map((d, i) => `<button class="pill" data-suggest="${i}">${esc(M.dayListShort(d))}</button>`).join("")}</div>`;
          h += `</div>`;
        } else if(r.warned.length){
          h += `<p class="xs prog-warnline">${esc(tp("plan.days.warnOnly", { short: M.issueWords(r.warned[0]).short.replace(/\.$/, "") }))}</p>`;
        }
      }
      return h;
    },
    wire: (el, s2, draw) => {
      el.querySelectorAll("[data-count]").forEach(b => { b.onclick = () => {
        const n = Number(b.dataset.count);
        s2.n = n;
        s2.days = n === ctx.n ? curDays.slice() : M.layoutDays(G.defaultLayout(key, s.tier, n, null, { templateSet: set }).layout);
        draw(`[data-count="${n}"]`);
      }; });
      el.querySelectorAll("[data-wd]").forEach(b => { b.onclick = () => {
        const i = Number(b.dataset.wd);
        s2.days = s2.days.includes(i) ? s2.days.filter(x => x !== i) : [...s2.days, i].sort((a, b2) => a - b2);
        draw(`[data-wd="${i}"]`);
      }; });
      el.querySelectorAll("[data-suggest]").forEach(b => { b.onclick = () => { s2.days = s2.suggest[Number(b.dataset.suggest)].slice(); draw("[data-wd]"); }; });
      // Suggestions take a moment (every weekday set is checked), so they come after the first paint.
      if(s2.days.length === s2.n){
        const sk = `${s2.n}|${s2.days.join("")}`;
        if(s2.suggestFor !== sk && layoutFor(s2.n, s2.days).blocked.length && !s2.pending){
          s2.pending = sk;
          setTimeout(() => {
            let list = [];
            try{ list = G.suggestWeekdays(key, s.tier, s2.n, s2.days, { templateSet: set, limit: 4 }).map(x => x.weekdays || x.days || x); }catch{ list = []; }
            s2.pending = null;
            if(`${s2.n}|${s2.days.join("")}` !== sk) return;
            s2.suggest = list.filter(Array.isArray); s2.suggestFor = sk;
            if(document.body.contains(el)) draw();
          }, 30);
        }
      }
    },
    preview: s2 => {
      if(s2.days.length !== s2.n) return null;
      const same = s2.n === ctx.n && s2.days.join() === curDays.join();
      if(same) return null;
      const newLayout = layoutFor(s2.n, s2.days).layout;
      const sameCount = s2.n === ctx.n;
      const applyNow = sameCount;
      const pv0 = previewChange({ type: "days", days: s2.n, preferredWeekdays: s2.days });
      let weekId = applyNow ? thisWeek : pv0.effectiveWeekId;
      if(!applyNow && logged && s2.opt === "now") weekId = thisWeek;
      const pv = M.daysPreview({ cur: { daysPerWeek: ctx.n }, pos: ctx.pos, thisWeek, n: s2.n, days: s2.days, oldView, oldLayout: ctx.layout,
        newView: M.weekView(key, { tier: s.tier, templateSet: set, layout: newLayout }), newLayout, custom: ctx.custom, weekId, applyNow });
      if(!applyNow && logged){
        pv.options = [{ id: "next", label: tp("change.days.optNextWeek") }, { id: "now", label: tp("change.days.optThisWeek") }];
        pv.opt = s2.opt;
        if(s2.opt === "now") pv.groups[0].lines.push(tp("plan.days.loggedThisWeek"));
      }
      pv.weekId = weekId;
      return pv;
    },
    apply: (s2, pv) => {
      changePlan({ type: "days", days: s2.n, preferredWeekdays: s2.days, weekId: pv.weekId }, { resetLayout: true });
      return s2.n === ctx.n ? tp("plan.weekdays.done") : tp("plan.days.done", { n: s2.n, date: pv.weekId === thisWeek ? "today" : M.fmtDateKey(pv.weekId) });
    },
  });
  return sheet;
}

// ---- Block length
// The recommended range for the level is advice: every length can be picked.
function blockSheet(ctx){
  const cur = ctx.s.blockWeeks;
  const st = { n: null };
  const rec = G.recommendedBlockWeeks(ctx.key, ctx.s.tier);
  const recLine = n => !rec ? "" : `<p class="xs muted2 prog-rec">${esc(tp("plan.block.recommended", { level: tierName(ctx.s.tier).toLowerCase(), min: rec.min, max: rec.max }))}${
    n < rec.min || n > rec.max ? ` ${esc(tp("plan.block.outside"))}` : ""}</p>`;
  openPlanSheet({ title: tp("plan.pick.block"), st, anchor: "#prog-block",
    body: s2 => `<p class="xs muted2">${esc(tp("plan.block.range", { min: MIN_BLOCK, max: MAX_BLOCK }))}</p>${recLine(s2.n || cur)}
      <div class="prog-pills" role="radiogroup" aria-label="${esc(tp("plan.pick.block"))}">${Array.from({ length: MAX_BLOCK - MIN_BLOCK + 1 }, (_, i) => i + MIN_BLOCK).map(n => {
        const on = (s2.n || cur) === n;
        return `<button class="pill ${on ? "active" : ""}" role="radio" aria-checked="${on}" data-weeks="${n}">${n} wk</button>`;
      }).join("")}</div>`,
    wire: (el, s2, draw) => el.querySelectorAll("[data-weeks]").forEach(b => { b.onclick = () => { const n = Number(b.dataset.weeks); s2.n = n === cur ? null : n; draw(`[data-weeks="${n}"]`); }; }),
    preview: s2 => s2.n ? M.blockLengthPreview({ program: ctx.program, tier: ctx.s.tier, pos: ctx.pos, thisWeek: thisWeekId(), n: s2.n }) : null,
    apply: s2 => {
      changePlan({ type: "blockLength", weeks: s2.n });
      return tp("plan.block.done", { n: s2.n, date: M.fmtDateKey(G.addWeeks(thisWeekId(), 1)) });
    },
  });
}

// Classic-week users change level and days through the standard week (D24).
function classicFirst(){
  const offer = templateOfferNow();
  openSheet({ title: tp("offer.title"), body: `<p class="small lh">${esc(tp("offer.classicDays"))}</p>`,
    actions: [{ label: tp("offer.accept"), kind: "primary", onClick: () => { setTimeout(() => offerSheet(), 0); } }, { label: tp("common.cancel"), kind: "ghost" }].slice(offer ? 0 : 1) });
}

// ---------------------------------------------------------------- handlers
export function attachPlan(ctx){
  const q = s => document.querySelector(s);
  const go = q(".prog-changeplan");
  if(go) go.onclick = () => { const el = q("#prog-plan"); if(el) el.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }); const f = q("#prog-plan .prog-row"); if(f) f.focus({ preventScroll: true }); };
  const re = q(".prog-race-edit");
  if(re) re.onclick = () => openSettingsRow("raceDate");
  const cw = q(".prog-changeweek");
  if(cw) cw.onclick = () => openChangeWeek(ctx);
  const yes = q(".prog-offer-yes");
  if(yes) yes.onclick = () => offerSheet(ctx);
  const no = q(".prog-offer-no");
  if(no) no.onclick = () => {
    const before = planSnapshot();
    dismissTemplateOffer();
    pushUndo({ kind: "plan", before, after: planSnapshot(), anchor: "#prog-week" });
    rerender("#prog-week");
    undoSnack(tp("offer.dismissed"));
  };
  const ps = settingsFor(), classic = ps.templateSet === "classic";
  attachFinishedCard(openProgramSheet, () => rerender("#prog-root"));
  document.querySelectorAll("[data-plan]").forEach(b => {
    b.onclick = () => {
      const id = b.dataset.plan;
      if(id === "program") return programSheet(ctx);
      if(id === "version") return versionSheet(ctx);
      if(id === "mode") return programSheet(ctx, ["crossfit", "crossfitClass"], tp("settings.row.mode"));
      if(classic && (id === "tier" || id === "days" || id === "strengthTier" || id === "runTier")) return classicFirst();
      if(id === "tier" || id === "strengthTier" || id === "runTier") return levelSheet(ctx, id);
      if(id === "days") return daysSheet(ctx);
      if(id === "block") return blockSheet(ctx);
    };
  });
}
