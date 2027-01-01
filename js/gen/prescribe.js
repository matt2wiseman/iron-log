// Prescriptions (engine.md §d): what each part of a session asks for in a
// given week. Pure; the caller passes the week position, training maxes,
// logs, paces and swaps.
import { dataOf } from "./context.js";
import { allocatePhases } from "./phases.js";
import { effectiveBlock, phaseAt, blockRir } from "./planner.js";
import { loadPct, prescribeKg, roundDown, incrementFor, setRir, EMPTY_BAR_KG, testTargetKg } from "./loadtable.js";
import { daysBetween, dateKeyOf } from "./dates.js";
import { liftBlockKey } from "./adjacency.js";
import { fillPaceTokens, mmss } from "./paces.js";
import { testRir } from "./tm.js";
import { r05, clamp } from "./util.js";

export const FIND_RIR = 3;
const pick = (v, k) => (Array.isArray(v) ? v[Math.min(k, v.length - 1)] : v);
// A rep range prints low-high (audit C2).
const repsText = (r) => (Array.isArray(r) ? `${Math.min(...r)}-${Math.max(...r)}` : String(r));
const repsLo = (r) => (Array.isArray(r) ? r[0] : typeof r === "string" ? parseInt(r, 10) || 8 : r);
const repsHi = (r) => (Array.isArray(r) ? r[r.length - 1] : repsLo(r));
// 1 decimal, or 2 for quarter-kilo plate steps (101.25 kg).
const kgText = (kg) => { const q = Math.round(kg * 4) / 4; return `${Math.abs(q - kg) < 1e-6 ? q : Math.round(kg * 10) / 10}kg`; };

// The lift block for a part this block (rotation by block number), resolving `inherits`.
export function liftBlockFor(program, tier, lift, role, { templateSet, block = 0 } = {}) {
  const t = program.tiers[tier];
  const rot = t.lifts?.[lift]?.rotation;
  let key = rot?.length ? rot[((block % rot.length) + rot.length) % rot.length] : liftBlockKey(program, tier, lift, role, templateSet && templateSet !== "standard" ? { templateSet } : {});
  let b = key ? program.blocks[key] : null;
  if (b?.inherits && program.blocks[b.inherits]) b = { ...program.blocks[b.inherits], ...b };
  const skillKey = !b ? t.lifts?.[lift]?.skillBlock : null;
  return { key, block: b ? effectiveBlock(b, tier) : null, skillKey };
}

// Build-week context of a week position.
export const weekCtx = (pos) => {
  const nW = [...(pos.layout || "W")].filter((c) => c === "W").length || 1;
  const builds = [...(pos.layout || "W").slice(0, pos.weekIndex + 1)].filter((c) => c === "W").length;
  return { nW, j: Math.max(0, builds - 1), p: nW === 1 ? 1 : Math.max(0, builds - 1) / (nW - 1) };
};

// A falling rep array in a phase ([6, 5]) is a ramp across its weeks, not a
// range (audit C2); a rising one ([6, 8]) stays a double-progression range.
const repsAt = (r, k, n) => (Array.isArray(r) && r[0] > r[r.length - 1] ? r[n === 1 ? 0 : Math.round((k * (r.length - 1)) / (n - 1))] : r);

// Heavy row for build week j (rirLoad / percent / addedLoad phases).
function phaseRow(block, alloc, j, nW) {
  const { index: pi, k, n } = phaseAt(alloc, j);
  const ph = block.phases[pi];
  const ramp = (r) => r05(r.start + (r.end - r.start) * (n === 1 ? 0.5 : k / (n - 1)));
  let rir = null;
  if (ph.topSet?.rir) rir = typeof ph.topSet.rir === "number" ? ph.topSet.rir : ramp(ph.topSet.rir);
  else if (ph.rir) rir = typeof ph.rir === "number" ? ph.rir : ramp(ph.rir);
  else if (block.rir) rir = blockRir(block.rir, j, nW);
  const pct = ph.pctStart != null ? ph.pctStart + ((ph.pctEnd ?? ph.pctStart) - ph.pctStart) * (n === 1 ? 1 : k / (n - 1)) : null;
  const phRir = ph.rir == null ? null : typeof ph.rir === "number" ? ph.rir : ramp(ph.rir);
  return { ph, pi, k, n, rir, phRir, pct, sets: pick(ph.sets ?? ph.backoff?.sets ?? 3, k), reps: ph.topSet?.reps ?? repsAt(ph.reps, k, n) };
}

// One lift part. ctx = { program, tier, pos, role, tested, tm, bodyweightKg, ex, weekType, logs, templateSet, liftKey }.
export function prescribeLift(part, ctx) {
  const rx = loadedLift(part, ctx);
  return ctx.ex?.bodyweight && !ctx.ex?.addedLoad ? bodyweightLift(rx, ctx.ex) : rx;
}

// A main lift done as a bodyweight move (push-ups for the bench press in a
// gym without a bar) has no weight to find, and a fixed 3 x 5 is too easy for
// one person and too hard for the next. So: the week's sets, each to a couple
// of reps short of failure, and a test is one all-out set.
function bodyweightLift(rx, ex) {
  const { top, backoff, find, pct, style, ...rest } = rx;
  const out = { ...rest, model: "bodyweight", loadMode: "bodyweight", kg: null, reps: null, amrap: true, perSide: !!ex.perSide,
    sets: rx.isTest ? 1 : rx.sets, rir: rx.isTest ? null : clamp(rx.rir ?? 2, 1, 5), ...(rx.isTest ? { testProtocol: "amrap" } : {}) };
  return { ...out, text: liftText(out) };
}

