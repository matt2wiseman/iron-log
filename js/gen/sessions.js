// Sessions for a date and the plain-text plan export (engine.md §j, D34).
// sessionsForDate replaces js/engine/sessions.js buildDaySessions /
// dayAccessories / dayConditioning.
import { dataOf } from "./context.js";
import * as A from "./adjacency.js";
import { positionAt, settingsAt, dayLayoutFor } from "./position.js";
import { trainingMaxes } from "./tm.js";
import { paces as pacesFor, latestTimeTrial } from "./paces.js";
import { activeSwaps, findSwap, swapKey, upgradeSwapKeys, resolveSwapEstimate, hasEquipment } from "./swaps.js";
import { expandEquipment } from "./equipment.js";
import { swapMovements, condSwapKey } from "./cond-swap.js";
import { prescribeLift, prescribeAccessory, prescribeSkill, prescribeConditioning, prescribeRun, liftBlockFor } from "./prescribe.js";
import { planDateKey, weekIdAt, weekdayOf, dateKeyOf, daysBetween, isDateKey, addDays } from "./dates.js";
import { WEEKDAY_NAMES, memo } from "./util.js";
import { isLinear } from "./progress.js";
import { partsForWeek } from "./course.js";

export const WEEK_LABEL = { W: "Build", D: "Deload", T: "Taper", X: "Test week", R: "Race week" };
const planCache = new Map();

// Candidate id for test-week priority (decision 2).
export const candidateId = (c) => (c.kind === "lift" ? `lift:${c.lift}` : c.kind === "day" ? `day:${c.sessions.join("+")}` : `${c.kind}:${c.key}:${c.part}`);

// Test week with decision 2: a test skipped last block goes ahead of the other
// tests this block (after the program's first priority, e.g. the hyrox time
// trial). The skips repeat with the layout, so odd-numbered blocks give the
// even blocks' skips priority.
export function testWeekPlan(program, rules, library, tier, template, layout, { block = 0, onlyLift, templateSet, data } = {}) {
  const warnOnly = !!(templateSet && program.templateSets?.[templateSet]?.rulesMode === "warnOnly");
  const opts = { ...(templateSet && templateSet !== "standard" ? { templateSet } : {}), warnOnly, ...(onlyLift ? { onlyLift } : {}) };
  const key = `${program.key}|${tier}|${JSON.stringify(layout)}|${templateSet}|${onlyLift}|${data ? "x" : ""}`;
  const plain = memo(planCache, key, () => A.planTestWeek(program, rules, library, tier, template, layout, opts));
  if (!(block % 2) || !plain.skipped.length) return { ...plain, priority: [] };
  const first = plain.skipped.map(candidateId);
  const prioritised = memo(planCache, key + "|p", () => planTestWeekFirst(program, rules, library, tier, template, layout, opts, first));
  return { ...prioritised, priority: first };
}

