// Block planner (engine.md §e.1-§e.4): the week-by-week shape of one block.
import { weekLayout, allocatePhases } from "./phases.js";
import { addWeeks } from "./dates.js";
import { loadPct } from "./loadtable.js";
import { dataOf } from "./context.js";
import { r05 } from "./util.js";

export const MIN_BLOCK_WEEKS = 4, MAX_BLOCK_WEEKS = 12;
export const WEEK_KIND = { W: "build", D: "deload", T: "taper", X: "test", R: "race" };

// A block with its tier overrides applied.
export const effectiveBlock = (block, tier) => (block ? { ...block, ...(block.tierOverrides?.[tier] || {}) } : null);

// Strength blocks a tier uses, in lift order (liftBlocks, then lifts' block or
// first rotation entry).
export function blocksForTier(program, tier) {
  const t = program.tiers[tier], out = new Set();
  for (const v of Object.values(t.liftBlocks || {})) out.add(v);
  for (const v of Object.values(t.lifts || {})) { if (v.block) out.add(v.block); (v.rotation || []).slice(0, 1).forEach((b) => out.add(b)); }
  return [...out].filter((b) => program.blocks[b]);
}

// compWeek cadence of the tier's recommended template (CrossFit comp weeks).
export function compWeekEvery(program, tier) {
  const t = program.tiers[tier];
  const tpl = program.templates?.[t.templates?.[t.days?.recommended]];
  return tpl?.entries.flatMap((e) => e.variants || []).find((v) => v.when === "compWeek")?.every ?? null;
}

// Week flags (§e.3) from the build-week counter.
export function weekFlags(program, tier, buildIndex, { every } = {}) {
  if (buildIndex == null) return { odd: true, even: false, compWeek: false, simWeek: false };
  const ev = every === undefined ? compWeekEvery(program, tier) : every;
  const sim = program.schedules?.simWeek?.[tier];
  return { odd: buildIndex % 2 === 1, even: buildIndex % 2 === 0, compWeek: !!ev && buildIndex % ev === 0,
    simWeek: typeof sim === "number" && buildIndex % sim === 0 };
}

// Phase position of build week j (0-based) in a block whose phases get `alloc` weeks.
export function phaseAt(alloc, j) {
  let acc = 0, pi = 0;
  for (; pi < alloc.length; pi++) { if (j < acc + alloc[pi]) break; acc += alloc[pi]; }
  if (pi >= alloc.length) { pi = alloc.length - 1; while (pi > 0 && !alloc[pi]) pi--; acc = alloc.slice(0, pi).reduce((a, b) => a + b, 0); j = acc + alloc[pi] - 1; }
  return { index: pi, k: j - acc, n: alloc[pi] };
}

// Block-level RIR for build week j of nW (D6): a straight line from start to
// end at the nearest half RIR, and week 2 always half a RIR under week 1, so
// a block with six or more build weeks never repeats its first week
// (release QA; the old 1.5-power curve rounded week 2 back to the start).
export function blockRir(r, j, nW) {
  const v = r05(r.start - (r.start - r.end) * (nW === 1 ? 1 : j / (nW - 1)));
  return j >= 1 && r.start > r.end ? Math.min(v, r.start - 0.5) : v;
}

// The heavy-session row of build week j for a phased block (the planner
// summary in engine-vectors.json -> blockPlans; prescriptions use the same).
export function heavyRow(block, tier, alloc, j, nW) {
  const e = effectiveBlock(block, tier);
  const { index: pi, k, n } = phaseAt(alloc, j);
  const ph = e.phases[pi];
  const ramp = (r) => r05(r.start + (r.end - r.start) * (n === 1 ? 0.5 : k / (n - 1)));
  let rir;
  if (ph.topSet?.rir) rir = ramp(ph.topSet.rir);
  else if (ph.rir) rir = ramp(ph.rir);
  else if (e.rir) rir = blockRir(e.rir, j, nW);
  const row = { phase: pi, kind: ph.kind ?? null, k };
  const pick = (v) => (Array.isArray(v) ? v[Math.min(k, v.length - 1)] : v);
  if (ph.topSet) {
    Object.assign(row, { top: `1x${ph.topSet.reps}`, backoff: ph.backoff
      ? `${pick(ph.backoff.sets)}x${ph.backoff.reps}${ph.backoff.drop ? ` @ -${Math.round(ph.backoff.drop * 100)}%` : ""}${ph.backoff.rir ? ` RIR ${ph.backoff.rir.start ?? ph.backoff.rir}` : ""}`
      : `${pick(ph.sets)}x${ph.reps}` });
  } else Object.assign(row, { sets: pick(ph.sets), reps: ph.reps });
  if (ph.pctStart != null) row.pct = Math.round((ph.pctStart + ((ph.pctEnd ?? ph.pctStart) - ph.pctStart) * (n === 1 ? 1 : k / (n - 1))) * 1000) / 1000;
  else if (rir != null) { row.rir = rir; row.pctTM = Math.round(loadPct(ph.topSet?.reps ?? ph.reps, rir) * 1000) / 1000; }
  return row;
}