function loadedLift(part, ctx) {
  const { program, tier, pos, tm, ex } = ctx;
  const { block } = ctx.blockInfo;
  const weekType = ctx.weekType;
  const role = ctx.tested ? "test" : part.role === "test" ? "heavy" : part.role;
  // A course's own words, for barbell lifts: how to find a first weight, else
  // the warm-up, with how to do the lift while it's new.
  const barbell = (ex?.equipment || []).includes("barbell");
  const cueFor = (first) => (ctx.courseWeek == null || !barbell ? null : [first ? part.detailFind : part.detail, part.how].filter(Boolean).join(" ") || null);
  const style = (s) => s || null;
  const model = tier === "beginner" && block.beginnerModel ? block.beginnerModel : block.model;
  const lm = ex?.bodyweight && ex?.addedLoad ? "addedLoad" : ex?.loadMode === "rir" ? "rir" : "tm";
  const base = { kind: "lift", lift: part.lift, role, model, loadMode: lm, blockKey: ctx.blockInfo.key, isTest: role === "test" };
  const kgFor = (pct) => {
    if (!tm) return null;
    if (lm === "addedLoad") {
      if (!(ctx.bodyweightKg > 0)) return null;
      const added = roundDown(tm * pct - ctx.bodyweightKg, incrementFor(ex));
      return added > 0 ? added : 0;
    }
    return prescribeKg(tm * pct, ex);
  };
  const finish = (o) => {
    const out = { ...base, ...o };
    // "Find your weight" (§h.2 step 4, audit C6): the rep target at RIR 3.
    if (out.kg == null && !tm && !out.isTest && lm !== "addedLoad") { out.find = true; out.rir = out.top ? out.rir : FIND_RIR; }
    out.text = liftText(out);
    return out;
  };

  // Tests (§d.10)
  if (role === "test") {
    const proto = program.tiers[tier].testProtocol || block.test?.protocol || (block.testType === "repMax" ? "repMax" : "e1rmTopSingle");
    const reps = block.testReps || block.test?.reps || (proto === "repMax" ? 5 : proto === "topTriple" ? 3 : 1);
    const n = proto === "repMax" ? reps : proto === "topTriple" ? 3 : 1;
    // Rounded to the nearest step, not down (audit P1): tm.js reads this
    // exact weight back as the same max.
    let target = !tm ? null : lm === "addedLoad" ? kgFor(loadPct(n, 1)) : Math.max(barFloor(ex, ctx.logs, ctx.exerciseId), testTargetKg(tm, n, incrementFor(ex)));
    // Beginner AMRAP (§d.10, audit S5): one set at the current LP weight plus
    // one increment, not a near-max single.
    if (proto === "amrap") {
      if (model === "lp") {
        const lpr = linearProgression({ ...part, role: "heavy" }, block, ctx);
        const from = lpr.lastKg ?? lpr.kg;
        target = from == null ? null : lpr.lpKg(from + lpr.incNow);
      } else target = kgFor(loadPct(5, 2));
    } else if (model === "lp") {
      // A beginner rep-max check-in is never lighter than the LP work it
      // follows (release QA: "3RM - aim for 80kg" after 3 x 5 @ 100kg, since
      // LP training never moves the max). Floor: LP weight + one increment.
      const lpr = linearProgression({ ...part, role: "heavy" }, block, ctx);
      const from = lpr.lastKg ?? lpr.kg;
      // A course's next weight already has the step up in it.
      const lpTarget = block.lp?.byWeek ? lpr.kg : from == null ? null : lpr.lpKg(from + lpr.incNow);
      if (lpTarget != null) target = target == null ? lpTarget : Math.max(target, lpTarget);
    }
    return finish({ isTest: true, testProtocol: proto, sets: 1, reps, kg: target, style: barbell ? block.test?.style || null : block.test?.styleOther || block.test?.style || null });
  }

  // Double progression lifts (beginner press) use the accessory rule.
  if (model === "double") {
    const ph = block.phases?.[0] || {};
    return finish(doubleProgression({ sets: ph.sets ?? 3, reps: block.progression?.repRange ?? ph.reps ?? [6, 8] }, ex, ctx.logs, { tm, weekType, program, stepKg: block.progression?.stepKg, style: ph.style }));
  }
  if (model === "lp") { const lpr = linearProgression(part, block, ctx); const cue = cueFor(lpr.kg == null); const out = lpWeek(finish(cue ? { ...lpr, style: cue } : lpr), ctx, block, lpr.stageSets); return block.lp?.byWeek ? { ...out, plain: true } : out; }

  const phases = block.phases || [];
  if (!phases.length) return finish({ sets: 3, reps: 5, rir: 2, kg: kgFor(loadPct(5, 2)) });
  const { nW, j } = weekCtx(pos);
  const alloc = allocatePhases(phases, nW);
  const row = phaseRow(block, alloc, j, nW);
  const lf = row.ph.loadFactor ?? 1;
  let sets = row.sets, reps = row.reps, rir = row.rir, pct = row.pct, top = null, backoff = null;
  const percent = model === "percent" || (pct != null && rir == null && lm !== "addedLoad");
  // Audit M4: hybrid emphasis (sets x emphasisScale[emphasis], min 2; the
  // default is balanced) and a lift's setsDelta (deadlift one set fewer).
  const es = block.emphasisScale?.[ctx.emphasis || "balanced"] ?? 1;
  const lo = block.liftOverrides?.[part.lift] || {};
  const adj = (n, min = 2) => (typeof n !== "number" ? n : Math.max(min, Math.round(n * es) + (lo.setsDelta ?? 0)));

  if (role === "volume") {
    const v = { sets: 3, reps: [10, 8], rirStart: 3, rirEnd: 1, ...(block.volume || {}) };
    const t = nW === 1 ? 1 : j / (nW - 1);
    sets = pick(v.sets, 0); reps = Array.isArray(v.reps) ? Math.round(v.reps[0] + (v.reps[v.reps.length - 1] - v.reps[0]) * t) : v.reps;
    rir = r05(v.rirStart + (v.rirEnd - v.rirStart) * t); pct = null;
    if (Array.isArray(v.sets)) sets = Math.round(v.sets[0] + (v.sets[v.sets.length - 1] - v.sets[0]) * t);
    sets = adj(sets);
    return dropWeek(finish({ sets, reps, rir, kg: kgFor(loadPct(reps, rir) * (v.loadFactor ?? 1)), style: v.style || null, ...lighter(v.loadFactor) }), ctx, { kgFor, lf: v.loadFactor ?? 1, block, part });
  }
  const aux = { kgFor, lf, block, part };
  if (row.ph.topSet && role === "heavy") {
    const topKg = kgFor(loadPct(row.ph.topSet.reps, rir) * lf);
    const delta = lo.backoffSetsDelta ?? lo.setsDelta ?? 0;
    const bs = (n) => Math.max(1, Math.round(n * es) + delta);
    top = { sets: 1, reps: row.ph.topSet.reps, rir, kg: topKg };
    if (row.ph.backoff) {
      const bSets = bs(pick(row.ph.backoff.sets ?? 3, row.k));
      const bKg = topKg != null ? prescribeKg(topKg * (1 - (row.ph.backoff.drop ?? 0.1)), ex) : null;
      backoff = { sets: bSets, reps: row.ph.backoff.reps ?? row.ph.topSet.reps, kg: bKg, drop: row.ph.backoff.drop ?? 0.1 };
    } else {
      // Top set then straight work sets at the phase's own RIR (audit P5:
      // "single at RPE 8, then 4 x 2 at RIR 2.5 -> 1.5").
      const bReps = repsLo(row.ph.reps ?? row.ph.topSet.reps), bRir = row.phRir ?? clamp(rir + 1, 1, 4);
      backoff = { sets: bs(pick(row.ph.sets ?? 3, row.k)), reps: bReps, rir: bRir, kg: kgFor(loadPct(bReps, bRir) * lf) };
      if (backoff.kg != null && topKg != null) backoff.kg = Math.min(backoff.kg, topKg);
    }
    return dropWeek(finish({ sets: 1 + backoff.sets, reps: row.ph.topSet.reps, rir, kg: topKg, top, backoff, style: style(row.ph.style), ...lighter(lf) }), ctx, aux);
  }
  if (role === "medium") {
    // block.mediumSetsDelta: extra medium-day sets (audit M5, fitted to the
    // research's weekly hard-set targets).
    sets = adj(Math.max(2, sets - 1 + (block.mediumSetsDelta ?? 0)));
    reps = row.ph.backoff?.reps ?? (row.ph.topSet ? row.ph.reps ?? reps : reps);
    if (percent) pct = pct * 0.9; else rir = clamp((row.phRir ?? rir ?? 2) + 2, 3, 4);
  } else if (role === "light") {
    sets = 3; reps = Math.min(repsLo(reps), 3);
    if (percent) pct = pct * 0.8; else rir = clamp((rir ?? 2) + 4, 5, 7);
  } else sets = adj(sets);
  let kg;
  if (percent) kg = kgFor((pct ?? 0.7) * lf);
  else {
    kg = kgFor(loadPct(repsLo(reps), rir ?? 2) * lf);
    if (role === "light" && tm && kg != null && lm !== "addedLoad") kg = Math.min(kg, prescribeKg(0.75 * tm, ex));
  }
  return dropWeek(finish({ sets, reps, rir: percent ? null : rir, pct: percent ? Math.round((pct ?? 0) * 1000) / 1000 : null, kg, style: style(row.ph.style), ...lighter(lf) }), ctx, aux);
}

// Work made lighter on purpose (a paused or tempo phase) says by how much, so
// an estimated max doesn't read it as lost strength (engine/trend.js).
const lighter = (lf) => (lf > 0 && lf !== 1 ? { loadFactor: lf } : {});