// planTestWeek with `first` candidates moved to the front.
function planTestWeekFirst(program, rules, library, tier, template, layout, opts, first) {
  const tw = program.testWeek || {};
  const prio = tw.priority || ["day", "lift", "run", "cond"];
  const p2 = { ...program, testWeek: { ...tw, priority: prio } };
  const orig = A.testCandidates;
  // Reorder by wrapping the priority: candidates in `first` sort ahead of the rest.
  const days0 = A.resolveWeek(p2, tier, template, layout, { odd: true });
  const cands = opts.onlyLift ? A.liftTestCandidates(p2, tier, template, days0, opts.onlyLift) : orig(p2, tier, template, days0);
  // The program's first priority (hyrox: the time trial) stays first; last
  // block's skipped tests come next, then the rest in the usual order.
  const rank = (c) => (c.kind === prio[0] ? 0 : first.includes(candidateId(c)) ? 1 : 2);
  const ordered = cands.map((c, i) => ({ c, i })).sort((a, b) => rank(a.c) - rank(b.c) || prio.indexOf(a.c.kind) - prio.indexOf(b.c.kind) || a.i - b.i).map((x) => x.c);
  // Re-run the planner's acceptance loop on this order.
  const prevDays = A.resolveWeek(p2, tier, template, layout, { odd: true });
  const prev = A.tagWeek(p2, rules, library, tier, prevDays, "W", { odd: true }, opts);
  let days = days0;
  const evalX = (d) => A.evaluateWeek(p2, rules, tier, A.tagWeek(p2, rules, library, tier, d, "X", {}, opts), { weekType: "X", prev, warnOnly: opts.warnOnly });
  const blocksOf = (iss) => new Set(iss.filter((i) => i.severity === "block").map((i) => `${i.ruleId}|${i.a}|${i.b}|${i.days}`));
  let base = blocksOf(evalX(days));
  const tested = [], skipped = [];
  const tryOn = (d, c) => {
    const next = A.applyCandidate(p2, tier, d, c);
    const iss = evalX(next);
    return { next, iss, nb: [...blocksOf(iss)].filter((k) => !base.has(k)) };
  };
  for (const c0 of ordered.filter((c) => !opts.onlyLift || (c.kind === "lift" && c.lift === opts.onlyLift))) {
    // A session moved for an earlier test keeps its other test parts with it.
    const at = c0.kind === "day" ? c0.day : days.findIndex((d) => d.some((x) => x.key === c0.key));
    const c = { ...c0, day: at };
    let r = tryOn(days, c), cc = c;
    // Audit M3: a lift skipped last block whose clash is built into the
    // layout moves its session to another day of the test week (a training
    // day first, as an extra session, then a rest day) where it fits.
    if (r.nb.length && c.kind === "lift" && first.includes(candidateId(c))) {
      const order = [...days.keys()].filter((d) => d !== c.day).sort((a, b) => (days[b].length > 0) - (days[a].length > 0) || Math.abs(a - c.day) - Math.abs(b - c.day));
      for (const d of order) {
        const entry = days[c.day].find((x) => x.key === c.key);
        if (!entry || entry.testParts?.size) break;   // never split a session already testing something
        const moved = days.map((x, i) => (i === c.day ? x.filter((y) => y !== entry) : i === d ? [...x, { ...entry, movedFrom: c.day }] : x));
        const m = tryOn(moved, { ...c, day: d });
        if (!m.nb.length) { r = m; cc = { ...c, day: d, movedFrom: c.day }; break; }
      }
    }
    if (r.nb.length) { skipped.push({ ...c, because: r.nb[0].split("|")[0] }); continue; }
    days = r.next; base = blocksOf(r.iss); tested.push(cc);
  }
  return { days, tagged: A.tagWeek(p2, rules, library, tier, days, "X", {}, opts), prev, tested, skipped };
}

const COND_NAMES = { conditioning: "Conditioning", run: "Run", erg: "Erg", station: "Station work", sim: "Race simulation" };
function partName(program, part, rx, ex, exercise) {
  if (rx.name) return rx.name;
  if (part.kind === "run") return rx.run === "timeTrial" ? "Time Trial" : "Run";
  if (part.kind === "conditioning") {
    const c = program.conditioning?.[part.template] || {};
    if (c.name || c.label) return c.name || c.label;
    if (c.type === "run") return rx.isTest ? "Time Trial" : "Run";
    if ((c.exercises || []).length === 1 && ex) return ex.name;
    return COND_NAMES[c.type] || "Conditioning";
  }
  if (part.kind === "note") return "Note";
  return ex?.name || exercise || part.id;
}

// Race week (Hyrox, audit S4): the R week, and the 5 days before a race early
// in the week, follow hyxRaceWeek.days by days to the race (crossfit-hyrox.md
// B: day 1 and day 3 touches, rest the day before, nothing hard in the last
// 48 h). Days not listed are rest. Null outside that window.
function raceDayFor(program, s, pos, dateKey) {
  const days = program.conditioning?.hyxRaceWeek?.days;
  const rd = s.raceDate ? (isDateKey(s.raceDate) ? s.raceDate : dateKeyOf(s.raceDate)) : null;
  if (!days || !rd || !program.sessions?.hyxRaceDay) return null;
  const toRace = daysBetween(dateKey, rd);
  if (!(pos.weekType === "R" && Math.abs(toRace) <= 6) && !(toRace > 0 && toRace <= 5)) return null;
  const e = days[String(toRace)];
  return { toRace, entry: e ? { ...e, toRace } : null };
}