// Plain-words description: "6 weeks: 5 build, then test".
export function describeLayout(layout) {
  const n = (c) => [...layout].filter((x) => x === c).length;
  const parts = [`${n("W")} build`];
  if (n("D")) parts.push(`${n("D")} deload`);
  if (n("T")) parts.push(`${n("T")} taper`);
  const end = layout.endsWith("R") ? "race week" : "test";
  return `${layout.length} weeks: ${parts.join(", ")}, then ${end}`;
}

// planBlock({ tier, blockWeeks, race }, programKey, startWeekId, { data }) (§e.3).
export function planBlock(settings, programKey, startWeekId, { data } = {}) {
  const D = dataOf(data);
  const p = D.programs[programKey];
  const tier = settings.tier, L = settings.blockWeeks;
  const race = !!settings.race;
  const layout = settings.layout || weekLayout(p, tier, L, { race });
  const nW = [...layout].filter((c) => c === "W").length;
  const blocks = blocksForTier(p, tier);
  const phases = {};
  for (const bk of blocks) { const ph = effectiveBlock(p.blocks[bk], tier).phases; if (ph?.length) phases[bk] = allocatePhases(ph, nW); }
  const every = compWeekEvery(p, tier);
  let bi = 0;
  const weeks = [...layout].map((type, index) => {
    const w = { index, weekId: addWeeks(startWeekId, index), type };
    if (type === "W") { bi++; w.buildIndex = bi; w.flags = weekFlags(p, tier, bi, { every }); }
    return w;
  });
  const main = blocks.find((b) => phases[b] && p.blocks[b].model !== "lp") ?? null;
  if (main) {
    let j = 0, last = null;
    const D_ = p.weekTypes.D || {}, T_ = p.weekTypes.T || {};
    for (const w of weeks) {
      if (w.type === "W") { last = heavyRow(p.blocks[main], tier, phases[main], j++, nW); w.heavy = last; }
      else if (w.type === "D" && last) w.heavy = { ...last, deload: true,
        ...(last.sets ? { sets: Math.max(2, Math.round(last.sets * (D_.setsFactor ?? 0.6))) } : {}),
        ...(last.rir != null ? { rir: Math.min(last.rir + (D_.rirAdd ?? D_.rirDelta ?? 3), 12 - (last.reps ?? 1)) } : {}) };
      else if (w.type === "T") w.heavy = { taper: true, note: "last phase, sets x " + (T_.setsFactor ?? 0.5) };
      else if (w.type === "X") w.heavy = { test: p.tiers[tier].testProtocol ?? p.testWeek.mode };
    }
  }
  return { program: programKey, tier, blockWeeks: L, race, layout, nW, startWeekId, phases, heavyBlock: main, weeks,
    description: describeLayout(layout) };
}

// UX block preview (§e.3).
export function blockShape(tier, weeks, { program, race = false, data } = {}) {
  const p = dataOf(data).programs[program];
  const layout = weekLayout(p, tier, weeks, { race });
  return { weeks: [...layout].map((type, i) => ({ week: i + 1, kind: WEEK_KIND[type] })), description: describeLayout(layout),
    validLengths: Array.from({ length: MAX_BLOCK_WEEKS - MIN_BLOCK_WEEKS + 1 }, (_, i) => i + MIN_BLOCK_WEEKS) };
}