// D / T / X(light) / R adjustments (§d.3 week types). aux = { kgFor, lf,
// block, part } from prescribeLift: kgFor(pct) rounds like the build week
// (added load included) and lf is the phase's loadFactor.
function dropWeek(rx, ctx, aux = {}) {
  const { program, weekType } = ctx;
  const wt = program.weekTypes?.[weekType] || {};
  const reText = (o) => ({ ...o, text: liftText(o) });
  const lf = aux.lf ?? 1;
  const kgAt = (reps, rir) => (aux.kgFor && ctx.tm ? aux.kgFor(loadPct(reps, rir) * lf) : null);
  const noHeavier = (kg, than) => (kg == null ? than : than == null ? kg : Math.min(kg, than));
  if (weekType === "D") {
    // Deload (audit S7): straight sets at the build week's reps, fewer sets,
    // RIR + rirAdd, never heavier than the build week it follows. No top set.
    const reps = rx.backoff?.reps ?? rx.reps;
    const sets = wt.setsDelta != null ? Math.max(2, rx.sets + wt.setsDelta) : Math.max(wt.minSets ?? 2, Math.round(rx.sets * (wt.setsFactor ?? 0.6)));
    const base = rx.rir ?? rx.backoff?.rir ?? null;
    const rir = base != null ? Math.max(base, Math.min(base + (wt.rirAdd ?? wt.rirDelta ?? 3), 15 - repsLo(reps))) : null;
    const out = { ...rx, sets, reps, rir, top: null, backoff: null, deload: true };
    const ref = rx.backoff?.kg ?? rx.kg;
    if (rx.pct != null) { out.pct = Math.round(rx.pct * (wt.pctFactor ?? 0.88) * 1000) / 1000; out.kg = noHeavier(aux.kgFor && ctx.tm ? aux.kgFor(out.pct * lf) : null, ref); }
    else if (rx.kg != null && rir != null) out.kg = noHeavier(kgAt(repsLo(reps), rir), ref);
    return reText(out);
  }
  if (weekType === "T") return reText(taperWeek(rx, ctx, wt, aux, kgAt));
  if (weekType === "X" || weekType === "R") {
    const reps = rx.backoff?.reps ?? rx.reps;
    const rir = rx.rir != null ? Math.max(6, rx.rir + 4) : null;
    const out = { ...rx, sets: Math.max(2, Math.round(rx.sets * 0.5)), reps, rir, top: null, backoff: null, light: true };
    if (rx.kg != null && rir != null) out.kg = noHeavier(kgAt(repsLo(reps), rir), rx.backoff?.kg ?? rx.kg);
    return reText(out);
  }
  return rx;
}

// Taper week (audit P4, research B0): sets x setsFactor, intensity held.
// The heavy role follows block.taper: a top set at its RIR (single at RPE 8;
// elite TT: RPE 8.5, then an RPE 7.5 opener), then the taper's back-offs or
// the build week's back-offs x setsFactor at RIR 3. CF/Hyrox: the second T
// week uses secondTaperWeekSetsFactor.
function taperWeek(rx, ctx, wt, aux, kgAt) {
  const tp = aux.block?.taper;
  const lay = ctx.pos?.layout || "", wi = ctx.pos?.weekIndex ?? 0;
  const nT = [...lay].filter((c) => c === "T").length || 1, tIdx = [...lay.slice(0, wi)].filter((c) => c === "T").length;
  const entry = tp?.weeks?.length ? tp.weeks[Math.max(0, Math.min(tp.weeks.length - 1, tp.weeks.length - nT + tIdx))] : tp;
  const factor = entry?.setsFactor ?? tp?.setsFactor ?? (tIdx >= 1 && wt.secondTaperWeekSetsFactor ? wt.secondTaperWeekSetsFactor : wt.setsFactor ?? 0.5);
  const scale = (n) => Math.max(1, Math.round(n * factor));
  const h = entry?.heavy || tp?.heavy;
  if (rx.role === "heavy" && h?.topSet && rx.kg != null) {
    const delta = aux.block?.liftOverrides?.[aux.part?.lift]?.backoffSetsDelta ?? 0;
    const tRir = h.topSet.rir ?? 2;
    const top = { sets: 1, reps: h.topSet.reps, rir: tRir, kg: kgAt(h.topSet.reps, tRir) ?? rx.top?.kg ?? rx.kg };
    let backoff;
    if (h.backoff) backoff = { sets: Math.max(1, h.backoff.sets + delta), reps: h.backoff.reps, kg: top.kg != null ? prescribeKg(top.kg * (1 - (h.backoff.drop ?? 0.1)), ctx.ex) : null, drop: h.backoff.drop ?? 0.1 };
    else if (h.sets) backoff = { sets: Math.max(1, h.sets + delta), reps: h.reps, rir: h.rir ?? 3, kg: kgAt(h.reps, h.rir ?? 3) };
    else {
      const b = rx.backoff || { sets: Math.max(1, rx.sets - 1), reps: rx.reps };
      backoff = { sets: scale(b.sets), reps: b.reps, rir: 3, kg: kgAt(b.reps, 3) };
    }
    if (backoff.kg != null && top.kg != null) backoff.kg = Math.min(backoff.kg, top.kg);
    return { ...rx, sets: 1 + backoff.sets, reps: top.reps, rir: tRir, kg: top.kg, top, backoff, taper: true };
  }
  if (rx.top && rx.backoff) return { ...rx, sets: 1 + scale(rx.backoff.sets), backoff: { ...rx.backoff, sets: scale(rx.backoff.sets) }, taper: true };
  return { ...rx, sets: scale(rx.sets), taper: true };
}

// The LP track a part belongs to (§d.2: state per (exercise, role)). Tests
// and parts with no role are the heavy (T1) track; old logs have no role.
const lpRole = (r) => (!r || r === "test" ? "heavy" : r);

// Start weight of a volume (T2) track with no max and no logs of its own
// (audit S1): the heavy track's current weight x pct(t2 reps + startRir) /
// pct(t1 reps + startRir), times the variant's loadFactor when the slot is a
// variation of the lift (§d.3 volume row).
function lpSeedFromHeavy(part, stage0, startRir, ctx) {
  const { program, tier } = ctx;
  if (!program || !tier || !part.lift) return null;
  const hb = liftBlockFor(program, tier, part.lift, "heavy", { templateSet: ctx.templateSet }).block;
  const parentId = hb?.exercise ?? program.lifts?.[part.lift]?.exercise ?? null;
  if (!hb || !parentId) return null;
  const parentEx = ctx.library?.byId?.[parentId] ?? (parentId === ctx.exerciseId ? ctx.ex : null);
  const t1 = linearProgression({ lift: part.lift, role: "heavy" }, hb,
    { ...ctx, exerciseId: parentId, ex: parentEx, tm: ctx.tmOf?.(parentId) ?? (parentId === ctx.exerciseId ? ctx.tm : null), noSeed: true });
  const from = t1.lastKg ?? t1.kg;   // the weight last lifted, else the start weight
  if (from == null) return null;
  const variant = part.variant ? program.variants?.[part.variant] : null;
  const lf = variant && ctx.exerciseId !== parentId ? (variant.loadFactor ?? 1) : 1;
  return prescribeKg(from * lf * loadPct(stage0.reps, startRir) / loadPct(t1.lastReps ?? t1.reps, startRir), ctx.ex);
}

// Beginner linear progression (§d.2): a fold over the logs of this exercise
// in this part's role, so the volume track never copies the heavy weight.
// Loads step by the smallest of the LIB increment and the LP increments
// (audit P2: a 2.5 kg "later" increment must not round back to the last
// weight). Two misses on the final stage give an AMRAP retest; the next log
// of the track resets stage 1 to resetFactor x its e1RM x pct(reps + startRir).
// Fly: in the first 3 weeks, last-set AMRAP reps >= target + 5 (or a set
// logged at RIR >= 4) adds two increments.
const FLY_DAYS = 21;