// A max for a lift with none of its own (audit M2, D20): the LIB ratio from
// a lift that has one (pause squat = 0.88 x back squat), else the parent
// lift's max x the variant's loadFactor. Flagged as an estimate.
function variationEstimate(program, part, exercise, tms, { data, bodyweightKg }) {
  const r = resolveSwapEstimate(exercise, tms, { data, bodyweightKg });
  if (r.estimate?.kind === "ratio" && r.estimate.kg > 0) return { kg: r.estimate.kg, estimate: true, from: r.estimate.fromId };
  const v = part.variant ? program.variants?.[part.variant] : null;
  const parent = program.lifts?.[v?.parentLift ?? part.lift]?.exercise;
  if (v && parent && parent !== exercise && tms[parent]?.kg > 0) return { kg: Math.round(tms[parent].kg * (v.loadFactor ?? 1) * 10) / 10, estimate: true, from: parent };
  return null;
}

// Exercise id a lift part trains this block (before swaps).
function liftExercise(program, part, bi) {
  if (part.variant) return program.variants?.[part.variant]?.exercise ?? null;
  return bi.block?.exercise ?? program.lifts?.[part.lift]?.exercise ?? (bi.skillKey ? program.skillBlocks?.[bi.skillKey]?.exercise : null) ?? null;
}

// Every exercise a lift part can train at a tier, across its block rotation.
export function liftExercises(program, tier, part, { templateSet } = {}) {
  const n = program.tiers[tier]?.lifts?.[part.lift]?.rotation?.length || 1;
  const out = new Set();
  for (let block = 0; block < n; block++) out.add(liftExercise(program, part, liftBlockFor(program, tier, part.lift, part.role, { templateSet, block })));
  return [...out].filter(Boolean);
}

// Models whose maxes change on tests only (§f). Exported so screens that
// list maxes fold them exactly as sessionsForDate does.
export function tmCtxFor(program) {
  const byEx = {};
  for (const b of Object.values(program.blocks || {})) if (b.exercise && (b.model === "percent" || b.model === "addedLoad")) byEx[b.exercise] = { testsOnly: true };
  for (const [k, l] of Object.entries(program.lifts || {})) if (l.exercise && l.bodyHalf && !byEx[l.exercise]) byEx[l.exercise] = { half: l.bodyHalf };
  return (ex) => byEx[ex] || null;
}

