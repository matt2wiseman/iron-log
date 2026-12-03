// Week layouts and phase allocation (engine.md §e.1, §e.2).
// Ported verbatim from docs/spec/validate-program-data.mjs; keep them in step.
// HY buildWeekPlan: W build weeks before the test, at most M build weeks in a row.
export function buildWeekPlan(W, M = 3) {
  let c = 0;
  while (W - c > c * M + (M + 1)) c++;
  const b = W - c, runs = c + 1, base = Math.floor(b / runs), rem = b % runs;
  const parts = [];
  for (let i = 0; i < runs; i++) parts.push("W".repeat(base + (i >= runs - rem ? 1 : 0)));
  return parts.join("D");
}
// Week codes for a block: W build, D deload, T taper, X test, R race.
export function weekLayout(program, tier, L, { race = false } = {}) {
  const tbl = race && program.weekLayoutsRace ? program.weekLayoutsRace : program.weekLayouts;
  const s = tbl[tier]?.[String(L)];
  if (!s) throw new Error(`${program.key}: no week layout for ${tier} ${L}`);
  return s;
}
// Fixed distributeWeeks (D4). shares: number[]; total: weeks to fill. Returns weeks per phase.
export function distributeWeeks(shares, total) {
  const n = shares.length;
  const out = new Array(n).fill(0);
  if (total <= 0 || n === 0) return out;
  if (total < n) {
    if (total === 1) { out[n - 1] = 1; return out; }
    for (let k = 0; k < total; k++) out[Math.round((k * (n - 1)) / (total - 1))] = 1;
    return out;
  }
  const sum = shares.reduce((a, b) => a + b, 0);
  const spare = total - n;
  const raw = shares.map((s) => (s / sum) * spare);
  let used = 0;
  raw.forEach((r, i) => { out[i] = 1 + Math.floor(r); used += Math.floor(r); });
  let left = spare - used;
  const order = raw.map((r, i) => ({ i, f: r - Math.floor(r) })).sort((a, b) => b.f - a.f || b.i - a.i);
  for (let k = 0; left > 0; k++, left--) out[order[k % n].i]++;
  return out;
}
// D5: which phases survive when there are fewer build weeks than phases.
export function selectPhases(phases, nW) {
  const n = phases.length;
  if (nW >= n) return phases.map((_, i) => i);
  if (nW <= 0) return [];
  if (phases.some((p) => p.priority != null)) {
    const rest = phases.map((p, i) => ({ i, pr: p.priority ?? 99 })).filter((x) => x.i !== n - 1).sort((a, b) => a.pr - b.pr || b.i - a.i);
    return [n - 1, ...rest.slice(0, nW - 1).map((x) => x.i)].sort((a, b) => a - b);
  }
  const keep = new Set();
  const cnt = distributeWeeks(phases.map(() => 1), nW);
  cnt.forEach((c, i) => c && keep.add(i));
  return [...keep].sort((a, b) => a - b);
}
// Weeks per phase (0 = dropped) for a block with nW build weeks.
export function allocatePhases(phases, nW) {
  const kept = selectPhases(phases, nW);
  const alloc = new Array(phases.length).fill(0);
  const counts = distributeWeeks(kept.map((i) => phases[i].share ?? 1), nW);
  kept.forEach((i, k) => (alloc[i] = counts[k]));
  return alloc;
}