const LIGHTEST_BAR_KG = 5;   // technique bars; anything lighter is a typo
// The lightest a barbell load can go: an empty 20 kg bar, or the lighter bar
// (15 kg, 10 kg) the person has already logged this lift with.
function barFloor(ex, logs, exerciseId) {
  if (!(ex?.equipment || []).includes("barbell")) return 0;
  const id = exerciseId ?? ex.id;
  let floor = EMPTY_BAR_KG;
  for (const l of logs || []) {
    if (!l || l.exercise !== id || !Array.isArray(l.setDetails)) continue;
    for (const s of l.setDetails) if (s.weight >= LIGHTEST_BAR_KG && s.weight < floor) floor = s.weight;
  }
  return floor;
}
export function linearProgression(part, block, ctx) {
  if (block.lp?.byWeek) return courseProgression(part, block, ctx);
  const { tm, ex } = ctx;
  const lp = block.lp || {};
  const stages = lp.liftOverrides?.[part.lift]?.stages || lp.stages || (block.phases || []).map((p) => ({ sets: pick(p.sets, 0), reps: repsLo(p.reps) }));
  const startRir = lp.startRir ?? 3;
  const resetFactor = lp.resetFactor ?? block.progression?.resetFactor ?? 0.9;
  const inc = lp.increment?.[part.lift] || [block.progression?.stepKg ?? incrementFor(ex), block.progression?.smallStepKg ?? incrementFor(ex)];
  const step = Math.min(incrementFor(ex), ...inc.filter((x) => x > 0));
  const floor = barFloor(ex, ctx.logs, ctx.exerciseId);
  const lpKg = (kg) => Math.max(floor, roundDown(kg, step));
  const role = lpRole(part.role);
  let stage = 0, weight = tm ? prescribeKg(tm * loadPct(stages[0].reps, startRir), ex) : null, misses = 0, missedEver = false, outcome = "start", retest = false;
  // Deload, taper, test and race-week sessions are light by design (audit
  // P9): they are not read as the track's new weight.
  const logs = (ctx.logs || []).filter((l) => l.exercise === ctx.exerciseId && lpRole(l.role) === role && !l.isTest && !LIGHT_WEEKS.has(l.weekType)
    && Array.isArray(l.setDetails) && l.setDetails.length)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  if (weight == null && !logs.length && role !== "heavy" && !ctx.noSeed) weight = lpSeedFromHeavy(part, stages[0], startRir, ctx);
  // Logs carry a full timestamp (logbook.js); the fly rule counts calendar days.
  const dayOf = (l) => dateKeyOf(l.planDate || l.date);
  // A log from another program was done to that program's rep target, so this
  // program's stages can't score it (3 x 5 would read as a miss of 3 x 6).
  // It sets the starting weight instead: the same effort at this stage's reps.
  const programKey = ctx.programKey ?? ctx.program?.key ?? null;
  const foreign = (l) => !!programKey && !!l.programKey && l.programKey !== programKey;
  const firstOwn = logs.find((l) => !foreign(l));
  const first = firstOwn && dayOf(firstOwn);
  for (const l of logs) {
    const st = stages[stage];
    const w = Math.max(...l.setDetails.map((s) => s.weight || 0));
    if (foreign(l)) {
      const done = l.reps > 0 ? l.reps : Math.min(...l.setDetails.map((s) => s.reps || 0));
      if (w > 0 && done > 0) { weight = lpKg(w * loadPct(st.reps, startRir) / loadPct(done, startRir)); misses = 0; retest = false; outcome = "start"; }
      continue;
    }
    if (weight == null) weight = w;
    if (retest) {
      const reps = Math.max(0, ...l.setDetails.filter((s) => (s.weight || 0) >= w).map((s) => s.reps || 0));
      const e1 = reps > 0 ? w / loadPct(reps, 0) : w;
      weight = lpKg(resetFactor * e1 * loadPct(stages[0].reps, startRir));
      stage = 0; misses = 0; retest = false; outcome = "down";
      continue;
    }
    const hit = l.setDetails.length >= st.sets && l.setDetails.every((s) => (s.reps || 0) >= st.reps);
    if (hit) {
      const lastReps = l.setDetails[l.setDetails.length - 1].reps || 0;
      const fly = first && daysBetween(first, dayOf(l)) < FLY_DAYS && ((st.lastSetAmrap && lastReps >= st.reps + 5) || l.setDetails.some((s) => (setRir(s) ?? 0) >= 4));
      const add = missedEver ? inc[1] : inc[0];
      weight = lpKg(w + add * (fly ? 2 : 1)); misses = 0; outcome = "up";
    } else if (++misses >= 2 && stage < stages.length - 1) {
      const nx = stages[stage + 1];
      weight = lpKg(w * loadPct(nx.reps, startRir) / loadPct(st.reps, startRir));
      stage++; misses = 0; missedEver = true; outcome = "down";
    } else if (misses >= 2) { weight = w; missedEver = true; retest = true; outcome = "same"; }
    else { weight = w; missedEver = true; outcome = "same"; }
  }
  const st = stages[stage] || { sets: 3, reps: 5 };
  const last = logs[logs.length - 1];
  const lastOf = { lastKg: last ? Math.max(...last.setDetails.map((s) => s.weight || 0)) : null, lastReps: last ? Math.min(...last.setDetails.map((s) => s.reps || 0)) : null };
  // Not enumerable: helpers for the test branch and lpWeek, kept off the prescription.
  const hidden = (o) => Object.defineProperties(o, { incNow: { value: missedEver ? inc[1] : inc[0] }, lpKg: { value: lpKg }, startRir: { value: startRir }, stageSets: { value: st.sets } });
  if (retest) return hidden({ sets: 1, reps: st.reps, rir: null, kg: weight, lpStage: stage + 1, outcome, retest: true, amrap: true, ...lastOf });
  return hidden({ sets: st.sets, reps: st.reps, rir: null, kg: weight, lpStage: stage + 1, outcome, ...(st.lastSetAmrap ? { lastSetAmrap: true } : {}), ...lastOf });
}
const LIGHT_WEEKS = new Set(["D", "T", "X", "R"]);