// sessionsForDate(state, profile, data, logs, date, { dayNotes, now }) (§j).
// `date` is a "YYYY-MM-DD" key or a moment (Sunday from 23:00 shows Monday).
export function sessionsForDate(state, profile, data, logs = [], date, { dayNotes = {}, swaps } = {}) {
  const D = dataOf(data);
  const programKey = state.program;
  const program = D.programs[programKey];
  const dateKey = planDateKey(date);
  const weekId = weekIdAt(dateKey);
  const weekday = weekdayOf(dateKey);
  const s = settingsAt(profile.programs?.[programKey] || {}, state.events || [], weekId);
  const tier = s.tier;
  const templateSet = s.templateSet && s.templateSet !== "standard" ? s.templateSet : undefined;
  const layout = dayLayoutFor(state, s, { data, weekId });
  const template = A.templateFor(program, tier, s.daysPerWeek, templateSet);
  const pos = positionAt(state, logs, dateKey, { settings: profile.programs?.[programKey] || {}, layout, data });
  const notes = typeof dayNotes?.[WEEKDAY_NAMES[weekday]] === "string" ? dayNotes[WEEKDAY_NAMES[weekday]] : "";
  const out = { date: dateKey, weekId, weekday, program: programKey, tier, weekType: pos?.weekType ?? "W", weekIndex: pos?.weekIndex ?? null,
    blockWeeks: pos?.blockWeeks ?? s.blockWeeks, blockId: pos?.blockId ?? null, overdue: !!pos?.overdue, rest: true, notes, sessions: [], notTestedThisBlock: [] };
  // Audit M7: overdue test weeks. `overdueWeeks` counts them; `testOpen` is a
  // build week with last block's test still loggable (staggered: its lifts).
  if (pos?.overdue) out.overdueWeeks = pos.overdueWeeks;
  if (pos?.testOpen) out.testOpen = true;
  if (pos?.testSkipped) out.testSkipped = true;
  if (pos?.courseWeek != null) out.courseWeek = pos.courseWeek;
  if (pos?.staggered) {
    const open = Object.values(pos.perLift).filter((p) => p.testOpen).map((p) => p.lift);
    const late = Object.values(pos.perLift).filter((p) => p.overdue && !p.testOpen && !p.testSkipped).map((p) => p.lift);
    const skippedLifts = Object.values(pos.perLift).filter((p) => p.testSkipped).map((p) => p.lift);
    if (skippedLifts.length) out.skippedLifts = skippedLifts;
    if (open.length) out.testOpenLifts = open;
    if (late.length) out.overdueLifts = late;
  }
  if (!template || !pos) return out;

  // Week days, with the test planner in X weeks.
  const flags = pos.staggered ? { odd: true } : pos.flags;
  let days = A.resolveWeek(program, tier, template, layout, pos.weekType === "W" ? flags : { odd: true });
  const tests = new Map();   // key -> { parts:Set, session:bool }
  const testWeekType = (lift) => (pos.staggered ? pos.perLift[lift]?.weekType : pos.weekType);
  if (!pos.staggered && pos.weekType === "X") {
    const plan = testWeekPlan(program, D.rules, D.library, tier, template, layout, { block: pos.block, templateSet, data });
    days = plan.days;
    out.notTestedThisBlock = plan.skipped.map((c) => ({ id: candidateId(c), kind: c.kind, lift: c.lift ?? null, sessionKey: c.key ?? null, because: c.because }));
    if (plan.priority.length) out.testPriority = plan.priority;
  } else if (pos.staggered) {
    for (const lift of pos.testLifts || []) {
      const plan = testWeekPlan(program, D.rules, D.library, tier, template, layout, { block: pos.perLift[lift].block, onlyLift: lift, templateSet, data });
      for (const c of plan.tested) { const t = tests.get(c.key) || { parts: new Set() }; t.parts.add(c.part); tests.set(c.key, t); }
      out.notTestedThisBlock.push(...plan.skipped.map((c) => ({ id: candidateId(c), kind: c.kind, lift: c.lift ?? null, because: c.because })));
    }
  }
  const tagged = A.tagWeek(program, D.rules, D.library, tier, days.map((d) => d.map((x) => ({ ...x, testParts: x.testParts ?? tests.get(x.key)?.parts }))), pos.staggered ? "W" : pos.weekType, flags, templateSet ? { templateSet } : {});

  // Inputs for prescriptions.
  const tms = trainingMaxes(state, logs, dateKey, { data, ctxFor: tmCtxFor(program), bodyweightKg: profile.bodyweightKg ?? null });
  const tt = latestTimeTrial(logs, dateKey);
  const runGoal = profile.runGoal || null;
  const hyroxGoalSec = profile.programs?.hyrox?.hyrox?.goalSec ?? null;
  const paces = runGoal || tt ? pacesFor(runGoal || tt, tt, { hyroxGoalSec }) : null;
  // A "postpone the test" entry (ux §4.4) is not an exercise swap.
  const swapsIn = upgradeSwapKeys(swaps || activeSwaps(state), programKey, { data });
  const allSwaps = swapsIn.filter((sw) => sw.testMode !== "postpone");
  const postponeSwaps = swapsIn.filter((sw) => sw.testMode === "postpone");
  const loadSet = s.loadSet || (profile.sex === "female" ? "women" : "men");
  const hyroxDivision = s.hyrox?.division ?? null;
  const runTier = s.runTier || tier;
  const gear = expandEquipment(profile.equipment);

  const race = raceDayFor(program, s, pos, dateKey);
  if (race) {
    out.daysToRace = race.toRace;
    const part = program.sessions.hyxRaceDay.parts[0];
    const rx = race.entry && prescribeConditioning(part, { program, tier, pos, weekType: "R", tested: false, logs, paces, library: D.library, loads: D.loads, loadSet,
      runTier, runGoal, bodyweightKg: profile.bodyweightKg ?? null, templateSet, hyroxDivision, raceDay: race.entry });
    if (rx) out.sessions.push({ sessionKey: "hyxRaceDay", entryKey: `race:${race.toRace}`, visit: 1, boutVisit: 1, label: rx.name, kind: race.toRace === 0 ? "race" : "easy",
      testSession: false, tags: [race.toRace === 0 ? "raceSim" : "aerobicEasy"],
      parts: [{ slotId: `${programKey}:hyxRaceDay:${part.id}`, partId: part.id, kind: "conditioning", lift: null, role: null, exercise: rx.exercise, name: rx.name, isTest: false, prescription: rx }] });
    out.rest = out.sessions.length === 0;
    return out;
  }
  // The day before a lower-body test (R10, audit P8): hard leg or glycolytic
  // conditioning becomes an easy flush.
  const lowerTestOn = (d) => (tagged[d] || []).some((x) => {
    const sess = program.sessions[x.session];
    const parts = sess ? A.partsForTier(sess, tier) : [];
    const testParts = x.testParts ?? tests.get(x.key)?.parts;
    return parts.some((p) => p.kind === "lift" && program.lifts?.[p.lift]?.bodyHalf === "lower" && (testParts?.has(p.id) || (x.testSession && (p.role === "test" || p.test))));
  });
  const beforeLowerTest = !pos.staggered && pos.weekType === "X" && weekday < 6 && lowerTestOn(weekday + 1);
  // The week's run parts, for the hybrid weekly quality cap (audit M4).
  const weekRuns = program.runTiers ? tagged.flat().flatMap((x) => (program.sessions[x.session] ? A.partsForTier(program.sessions[x.session], tier) : []).filter((p) => p.kind === "run")) : null;
  const dayEntries = tagged[weekday] || [];
  dayEntries.forEach((x, visitIdx) => {
    const session = program.sessions[x.session];
    if (!session) return;
    const testSession = !!x.testSession;
    const parts = [];
    for (const part of partsForWeek(A.partsForTier(session, tier), pos.courseWeek)) {
      const slotId = `${programKey}:${x.session}:${part.id}`;
      const lift = part.lift;
      const wt = pos.staggered ? (lift ? testWeekType(lift) ?? "W" : "W") : pos.weekType;
      const liftPos = pos.staggered ? (lift && pos.perLift[lift]) || { ...pos, weekIndex: 0, layout: "W", block: 0 } : pos;
      // "Postpone the test" on Today (ux §4.4): a today swap with testMode
      // "postpone" makes this test part normal training for that date.
      const postponed = part.kind === "lift" && wt === "X" && !!postponeSwaps.length && !!findSwap(postponeSwaps, { key: swapKey(part, "program"), sessionKey: x.session, date: dateKey });
      const tested = !postponed && (wt === "X") && (x.testParts?.has(part.id) || (testSession && (part.role === "test" || part.test)));
      const ctxBase = { program, tier, pos: liftPos, weekType: wt, tested, logs, paces, library: D.library, loads: D.loads, loadSet, runTier, runGoal,
        courseWeek: pos.courseWeek ?? null, bodyweightKg: profile.bodyweightKg ?? null, templateSet, hyroxDivision, beforeLowerTest, emphasis: s.emphasis, weekRuns, tmOf: (id) => tms[id]?.kg ?? null,
        swapFor: (k) => findSwap(allSwaps, { key: k, sessionKey: x.session, date: dateKey })?.exercise ?? null };
      let rx = null, exercise = part.exercise ?? null, swapped = null;
      if (part.kind === "lift") {
        const bi = liftBlockFor(program, tier, lift, part.role, { templateSet, block: liftPos.block || 0 });
        const def = liftExercise(program, part, bi);
        const sw = findSwap(allSwaps, { key: swapKey(part, "program"), sessionKey: x.session, date: dateKey });
        exercise = sw?.exercise ?? def;
        if (sw) swapped = { from: def, swapId: sw.id, scope: sw.scope };
        if (!bi.block && bi.skillKey) rx = prescribeSkill({ skill: bi.skillKey }, { ...ctxBase });
        else if (bi.block) {
          // A course finds its own weights: a max from years ago is no guide.
          const tmx = bi.block.lp?.byWeek ? null : tms[exercise] ?? variationEstimate(program, part, exercise, tms, { data, bodyweightKg: profile.bodyweightKg ?? null });
          rx = prescribeLift(part, { ...ctxBase, blockInfo: bi, ex: D.library.byId[exercise], tm: tmx?.kg ?? null, exerciseId: exercise });
          if (rx && tmx?.estimate) {
            rx.estimated = true;
            // The Lifts tab lists this estimate for a lift with no max of its own.
            if (!tms[exercise] && tmx.kg > 0) Object.assign(rx, { estimateKg: tmx.kg, estimateFrom: tmx.from ?? null });
          }
        }
      } else if (part.kind === "accessory") {
        const sw = findSwap(allSwaps, { key: swapKey(part, "program"), altKeys: [swapKey(part, "session", x.session)], sessionKey: x.session, date: dateKey });
        exercise = sw?.exercise ?? part.exercise;
        if (sw) swapped = { from: part.exercise, swapId: sw.id, scope: sw.scope };
        rx = prescribeAccessory(part, { ...ctxBase, ex: D.library.byId[exercise], tm: tms[exercise]?.kg ?? null });
      } else if (part.kind === "skill") rx = prescribeSkill(part, ctxBase);
      else if (part.kind === "conditioning" || part.kind === "run") {
        rx = part.kind === "run" ? prescribeRun(part, ctxBase) : prescribeConditioning(part, ctxBase);
        exercise = part.kind === "run" ? exercise : rx?.exercise ?? null;
        // A movement swapped inside it (ux §4.3): text and amounts rewritten.
        if (rx) ({ rx, exercise, swapped } = swapMovements(part, rx, { program, library: D.library,
          find: (id) => findSwap(allSwaps, { key: condSwapKey(id), altKeys: [condSwapKey(id, "session", x.session, part.id)], sessionKey: x.session, date: dateKey }) }));
      }
      else if (part.kind === "note" && (!part.needs || hasEquipment({ equipment: [part.needs] }, gear))) rx = { kind: "note", text: part.text };
      if (!rx) continue;
      const ex = D.library.byId[exercise];
      // Cues belong to the move they were written for. An accessory's always
      // describe that exercise. A main lift's are mostly about the sets
      // ("triples, full range") and carry over, but not from a pull-up ("dead
      // hang to chin over bar") to the machine or dumbbell lift put in for it.
      if (rx.style && swapped && (part.kind === "accessory" || (part.kind === "lift" && !!D.library.byId[swapped.from]?.bodyweight !== !!ex?.bodyweight))) rx = { ...rx, style: null };
      if (pos.courseWeek != null && (part.kind === "lift" || part.kind === "accessory")) rx = { ...rx, courseWeek: pos.courseWeek };
      parts.push({ slotId: rx.isTest ? `${slotId}:test` : slotId, partId: part.id, kind: part.kind, lift: lift ?? null, role: rx.role ?? part.role ?? null, exercise,
        name: partName(program, part, rx, ex, exercise),
        ...(swapped ? { swapped } : {}), ...(postponed ? { postponed: true } : {}), ...(pos.staggered ? { weekType: wt } : {}), isTest: !!rx.isTest, prescription: rx });
    }
    if (!parts.length) return;
    // boutVisit: the template's visit (1 = AM / first, 2 = PM), from the entry's origin "day:visit".
    const boutVisit = Number(/^\d+:(\d+)$/.exec(String(x.origin || ""))?.[1]) || 1;
    out.sessions.push({ sessionKey: x.session, entryKey: x.key, visit: visitIdx + 1, boutVisit, label: A.sessionLabel(session, tier) || x.session, kind: session.kind || null,
      testSession, tags: [...(x.tags || [])], ...(x.movedFrom != null ? { movedFrom: x.movedFrom } : {}), parts });
  });
  out.rest = out.sessions.length === 0;
  return out;
}