// Linear progression inside a course, where the week sets the sets and reps
// (3 x 8, then 3 x 5) rather than the person's misses. The weight is a fold
// over this course's own logs, each judged by the target it was logged
// against: every rep done adds an increment, two misses in a row take 10% off.
// When the reps change, the same effort at the new reps is worked out from the
// load table, and fewer reps are never lighter than a normal step up. There is
// no starting weight: the first session finds it. A 5-rep max test resets it:
// training carries on a little under what was tested, not at the test weight.
function courseProgression(part, block, ctx) {
  const { ex } = ctx;
  const lp = block.lp;
  const table = lp.liftOverrides?.[part.lift]?.byWeek || lp.byWeek;
  const week = ctx.courseWeek ?? Infinity;
  const st = table.filter((x) => x.from <= week).pop() || table[0];
  const startRir = lp.startRir ?? 3, resetFactor = lp.resetFactor ?? 0.9;
  const inc = lp.increment?.[part.lift] || [incrementFor(ex), incrementFor(ex)];
  const step = Math.min(incrementFor(ex), ...inc.filter((x) => x > 0));
  const floor = barFloor(ex, ctx.logs, ctx.exerciseId);
  const lpKg = (kg) => Math.max(floor, roundDown(kg, step));
  const role = lpRole(part.role), programKey = ctx.programKey ?? ctx.program?.key ?? null;
  const logs = (ctx.logs || []).filter((l) => l.exercise === ctx.exerciseId && (l.isTest ? l.lift === part.lift : lpRole(l.role) === role && !LIGHT_WEEKS.has(l.weekType))
    && (!programKey || l.programKey === programKey) && Array.isArray(l.setDetails) && l.setDetails.some((s) => s.weight > 0))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  let kg = null, misses = 0, missedEver = false, outcome = "start";
  const top = (l) => Math.max(...l.setDetails.map((s) => s.weight || 0));
  const target = (l) => (l.reps > 0 ? l.reps : Math.min(...l.setDetails.map((s) => s.reps || 0)));
  for (const l of logs) {
    if (l.isTest) {
      const max = Math.max(...l.setDetails.filter((s) => s.weight > 0 && s.reps > 0).map((s) => s.weight / loadPct(s.reps, testRir(s, l))));
      if (max > 0) { kg = lpKg(max * loadPct(st.reps, startRir)); misses = 0; outcome = "start"; }
      continue;
    }
    const w = top(l);
    const hit = typeof l.hitTarget === "boolean" ? l.hitTarget : l.setDetails.every((s) => (s.reps || 0) >= target(l));
    if (hit) { kg = lpKg(w + (missedEver ? inc[1] : inc[0])); misses = 0; outcome = "up"; }
    else if (++misses >= 2) { kg = lpKg(w * resetFactor); misses = 0; missedEver = true; outcome = "down"; }
    else { kg = w; missedEver = true; outcome = "same"; }
  }
  const last = logs.filter((l) => !l.isTest).pop();
  if (last && outcome !== "start" && target(last) !== st.reps) {
    const same = lpKg(top(last) * loadPct(st.reps, startRir) / loadPct(target(last), startRir));
    if (st.reps > target(last)) kg = Math.min(kg, same);
    else if (outcome === "up") kg = Math.max(kg, same);
  }
  const lastOf = { lastKg: last ? top(last) : null, lastReps: last ? Math.min(...last.setDetails.map((s) => s.reps || 0)) : null };
  return Object.defineProperties({ sets: st.sets, reps: st.reps, rir: null, kg, lpStage: table.indexOf(st) + 1, outcome, ...lastOf },
    { incNow: { value: missedEver ? inc[1] : inc[0] }, lpKg: { value: lpKg }, startRir: { value: startRir }, stageSets: { value: st.sets } });
}

// LP in deload, taper, test and race weeks (audit P9, D38): the stage's reps
// with fewer sets; D at startRir + 3 and X/R at startRir + 4 (by the load
// table ratio from the LP weight), T at the same weight. No AMRAP or retest.
function lpWeek(rx, ctx, block, stageSets = 3) {
  const wt = ctx.program.weekTypes?.[ctx.weekType] || {};
  if (!LIGHT_WEEKS.has(ctx.weekType)) return rx;
  const sr = block.lp?.startRir ?? 3, reps = repsLo(rx.reps);
  const baseSets = rx.retest ? stageSets : rx.sets;
  const out = { ...rx, sets: baseSets, retest: false, amrap: false, lastSetAmrap: false };
  const scaleKg = (add) => { if (rx.kg != null) out.kg = Math.min(rx.kg, roundDown(rx.kg * loadPct(reps, sr + add) / loadPct(reps, sr), incrementFor(ctx.ex))); };
  if (ctx.weekType === "D") { out.sets = Math.max(wt.minSets ?? 2, Math.round(baseSets * (wt.setsFactor ?? 0.5))); scaleKg(wt.rirAdd ?? 3); out.deload = true; }
  else if (ctx.weekType === "T") { out.sets = Math.max(1, Math.round(baseSets * (wt.setsFactor ?? 0.5))); out.taper = true; }
  else { out.sets = Math.max(2, Math.round(baseSets * 0.5)); scaleKg(4); out.light = true; }
  for (const k of ["retest", "amrap", "lastSetAmrap"]) if (!out[k]) delete out[k];
  return { ...out, text: liftText(out) };
}

// nextLoad(exercise, lastLogs) (UX, §d.2). `role` picks the LP track (S1).
export function nextLoad(exerciseId, lastLogs, { block, lift = null, role = null, tm = null, programKey = null, data } = {}) {
  const D = dataOf(data);
  const ex = D.library.byId[exerciseId];
  const b = block || { lp: { stages: [{ sets: 3, reps: 5 }], startRir: 3 } };
  const r = linearProgression({ lift, role }, b, { tm, ex, logs: lastLogs, exerciseId, programKey });
  // Measured from the last working session (r.lastKg), not from a test or a
  // light week's sets: "+20kg" after a test week's easy sets was wrong.
  const lastW = r.lastKg ?? null;
  return { weight: r.kg, delta: lastW != null && r.kg != null ? Math.round((r.kg - lastW) * 10) / 10 : null, outcome: r.outcome === "start" ? "same" : r.outcome, ...(r.retest ? { retest: true } : {}) };
}

// Double progression (§d.5) from the last log of the exercise.
export function doubleProgression(part, ex, logs = [], { tm = null, weekType = "W", program, stepKg, style } = {}) {
  const lo = repsLo(part.reps), hi = repsHi(part.reps);
  const sets = part.sets ?? 3;
  const mine = logs.filter((l) => l.exercise === ex?.id && Array.isArray(l.setDetails) && l.setDetails.length).sort((a, b) => (a.date < b.date ? -1 : 1));
  const last = mine[mine.length - 1];
  let kg = null, find = false, outcome = "same";
  if (ex?.bodyweight && !ex?.addedLoad) kg = null;
  else if (last) {
    const w = Math.max(...last.setDetails.map((s) => s.weight || 0));
    // Every planned set, not just the ones logged: 1 of 3 sets at the top of
    // the range used to raise the weight. hitTarget is the log's own check
    // against that day's plan (which halves the sets in light weeks); logs
    // without one (the old app's) count as complete.
    const allTop = last.hitTarget !== false && last.setDetails.every((s) => (s.reps || 0) >= hi);
    const prev = mine[mine.length - 2];
    const below = (l) => l && l.setDetails.some((s) => (s.reps || 0) < lo);
    if (allTop) { kg = w + (stepKg ?? incrementFor(ex)); outcome = "up"; }
    else if (below(last) && below(prev)) { kg = roundDown(w * 0.925, incrementFor(ex)); outcome = "down"; }
    else kg = w;
  } else if (tm) kg = prescribeKg(tm * loadPct(hi, 2), ex);
  else find = true;
  const wt = program?.weekTypes?.[weekType] || {};
  const factor = weekType === "D" ? (wt.accessorySetsFactor ?? 0.6) : weekType === "T" ? (wt.accessorySetsFactor ?? 0.5) : weekType === "X" || weekType === "R" ? 0.5 : 1;
  return { sets: Math.max(1, Math.round(sets * factor)), reps: part.reps, rir: weekType === "D" ? Math.max(2, wt.accessoryMinRir ?? 3) : 2, kg, find, outcome, style: style || null };
}

export const EASY_RIR = 6;
export function liftText(rx) {
  if (rx.model === "bodyweight") {
    const side = rx.perSide ? " each side" : "";
    return rx.isTest ? `1 set of as many good reps as possible${side}` : `${rx.sets} ${rx.sets === 1 ? "set" : "sets"} of as many good reps as you can${side}, stopping with ${rx.rir} left`;
  }
  if (rx.isTest) {
    if (rx.testProtocol === "repMax") return `${rx.reps}RM test${rx.kg ? ` - aim for ${kgText(rx.kg)}` : ""}`;
    if (rx.loadMode === "addedLoad") return `Max added weight for 1 rep${rx.kg ? ` - aim for +${kgText(rx.kg)}` : ""}`;
    if (rx.testProtocol === "topTriple") return `Top triple at RPE 9${rx.kg ? ` - about ${kgText(rx.kg)} (go heavier if it moves fast)` : ""}`;
    if (rx.testProtocol === "amrap") return `1 set of as many good reps as possible${rx.kg ? ` @ ${kgText(rx.kg)}` : ""}`;
    return `Work up to a single at RPE 8.5-9${rx.kg ? ` - about ${kgText(rx.kg)} (go heavier if it moves fast)` : ""}, then 2 x 3 at RIR 3`;
  }
  if (rx.retest) return `Retest: 1 set of as many good reps as possible${rx.kg != null ? ` @ ${kgText(rx.kg)}` : ""}`;
  // RIR 6+ (light and deload sets) reads as a typo as a number (audit C4).
  const rirOf = (r) => (r == null ? "" : r >= EASY_RIR ? " (easy, technique sets)" : ` (RIR ${r})`);
  const rirT = rirOf(rx.rir);
  const load = (kg) => (kg == null ? "" : rx.loadMode === "addedLoad" ? (kg > 0 ? ` @ +${kgText(kg)}` : " @ bodyweight") : ` @ ${kgText(kg)}`);
  if (rx.top && rx.backoff) return `1 x ${rx.top.reps}${load(rx.top.kg)}${rirT}, then ${rx.backoff.sets} x ${rx.backoff.reps}${load(rx.backoff.kg)}${rirOf(rx.backoff.rir)}`;
  const unit = rx.repUnit === "s" ? " sec" : rx.repUnit === "m" ? "m" : "";
  const base = `${rx.sets} x ${repsText(rx.reps)}${unit}${rx.perSide ? " each side" : ""}`;
  if (rx.find) return `${base} - find your weight: stop with ${rx.kind === "lift" ? FIND_RIR : rx.rir ?? FIND_RIR} reps in reserve`;
  if (rx.kg != null) return `${base}${load(rx.kg)}${rirT}${rx.lastSetAmrap ? ", last set as many good reps as possible" : ""}`;
  if (rx.pct != null) return `${base} @ ${Math.round(rx.pct * 100)}%`;
  return `${base}${rirT}`;
}

// Accessory part (§d.5).
export function prescribeAccessory(part, ctx) {
  const ex = ctx.ex;
  const r = doubleProgression({ sets: part.sets, reps: part.reps }, ex, ctx.logs, { tm: ctx.courseWeek != null ? null : ctx.tm, weekType: ctx.weekType, program: ctx.program });
  // A course can ask for easier sets than the usual 2 reps in reserve.
  if (part.rir != null) r.rir = Math.max(r.rir, part.rir);
  const out = { kind: "accessory", role: part.role || "accessory", loadMode: part.bodyweight || ex?.bodyweight ? "bodyweight" : "rir", ...r,
    repUnit: part.unit || ex?.repUnit || "reps", perSide: !!(part.perSide ?? ex?.perSide), style: part.detail || null };
  if (out.loadMode === "bodyweight") { out.kg = null; out.find = false; }
  out.text = liftText(out);
  return out;
}

// Skill part (§d.6): stage text by build week; the X week uses the test.
export function prescribeSkill(part, ctx) {
  const { program, tier, pos, weekType } = ctx;
  const key = program.tiers[tier].skills?.[part.skill] ?? part.skill;
  const sb = key ? program.skillBlocks?.[key] : null;
  if (!sb) return null;
  const S = sb.stages?.length || 1;
  const { nW, j } = weekCtx(pos);
  const idx = weekType === "D" ? Math.max(0, Math.round(Math.max(0, j) * (S - 1) / Math.max(1, nW - 1))) : Math.round(j * (S - 1) / Math.max(1, nW - 1));
  let text = sb.stages?.[Math.min(S - 1, idx)]?.prescription || "";
  const isTest = weekType === "X" && (ctx.tested || part.test);
  if (isTest && sb.test) text = sb.test.prescription || sb.test.text || text;
  if (weekType === "D") text = `${text} (half the sets)`;
  return { kind: "skill", skillBlock: key, name: sb.name, isTest: !!isTest, text };
}

// Token rendering for conditioning text (§d.9).
export function renderTemplate(text, params, ctx) {
  let s = String(text ?? "");
  for (let i = 0; i < 6 && /\{[^{}]+\}/.test(s); i++) {
    s = s.replace(/\{([^{}]+)\}/g, (m, tok) => {
      if (tok in params) return String(params[tok]);
      let mm;
      if ((mm = /^L:([^@]+)(?:@([\d.]+)(%?))?$/.exec(tok))) return loadToken(params[mm[1]] ?? mm[1], mm[2] ? (mm[3] ? +mm[2] / 100 : +mm[2]) : 1, ctx);
      if ((mm = /^mv:(.+)$/.exec(tok))) return movementName(mm[1], ctx);
      if ((mm = /^pct:([^@]+)@([\d.]+)$/.exec(tok))) { const tm = ctx.tmOf?.(mm[1]); return tm ? kgText(prescribeKg(tm * +mm[2], ctx.library.byId[mm[1]])) : `${Math.round(+mm[2] * 100)}%`; }
      if (/^(HR|E|M|H|T|S|I|R|G)$/.test(tok)) return ctx.paces && !ctx.paces.rejected ? fillPaceTokens(m, ctx.paces) : { E: "easy pace", T: "threshold pace", I: "interval pace", H: "half-marathon pace", M: "marathon pace", S: "sub-threshold pace", R: "rep pace", G: "goal pace", HR: "race pace" }[tok];
      return m;
    });
  }
  return s;
}
// {L:key@pct} (§d.9). Hyrox reads its division's station loads first (wall
// ball 6 kg for men's Open, not CrossFit's 9 kg; audit S3), CrossFit its
// tier's table. A load as written is the real implement and is never
// rounded; a scaled load rounds to what you can load: 5 kg on a sled,
// 2.5 kg on a barbell (audit C3), one kettlebell size. Keys ending in "M"
// are metres (the wall-ball target), not kg.
const BARBELL_KEYS = new Set(["thruster", "powerClean", "clean", "snatch", "deadlift", "overheadSquat"]);
function loadToken(key, pct, ctx) {
  const L = ctx.loads;
  const ws = /^women/.test(ctx.loadSet || "") ? 1 : 0;
  const cfLoad = () => {
    const cf = L.crossfitLoads?.byTier?.[ctx.tier]?.[key] ?? L.crossfitLoads?.rx?.[key];
    return Array.isArray(cf) ? cf[ws] : typeof cf === "number" ? cf : null;
  };
  const hyroxLoad = () => {
    const set = L.hyrox?.divisions?.[ctx.hyroxDivision]?.loadSet ?? ctx.loadSet;
    const v = L.hyrox?.loadSets?.[set]?.[key] ?? L.hyrox?.loadSets?.[ctx.loadSet]?.[key];
    return typeof v === "number" ? v : null;
  };
  const kg = ctx.program?.key === "hyrox" ? hyroxLoad() ?? cfLoad() : cfLoad() ?? hyroxLoad();
  if (kg == null) return key;
  if (/M$/.test(key)) return String(Math.round(kg * pct * 100) / 100);
  const r = L.rounding || {};
  const step = BARBELL_KEYS.has(key) ? r.barbellKg ?? 2.5 : /sled/i.test(key) ? r.sledKg ?? 5 : /farmers|kettlebell/i.test(key) ? r.kettlebellKg ?? 4 : null;
  if (pct === 1 && !BARBELL_KEYS.has(key)) return kgText(kg);
  return kgText(step ? Math.round((kg * pct) / step) * step : kg * pct);
}
function movementName(slot, ctx) {
  const id = ctx.swapFor?.(`mv:${slot}`) ?? ctx.program.movementMap?.[slot]?.[ctx.tier];
  return id ? ctx.library.byId[id]?.name ?? id : slot;
}