// Tests postponed on Today (ux §4.4): "Still to do this week". For each
// "postpone the test" record made on an earlier day of `date`'s week, the
// original test part as it was planned that day (with that day's today-only
// swaps for the slot left out, so it tests the original). A test logged on
// another day of the week drops out; one logged on `date` stays, so its card
// shows as logged. Returns [{ fromDate, sessionKey, entryKey, label, part, swapId }].
export function stillToDo(state, profile, data, logs = [], date, opts = {}) {
  const D = dataOf(data);
  const dateKey = planDateKey(date);
  const weekId = weekIdAt(dateKey);
  const all = upgradeSwapKeys(opts.swaps || activeSwaps(state), state.program, { data });
  const postponed = all.filter((sw) => sw.testMode === "postpone" && sw.scope === "today" && sw.date && sw.date < dateKey && weekIdAt(sw.date) === weekId);
  const out = [];
  for (const pp of postponed) {
    const sameSlot = (sw) => sw.scope === "today" && sw.date === pp.date && sw.key === pp.key && (!pp.sessionKey || !sw.sessionKey || sw.sessionKey === pp.sessionKey);
    const day = sessionsForDate(state, profile, data, logs, pp.date, { ...opts, swaps: all.filter((sw) => !sameSlot(sw)) });
    for (const x of day.sessions) {
      if (pp.sessionKey && x.sessionKey !== pp.sessionKey) continue;
      const def = D.programs[state.program]?.sessions[x.sessionKey] || D.programs[state.program]?.sessions[String(x.sessionKey).replace(/~\d+$/, "")];
      const part = x.parts.find((p) => { const raw = p.isTest && p.kind === "lift" && def?.parts.find((q) => q.id === p.partId); return raw && swapKey(raw, "program") === pp.key; });
      if (!part) continue;
      const done = logs.some((l) => l && l.isTest && l.programKey === state.program && (l.lift === part.lift || l.slot === part.lift)
        && weekIdAt(dateKeyOf(l.planDate || l.date)) === weekId && dateKeyOf(l.planDate || l.date) !== dateKey);
      if (!done && !out.some((o) => o.part.slotId === part.slotId)) out.push({ fromDate: pp.date, sessionKey: x.sessionKey, entryKey: x.entryKey, label: x.label, part, swapId: pp.id });
    }
  }
  out.push(...openTests(state, profile, data, logs, dateKey, opts).filter((o) => !out.some((p) => p.part.slotId === o.part.slotId)));
  return out;
}