// Conditioning part (§d.9).
export function prescribeConditioning(part, ctx) {
  const { program, tier, pos, weekType } = ctx;
  const c = program.conditioning?.[part.template];
  if (!c) return null;
  const { nW, j } = weekCtx(pos);
  const st = c.tiers?.[tier];
  const stage = Array.isArray(st) ? st[Math.round(j * (st.length - 1) / Math.max(1, nW - 1))] : st || {};
  const rot = c.rotation?.length ? c.rotation[(((pos.block || 0) + j) % c.rotation.length + c.rotation.length) % c.rotation.length] : {};
  const params = { ...rot, ...stage };
  if (part.scale) for (const [k, v] of Object.entries(params)) if (typeof v === "number") params[k] = Math.round(v * part.scale);
  let text = c.text, isTest = false;
  // Race week by days to the race (audit S4): one entry per day, from sessionsForDate.
  if (ctx.raceDay) return { kind: "conditioning", template: part.template, type: c.type, isTest: false, exercise: c.exercises?.[0] || null, paceKeys: c.paceKeys || [],
    unit: null, name: ctx.raceDay.label, raceDay: ctx.raceDay.toRace, text: renderTemplate(ctx.raceDay.text, params, ctx) };
  // Light weeks without their own text (§d.9; audit P7, P8): D and non-test
  // X parts at conditioningVolumeFactor (0.6), T at setsFactor (0.6, then
  // 0.45 in a second T week). Counts are scaled in place where the template
  // has them; dropped tags (glycolytic, sim, hard runs) are done steady.
  // The day before a lower-body test, hard leg or glycolytic work becomes an
  // easy flush (R10).
  let cut = null, flush = false, note = "";
  const wts = program.weekTypes || {};
  if (weekType === "D" && c.deload) text = c.deload;
  else if (weekType === "D") cut = wts.D?.conditioningVolumeFactor ?? 0.6;
  else if (weekType === "T" && c.taper) text = c.taper;
  else if (weekType === "T") {
    const lay = pos.layout || "", tIdx = [...lay.slice(0, pos.weekIndex ?? 0)].filter((x) => x === "T").length;
    cut = tIdx >= 1 && wts.T?.secondTaperWeekSetsFactor ? wts.T.secondTaperWeekSetsFactor : wts.T?.setsFactor ?? 0.6;
  } else if (weekType === "X") {
    if (ctx.tested && c.test) { text = typeof c.test === "string" ? c.test : c.test.text || c.text; isTest = true; }
    else if (ctx.beforeLowerTest && (c.tags || []).some((t) => FLUSH_TAGS.has(t))) flush = true;
    else if (c.deload) text = c.deload;
    else cut = wts.D?.conditioningVolumeFactor ?? 0.6;
  } else if (weekType === "R" && program.conditioning.hyxRaceWeek && part.template !== "hyxRaceWeek") text = program.conditioning.hyxRaceWeek.text;
  if (cut != null) {
    if (!scaleVolume(params, cut)) note = ` (about ${Math.round(cut * 100)}% of the usual volume)`;
    const drop = new Set(wts[weekType === "X" ? "X" : weekType]?.dropTags || []);
    if ((c.tags || []).some((t) => drop.has(t))) note += " - steady effort, not all-out";
  }
  const exId = c.exercises?.[0] || null;
  if (flush) return { kind: "conditioning", template: part.template, type: c.type, isTest: false, exercise: exId, paceKeys: ["E"], unit: null, flush: true,
    text: "Easy flush before tomorrow's test: 15-20 min easy bike, row or walk, then mobility" };
  return { kind: "conditioning", template: part.template, type: c.type, isTest, exercise: exId, paceKeys: c.paceKeys || [],
    unit: ctx.library.byId[exId]?.equipment?.includes("erg") ? "cal" : null,
    ...(cut != null ? { volumeFactor: cut } : {}),
    text: renderTemplate(text, params, ctx) + note };
}
const FLUSH_TAGS = new Set(["glycolytic", "raceSim", "compromisedRun", "sledHeavy", "hardRun", "volumeLower", "heavyLower"]);
// Scale a template's volume counts in place: sets / rounds / minutes, or
// interval reps when there are no sets or rounds, or a leading "N x" in a
// prescription string. True when something was scaled.
function scaleVolume(params, f) {
  let done = false;
  const sc = (v) => Math.max(1, Math.round(v * f));
  for (const k of ["sets", "rounds", "dur"]) if (typeof params[k] === "number") { params[k] = sc(params[k]); done = true; }
  if (typeof params.reps === "number" && params.sets == null && params.rounds == null) { params.reps = sc(params.reps); done = true; }
  if (typeof params.scheme === "string" && /^\d+(-\d+)+$/.test(params.scheme)) { params.scheme = params.scheme.split("-").map((n) => sc(+n)).join("-"); done = true; }
  if (typeof params.prescription === "string" && /^\d+ x /.test(params.prescription)) { params.prescription = params.prescription.replace(/^(\d+)/, (n) => String(sc(+n))); done = true; }
  return done;
}

// A run/walk session (Intro to Lifting): run and walk minutes by course week,
// by feel, with no paces. The last week is one run without stopping.
function runWalk(cfg, week) {
  const w = cfg.weeks[Math.max(0, Math.min(cfg.weeks.length, week) - 1)];
  const wu = cfg.warmupWalkMin ?? 5, cd = cfg.cooldownWalkMin ?? 5;
  const span = (m) => (m % 1 ? (m < 1 ? `${m * 60} sec` : `${Math.floor(m)} min ${Math.round((m % 1) * 60)} sec`) : `${m} min`);
  const main = w.continuous ? `run ${w.continuous} min without stopping` : `${w.reps} x (run ${span(w.run)}, walk ${span(w.walk)})`;
  // The last walk runs into the cool-down.
  const minutes = w.continuous || w.reps * w.run + (w.reps - 1) * w.walk;
  return { minutes, runMin: w.continuous || w.reps * w.run, text: `Walk ${wu} min, then ${main}, then walk ${cd} min. ${cfg.note || ""}`.trim() };
}

// Hybrid run part (§d.8).
const floor5 = (x) => Math.floor(x / 5) * 5;
export function prescribeRun(part, ctx) {
  const { program, pos, weekType } = ctx;
  const rp = program.runProgressions || {};
  const tier = ctx.runTier || ctx.tier;
  const { nW, j, p } = weekCtx(pos);
  let kind = part.run;
  if (kind === "keyAlternating") kind = tier === "beginner" ? "tempoLite" : pos.flags?.even ? "threshold" : "intervals";
  const pace = ctx.paces && !ctx.paces.rejected ? ctx.paces : null;
  const P = (k) => (pace ? (Array.isArray(pace[k]) ? pace[k].map(mmss).join("-") : mmss(pace[k])) + "/km" : { E: "easy", T: "threshold", I: "interval", H: "half-marathon" }[k] + " pace");
  // Goal (audit P6, hybrid research goal / goalScaling): easy and long-run
  // minutes x weeklyVolumeFactor^0.5; the long-run ceiling moves by
  // longRunCeilingDeltaMin. No goal = the program default (10k, factor 1).
  const gk = goalKeyOf(ctx.runGoal) ?? program.goal?.default?.distance ?? "10k";
  const goal = program.goal?.distances?.[gk] || {};
  const vf = Math.sqrt(goal.weeklyVolumeFactor ?? 1);
  // carryOver: from the second block on, doses start at 85% of the last
  // block's peak (never below the tier start), so a new block does not drop
  // back to week-1 volume. Peaks converge, so a few blocks back is enough.
  const blocksBack = Math.min(Math.max(0, pos.block || 0), 4);
  const startOf = (d) => { let st = d.start; for (let b = 0; b < blocksBack; b++) st = Math.max(d.start, Math.round(0.85 * Math.min(d.ceiling, st + d.step * Math.floor((d.ceiling - st) / d.step)))); return st; };
  const dose = (d) => { if (!d) return null; const st = startOf(d); return Math.min(d.ceiling, st + d.step * Math.floor((p * (d.ceiling - st)) / d.step)); };
  const factor = weekType === "D" ? (program.weekTypes?.D?.runFactor?.[tier] ?? 0.75) : 1;
  const wu = rp.common?.warmupMin ?? 10, cd = rp.common?.cooldownMin ?? 10;
  const ladder = (lad) => (lad || [[0, 3]]).filter(([t]) => t <= p + 1e-9).pop()?.[1] ?? 3;
  const base = { kind: "run", run: kind, exercise: "run", isTest: false };
  const trim = weekType === "W" ? qualityTrim(kind, ctx) : null;
  if (kind === "runWalk") return { ...base, easy: true, noPace: true, ...runWalk(rp.runWalk, ctx.courseWeek ?? pos.weekIndex + 1) };
  if (weekType === "X" && kind !== "timeTrial" && !ctx.tested) {
    const m = Math.round((dose(rp.easy?.doseMin?.[tier]) ?? 30) * vf * (program.weekTypes?.X?.easyFactor ?? 0.7));
    return { ...base, easy: true, minutes: m, text: `${m} min easy @ ${P("E")}` };
  }
  if (kind === "timeTrial" || (weekType === "X" && ctx.tested)) {
    const goalKm = (ctx.runGoal?.distanceM ?? 10000) / 1000;
    const km = tier === "beginner" ? 5 : program.tiers?.[tier]?.timeTrialKm ?? Math.min(goalKm, 10);
    return { ...base, run: "timeTrial", isTest: true, km, text: `${km} km time trial - ${wu + 5} min easy + 4 strides first, then all-out, even effort` };
  }
  if (kind === "intervals" || kind === "threshold" || kind === "tempoLite") {
    const cfg = rp[kind] || {};
    const doseMin = Math.max(1, Math.round((dose(cfg.doseMin?.[tier]) ?? 15) * factor) - (trim?.dose ?? 0));
    const repMin = ladder(cfg.repMinLadder?.[tier]);
    const reps = Math.max(kind === "intervals" ? 3 : 1, Math.round(doseMin / repMin));
    const k = kind === "intervals" ? "I" : "T";
    // Session minutes and minutes at quality pace, for the weekly quality cap.
    return withMinutes({ ...base, minutes: doseMin, text: `${wu} min easy, then ${reps} x ${repMin} min @ ${P(k)} with ${kind === "intervals" ? "equal" : "short"} easy jog, then ${cd} min easy` }, { qualityMin: reps * repMin, totalMin: wu + cd + reps * repMin * (kind === "intervals" ? 2 : 1) });
  }
  if (kind === "subThreshold") {
    const doseMin = Math.round((dose(rp.subThreshold?.doseMin?.[tier]) ?? 30) * factor) - (trim?.dose ?? 0);
    return withMinutes({ ...base, minutes: doseMin, text: `${wu} min easy, then ${doseMin} min in 6-min reps @ ${P("S" in (pace || {}) ? "S" : "T")} with 60 s easy, then ${cd} min easy` }, { qualityMin: doseMin, totalMin: wu + cd + doseMin });
  }
  if (kind === "longRun") {
    const lr = rp.longRun || {};
    const start = lr.start?.[tier] ?? 45, ceil = (lr.ceiling?.[tier] ?? 80) + (goal.longRunCeilingDeltaMin ?? 0);
    // At least +5 min a build week (audit P6: floor5(33) = 30 kept a 30-min
    // long run flat all block), at most +10% / +10 min, up to the ceiling.
    const grow = (m) => Math.min(ceil, Math.max(m + 5, floor5(Math.min(m * 1.1, m + 10))));
    let m0 = start;
    for (let b = 0; b < blocksBack; b++) { let pk = m0; for (let i = 0; i < nW - 1; i++) pk = grow(pk); m0 = Math.max(start, floor5(0.85 * pk)); }
    let m = m0;
    for (let i = 0; i < j; i++) m = grow(m);
    m = Math.min(ceil, Math.round((m * vf) / 5) * 5);
    m = Math.round(m * (weekType === "D" ? (program.weekTypes?.D?.longRunFactor ?? 0.8) : 1));
    const fin = lr.finish?.[tier];
    const finish0 = fin && p >= fin.fromP && weekType === "W" ? Math.round(fin.minMin + (fin.maxMin - fin.minMin) * Math.min(1, (p - fin.fromP) / Math.max(0.01, 1 - fin.fromP))) : 0;
    const finish = Math.max(0, finish0 - (trim?.finish ?? 0));
    return withMinutes({ ...base, minutes: m, text: `${m} min @ ${P("E")}${finish ? `, last ${finish} min @ ${P(lr.finishPace?.[gk] ?? "T")}` : ""}` }, { qualityMin: finish, totalMin: m });
  }
  const m = Math.round((dose(rp.easy?.doseMin?.[tier]) ?? 30) * factor * vf);
  return withMinutes({ ...base, minutes: m, text: `${m} min easy @ ${P("E")}${kind === "easyStrides" ? ", then 4-6 x 20 s strides" : ""}` }, { qualityMin: 0, totalMin: m });
}
// A run's session minutes and minutes at quality pace (the weekly quality cap).
const withMinutes = (o, fields) => Object.assign(o, fields);

// Weekly quality cap (audit M4, hybrid runProgressions.common.qualityCap):
// when minutes at T/I/S pace plus the long-run finish pass the run tier's
// maxQualityShareOfRunTime of the week's run minutes, trim the long-run
// finish first, then the threshold dose, then intervals. ctx.weekRuns: the
// week's run parts. Returns this part's trim { finish } or { dose }.
const QUALITY_KINDS = { threshold: "T", tempoLite: "T", subThreshold: "T", intervals: "I" };
function qualityTrim(kind, ctx) {
  const tier = ctx.runTier || ctx.tier;
  const cap = ctx.program.runTiers?.[tier]?.run?.maxQualityShareOfRunTime;
  if (!cap || !ctx.weekRuns?.length || !(kind === "longRun" || QUALITY_KINDS[kind])) return null;
  const week = ctx.weekRuns.map((rp) => prescribeRun(rp, { ...ctx, weekRuns: null })).filter((rx) => rx && !rx.isTest && rx.totalMin != null);
  let Q = week.reduce((a, r) => a + r.qualityMin, 0), T = week.reduce((a, r) => a + r.totalMin, 0);
  if (Q <= cap * T) return null;
  const finishes = week.filter((r) => r.run === "longRun").reduce((a, r) => a + r.qualityMin, 0);
  let cutF = Math.min(finishes, Math.ceil(Q - cap * T));
  if (finishes - cutF < 5) cutF = finishes;   // no 2-minute finishes
  Q -= cutF;
  const cut = { longRun: cutF };
  for (const [k, perMin] of [["T", 1], ["I", 2]]) {
    const runs = week.filter((r) => QUALITY_KINDS[r.run] === k);
    const room = runs.reduce((a, r) => a + Math.max(0, r.qualityMin - (k === "I" ? 9 : 10)), 0);
    const need = Q > cap * T ? Math.ceil((Q - cap * T) / (1 - perMin * cap)) : 0;
    const x = Math.min(room, need);
    cut[k] = runs.length ? x / runs.length : 0;
    Q -= x; T -= x * perMin;
  }
  if (kind === "longRun") return { finish: Math.ceil(cut.longRun / Math.max(1, week.filter((r) => r.run === "longRun").length)) };
  return { dose: Math.round(cut[QUALITY_KINDS[kind]] || 0) };
}

// Hybrid goal distance key from profile.runGoal ({ distanceM }).
const goalKeyOf = (g) => (!(g?.distanceM > 0) ? null : g.distanceM <= 5000 ? "5k" : g.distanceM <= 10000 ? "10k" : "half");