// Audit M7: from the second overdue week the plan is a normal build week, and
// last week's test parts (the overdue test week's) stay loggable here until
// one is logged or the week ends. Logged on this date, an item stays so its
// card shows as logged. Items carry `open: true`.
function openTests(state, profile, data, logs, dateKey, opts) {
  const day = sessionsForDate(state, profile, data, logs, dateKey, opts);
  const lifts = day.testOpen ? null : day.testOpenLifts;
  if (!day.testOpen && !lifts?.length) return [];
  const weekId = weekIdAt(dateKey);
  const prevWeek = addDays(weekId, -7);
  const sameTest = (l, part) => l && l.isTest && l.programKey === state.program
    && (part.lift ? l.lift === part.lift || l.slot === part.lift : String(l.exerciseId || "").replace(/:test$/, "") === part.slotId.replace(/:test$/, ""));
  // A test postponed last week is still that week's test here.
  const swaps = upgradeSwapKeys(opts.swaps || activeSwaps(state), state.program, { data }).filter((sw) => sw.testMode !== "postpone");
  const out = [];
  for (let i = 0; i < 7; i++) {
    const from = addDays(prevWeek, i);
    for (const x of sessionsForDate(state, profile, data, logs, from, { ...opts, swaps }).sessions) for (const part of x.parts) {
      if (!part.isTest || (lifts && !lifts.includes(part.lift))) continue;
      const done = logs.some((l) => sameTest(l, part) && weekIdAt(dateKeyOf(l.planDate || l.date)) === weekId && dateKeyOf(l.planDate || l.date) !== dateKey);
      if (!done && !out.some((o) => o.part.slotId === part.slotId)) out.push({ fromDate: from, sessionKey: x.sessionKey, entryKey: x.entryKey, label: x.label, part, open: true });
    }
  }
  return out;
}

// unitOptions(exercise) (UX): log units from LIB repUnit; ergs default to calories.
export function unitOptions(exerciseId, { data } = {}) {
  if (exerciseId === "run") return { options: ["m", "s"], default: "m" };
  const ex = dataOf(data).library.byId[exerciseId];
  if (!ex) return { options: ["reps"], default: "reps" };
  if ((ex.equipment || []).includes("erg")) return { options: ["cal", "m", "s"], default: "cal" };
  if (ex.repUnit === "m") return { options: ["m", "s"], default: "m" };
  if (ex.repUnit === "s") return { options: ["s"], default: "s" };
  return { options: ["reps"], default: "reps" };
}

// Plain ASCII, as js/engine/copytext.js asciiSafe.
export const asciiSafe = (text) => text.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-").replace(/·/g, "-").replace(/×/g, "x").replace(/[^\x00-\x7F\n]/g, "");

// planText(state, profile, data, logs, date, { dayNotes }) (D34): the day's
// plan as plain text, laid out like "Copy workout", notes first.
export function planText(state, profile, data, logs, date, opts = {}) {
  const D = dataOf(data);
  const day = sessionsForDate(state, profile, data, logs, date, opts);
  const program = D.programs[state.program];
  const title = day.sessions.map((x) => x.label).join(" + ");
  // Beginners have no blocks, only a check-in (ux §6.4, as Program and Today say).
  const linear = isLinear(profile.programs?.[state.program]);
  const wk = linear ? (day.weekType === "X" ? `Check-in week${day.testSkipped ? " (skipped)" : day.overdue ? " (overdue)" : ""}` : day.testOpen ? "Check-in still open" : day.weekType === "D" ? "Lighter week" : "")
    : day.weekIndex != null ? `Week ${day.weekIndex + 1} of ${day.blockWeeks}${day.testOpen ? " (test still open)" : day.weekType !== "W" ? ` (${WEEK_LABEL[day.weekType]}${day.testSkipped ? ", skipped" : day.overdue ? ", overdue" : ""})` : ""}` : "";
  const head = `${WEEKDAY_NAMES[day.weekday]} Workout${title ? ` - ${title}` : ""}\n${program.name || state.program}${wk ? ` - ${wk}` : ""}`;
  const parts = [head];
  if (day.notes.trim()) parts.push(`Warm-up & rehab:\n${day.notes.trim()}`);
  const lines = [];
  const multi = day.sessions.length > 1;
  day.sessions.forEach((x) => {
    if (multi) lines.push(`${x.label}:`);
    for (const p of x.parts) lines.push(p.kind === "note" ? p.prescription.text : `${p.name}${p.swapped ? ` (for ${D.library.byId[p.swapped.from]?.name ?? p.swapped.from})` : ""}${p.prescription.text ? ` - ${p.prescription.text}` : ""} (planned)`);
  });
  if (!lines.length) lines.push("Rest day");
  parts.push(lines.join("\n"));
  if (day.notTestedThisBlock.length && day.weekType === "X") parts.push(`${linear ? "Not in this check-in" : "Not tested this block"}: ${day.notTestedThisBlock.map((c) => c.lift || c.sessionKey || c.id).join(", ")}`);
  return asciiSafe(parts.join("\n\n"));
}
