#!/usr/bin/env node
// Validates docs/spec/program-data/*.json against engine.md. No dependencies.
// Usage: node docs/spec/validate-program-data.mjs [--verbose]
// Exports the pure helpers it uses (load table, week plans, phase allocation, session tags,
// rule evaluation, default layout) so tests and the reference implementation can reuse them.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DATA = path.join(HERE, "program-data");
const LIB_PATH = path.join(HERE, "..", "research", "exercise-library.json");
export const PROGRAM_KEYS = ["crossfit", "crossfitClass", "hyrox", "powerlifting", "strength", "hybrid", "intro"];
export const TIERS = ["beginner", "intermediate", "advanced", "elite"];
export const tierIndex = (t) => TIERS.indexOf(t);
// The levels a program has: all four, except a course (intro), which has its own.
export const tiersOf = (p) => (p.course ? TIERS.filter((t) => p.tiers[t]) : TIERS);
export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function loadAll(dir = DATA) {
  const read = (f) => JSON.parse(fs.readFileSync(path.join(dir, f + ".json"), "utf8"));
  const programs = Object.fromEntries(PROGRAM_KEYS.map((k) => [k, read(k)]));
  return { programs, rules: read("rules"), loads: read("loads"), library: JSON.parse(fs.readFileSync(LIB_PATH, "utf8")) };
}

// ---------------------------------------------------------------- d.1 load table
const RTS = { 1: 100, 1.5: 97.8, 2: 95.5, 2.5: 93.9, 3: 92.2, 3.5: 90.7, 4: 89.2, 4.5: 87.8, 5: 86.3, 5.5: 85.0, 6: 83.7, 6.5: 82.4, 7: 81.1, 7.5: 79.9, 8: 78.6, 8.5: 77.4, 9: 76.2, 9.5: 75.1, 10: 73.9 };
export function loadPct(reps, rir = 0) {
  const n = reps + rir;
  if (n <= 1) return 1;
  if (n <= 10) {
    const lo = Math.floor(n * 2) / 2, hi = Math.ceil(n * 2) / 2;
    const a = RTS[lo] / 100, b = RTS[hi] / 100;
    return lo === hi ? a : a + (b - a) * ((n - lo) / 0.5);
  }
  return 0.9853 / (1 + Math.min(n, 20) / 30);
}
export const e1rm = (load, reps, rir = 0) => load / loadPct(reps, rir);

// ---------------------------------------------------------------- e. block planner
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

// ---------------------------------------------------------------- b.4 session tags
const inTier = (part, tier) => {
  const ti = tierIndex(tier);
  if (part.tiers && !part.tiers.includes(tier)) return false;
  if (part.minTier && ti < tierIndex(part.minTier)) return false;
  if (part.maxTier && ti > tierIndex(part.maxTier)) return false;
  return true;
};
export const partsForTier = (session, tier) => session.parts.filter((p) => inTier(p, tier));
export function sessionAvailable(session, tier) {
  if (!session) return false;
  if (session.tiers && !session.tiers.includes(tier)) return false;
  return partsForTier(session, tier).length > 0;
}
export function liftBlockKey(program, tier, lift, role, { templateSet } = {}) {
  if (templateSet && program.templateSets?.[templateSet]?.liftBlocks?.[lift]) return program.templateSets[templateSet].liftBlocks[lift];
  const t = program.tiers[tier];
  if (t.liftBlocks) return t.liftBlocks[lift] ?? t.liftBlocks[role] ?? t.liftBlocks.default ?? null;
  const l = t.lifts?.[lift];
  if (!l) return null;
  return l.block ?? l.rotation?.[0] ?? null;
}
const RUN_TAGS = { intervals: ["hardRun"], threshold: ["thresholdRun"], tempoLite: ["thresholdRun"], subThreshold: ["subThreshold"], longRun: ["longRun"], easy: ["aerobicEasy"], easyStrides: ["aerobicEasy"], crossTrain: ["aerobicEasy"], timeTrial: ["timeTrial"], sharpener: ["hardRun"], runWalk: ["aerobicEasy"] };
export function closeTags(tags, rules) {
  let changed = true;
  while (changed) {
    changed = false;
    for (const t of [...tags]) for (const x of rules.implies[t] || []) if (!tags.has(x)) { tags.add(x); changed = true; }
  }
  return tags;
}
// ctx: { tier, weekType: "W"|"D"|"T"|"X"|"R", flags: {odd, even, compWeek, simWeek}, testParts: Set<partId>|null, testSession: bool, templateSet }
export function sessionTags(program, rules, library, sessionKey, ctx) {
  const s = program.sessions[sessionKey];
  const tier = ctx.tier;
  const tags = new Set();
  const region = { lower: [], hinge: [], push: [], pull: [] };
  const libTags = (id) => library.byId?.[id]?.fatigueTags || [];
  const isTestWeek = ctx.weekType === "X";
  const isTestSession = isTestWeek && (!!ctx.testSession || (ctx.testParts?.size ?? 0) > 0);
  for (const p of partsForTier(s, tier)) {
    const tested = isTestWeek && (ctx.testParts?.has(p.id) || (ctx.testSession && (p.role === "test" || p.test)));
    if (p.kind === "lift") {
      const role = tested ? "test" : p.role === "test" ? "heavy" : p.role;
      const lift = program.lifts[p.lift] || {};
      const load = rules.roleLoad[role] ?? 1;
      for (const r of lift.regions || []) region[r].push(load);
      const bk = liftBlockKey(program, tier, p.lift, role, ctx);
      const blk = bk && program.blocks[bk];
      for (const t of blk?.roleTags?.[role] || []) tags.add(t);
      const ex = p.variant ? program.variants?.[p.variant]?.exercise : (blk?.exercise ?? lift.exercise);
      if (role !== "light" && libTags(ex).includes("hamstringEccentric")) tags.add("hamstringEccentric");
      if ((lift.regions || []).includes("hinge") && load >= 3) tags.add("gripVolume");
      if (role === "test") for (const t of lift.testTags || []) tags.add(t);
    } else if (p.kind === "accessory") {
      const reg = rules.accessoryRegions[p.pattern] !== undefined ? rules.accessoryRegions[p.pattern] : rules.accessoryRegionPrefixes[p.pattern.split(".")[0]] ?? null;
      if (reg) region[reg].push(p.stress ?? 1);
      if (p.role !== "light" && libTags(p.exercise).includes("hamstringEccentric")) tags.add("hamstringEccentric");
      if (/^carry/.test(p.pattern)) tags.add("gripVolume");
    } else if (p.kind === "conditioning") {
      const c = program.conditioning[p.template];
      for (const t of c.tags) tags.add(t);
      if (tested && c.testTags) for (const t of c.testTags) tags.add(t);
    } else if (p.kind === "run") {
      let kind = p.run;
      if (kind === "keyAlternating") kind = tier === "beginner" ? "tempoLite" : ctx.flags?.even ? "threshold" : "intervals";
      for (const t of RUN_TAGS[kind] || []) tags.add(t);
    }
  }
  for (const [r, loads] of Object.entries(region)) {
    if (!loads.length) continue;
    let v = Math.max(...loads);
    if (loads.filter((x) => x >= 2).length >= 2) v += 1;
    const tag = rules.regionTags[r]?.[Math.min(3, v)];
    if (tag) tags.add(tag);
  }
  for (const t of s.extraTags || []) tags.add(t);
  for (const t of s.extraTagsByTier?.[tier] || []) tags.add(t);
  const REGION = ["heavyLower", "volumeLower", "heavyHinge", "heavyPush", "heavyPull"];
  if (["D", "T", "R"].includes(ctx.weekType) || (isTestWeek && !isTestSession)) {
    if (isTestWeek) [...REGION, "olyHeavy"].forEach((t) => tags.delete(t)); // X: non-test sessions are light
    else {
      if (tags.delete("heavyLower")) tags.add("volumeLower");
      if (tags.delete("olyHeavy")) tags.add("explosive");
      ["heavyHinge", "heavyPush", "heavyPull"].forEach((t) => tags.delete(t));
    }
    const wt = program.weekTypes[ctx.weekType] || {};
    let dropped = false;
    for (const t of wt.dropTags || []) if (tags.delete(t)) dropped = true;
    if (dropped && wt.runsBecome === "easy" && s.parts.some((p) => p.kind === "run")) tags.add("aerobicEasy");
  }
  return closeTags(tags, rules);
}

// ---------------------------------------------------------------- g. layouts
export function templateFor(program, tier, days, templateSet = "standard") {
  if (templateSet && templateSet !== "standard") return program.templates[program.templateSets[templateSet].templates[days]];
  const id = program.tiers[tier].templates[days];
  return id ? program.templates[id] : null;
}
// Default layout = template days (Mon=0). Layout = 7 arrays of entry keys in bout order.
export function templateLayout(template) {
  const L = [[], [], [], [], [], [], []];
  for (const e of template.entries) L[e.day].push(e.key);
  return L;
}
// Week variants evaluated for W weeks.
export function weekFlagSets(program, tier, template) {
  const sets = [];
  const hasComp = template.entries.some((e) => e.variants?.some((v) => v.when === "compWeek"));
  const sim = program.schedules?.simWeek?.[tier];
  const hasSim = sim && template.entries.some((e) => e.variants?.some((v) => v.when === "simWeek"));
  for (const parity of ["odd", "even"]) for (const comp of hasComp ? [false, true] : [false]) for (const simW of hasSim ? [false, true] : [false]) sets.push({ [parity]: true, compWeek: comp, simWeek: simW });
  return sets;
}
// Which session each entry runs in a week (variants applied, sessions unavailable at the tier dropped).
export function resolveWeek(program, tier, template, layout, flags = {}) {
  const byKey = Object.fromEntries(template.entries.map((e) => [e.key, e]));
  return layout.map((keys) => keys.map((k) => {
    const e = byKey[k];
    let session = e.session;
    for (const v of e.variants || []) {
      if (!flags[v.when]) continue;
      if (sessionAvailable(program.sessions[v.session], tier)) { session = v.session; break; }
    }
    return { key: k, session, origin: `${e.day}:${e.visit ?? 1}` };
  }).filter((x) => sessionAvailable(program.sessions[x.session], tier)));
}
export function tagWeek(program, rules, library, tier, days, weekType, flags = {}, opts = {}) {
  return days.map((d) => d.map((x) => ({ ...x, tags: sessionTags(program, rules, library, x.session, { tier, weekType, flags, testParts: x.testParts, testSession: x.testSession, templateSet: opts.templateSet }) })));
}

const has = (tags, list, rules) => list.some((t) => (t === "@hard" ? rules.hardTags.some((h) => tags.has(h)) : t === "@notLow" ? [...tags].some((x) => !rules.lowTags.includes(x)) : tags.has(t)));
const sevFor = (rule, tier, gap) => {
  const s = rule.sev[tier];
  if (!s || gap === Infinity) return null;
  if (rule.minGap && gap < rule.minGap) return null;
  if (rule.sameDayOnly && gap !== 0) return null;
  if (s.block != null && gap < s.block) return "block";
  if (s.warn != null && gap < s.warn) return "warn";
  return null;
};
export const gapText = (g) => (g === 0 ? "on the same day" : g === 1 ? "on back-to-back days" : `${g - 1} days apart`);
export const isLowDay = (d, rules) => d.every((x) => ![...x.tags].some((t) => rules.lowDayExcludes.includes(t)));
// Evaluate a week. Cyclic for repeating weeks; with `prev` (the 7 tagged days before) it is linear over 14 days
// and only reports issues that touch the second week (used for the test week).
export function evaluateWeek(program, rules, tier, tagged, { weekType = "W", warnOnly = false, prev = null } = {}) {
  const issues = [];
  const days = prev ? [...prev, ...tagged] : tagged;
  const N = days.length, cyclic = !prev, off = prev ? 7 : 0;
  const flat = [];
  days.forEach((d, di) => d.forEach((x, i) => flat.push({ ...x, day: di, idx: i })));
  const gapOf = (A, B) => {
    if (A.day === B.day) return A.idx < B.idx ? 0 : cyclic ? 7 : Infinity;
    return cyclic ? (B.day - A.day + 7) % 7 : B.day > A.day ? B.day - A.day : Infinity;
  };
  const touches = (...ds) => !prev || ds.some((d) => d >= off);
  const ruleSets = weekType === "X" ? [...rules.pairRules, ...rules.testRules] : rules.pairRules;
  for (const rule of ruleSets) {
    for (const A of flat) for (const B of flat) {
      if (A === B || !touches(A.day, B.day)) continue;
      if (!has(A.tags, rule.a, rules) || !has(B.tags, rule.b, rules)) continue;
      let gap = gapOf(A, B);
      if (rule.dir === "either") gap = Math.min(gap, gapOf(B, A));
      if (rule.exceptions?.some((ex) => ex.tiers.includes(tier) && (!ex.sameDay || A.day === B.day) && ex.bothTags.every((t) => A.tags.has(t) && B.tags.has(t)))) continue;
      const sev = sevFor(rule, tier, gap);
      if (sev) issues.push({ ruleId: rule.id, severity: sev, a: A.key, b: B.key, days: [A.day % 7, B.day % 7], gap, message: rule.message.replace("{gapText}", gapText(gap)) });
    }
  }
  const W = rules.weekRules;
  const param = (name) => program.ruleParams?.[name]?.[tier] ?? Object.values(W).find((r) => r.param === name).default[tier];
  days.forEach((d, di) => {
    if (!touches(di)) return;
    const visits = new Set(d.filter((x) => ![...x.tags].every((t) => W.W01.ignoreTags.includes(t))).map((x) => x.origin));
    const s = W.W01.sev[tier], n = visits.size;
    const sev = s.block != null && n >= s.block ? "block" : s.warn != null && n >= s.warn ? "warn" : null;
    if (sev) issues.push({ ruleId: "W01", severity: sev, days: [di % 7], message: `${n} sessions on ${WEEKDAYS[di % 7]}` });
  });
  const streaks = (pred) => {
    const on = days.map((d) => pred(d));
    const out = [];
    if (cyclic && on.every(Boolean)) return [{ len: N, days: [...Array(N).keys()] }];
    for (let s = 0; s < N; s++) {
      if (!on[s] || (cyclic ? on[(s + N - 1) % N] : s > 0 && on[s - 1])) continue;
      const ds = [];
      for (let k = s; on[cyclic ? k % N : k] && ds.length < N && (cyclic || k < N); k++) ds.push(cyclic ? k % N : k);
      if (ds.some((x) => x >= off)) out.push({ len: ds.length, days: ds.map((x) => x % 7) });
    }
    return out;
  };
  const isHard = (d) => d.some((x) => rules.hardTags.some((h) => x.tags.has(h)));
  for (const st of streaks((d) => d.length > 0)) if (param("maxConsecutiveDays") < 7 && st.len > param("maxConsecutiveDays")) issues.push({ ruleId: "W02", severity: "block", days: st.days, message: `${st.len} training days in a row` });
  for (const st of streaks(isHard)) if (st.len > param("maxHardStreak")) issues.push({ ruleId: "W03", severity: "block", days: st.days, message: `${st.len} hard days in a row` });
  for (const st of streaks((d) => d.some((x) => x.tags.has("heavyLower") || x.tags.has("volumeLower")))) if (st.len > W.W04.max) issues.push({ ruleId: "W04", severity: W.W04.sev[tier], days: st.days, message: W.W04.message });
  for (const st of streaks((d) => d.some((x) => x.tags.has("glycolytic")))) if (st.len > W.W05.max[tier]) issues.push({ ruleId: "W05", severity: W.W05.sev[tier], days: st.days, message: `${st.len} metcon days in a row` });
  if (!prev && tagged.every((d) => d.length > 0) && !tagged.some((d) => isLowDay(d, rules))) issues.push({ ruleId: "W06", severity: "block", days: [0, 1, 2, 3, 4, 5, 6], message: W.W06.message });
  if (warnOnly) issues.forEach((i) => { if (i.severity === "block") { i.severity = "warn"; i.downgraded = true; } });
  return issues;
}

// Test week (§e.5): start from the light X week, then add tests one at a time in priority order;
// a test that would add a block (against the X week and the week before it) is skipped.
export function testCandidates(program, tier, template, days) {
  const mode = program.testWeek?.mode;
  const cands = [];
  if (mode === "heavyBecomesTest") {
    days.forEach((d, di) => d.forEach((x) => {
      for (const p of partsForTier(program.sessions[x.session], tier)) {
        if (p.kind === "lift" && !p.noTest && (p.role === "heavy" || p.role === "test")) cands.push({ kind: "lift", lift: p.lift, key: x.key, part: p.id, day: di });
        if (p.kind === "conditioning" && program.testWeek.conditioningTests && program.conditioning[p.template]?.test)
          cands.push({ kind: program.conditioning[p.template].type === "run" ? "run" : "cond", key: x.key, part: p.id, day: di });
      }
    }));
    const seen = new Set();
    return cands.filter((c) => (c.kind !== "lift" ? true : seen.has(c.lift) ? false : (seen.add(c.lift), true)));
  }
  if (mode === "firstSessions") {
    const order = days.map((d, i) => (d.length ? i : -1)).filter((i) => i >= 0);
    const groups = order.length === 2 && program.testWeek.twoDay ? program.testWeek.twoDay : program.testWeek.sessions;
    groups.forEach((g, i) => order[i] != null && cands.push({ kind: "day", sessions: g, day: order[i], tryDays: order }));
  }
  if (mode === "byEntry") for (const te of template.testEntries || []) {
    const di = days.findIndex((d) => d.some((x) => x.key === te.anchor));
    if (di >= 0) cands.push({ kind: "day", sessions: te.sessions, day: di, anchor: te.anchor });
  }
  return cands;
}
function applyCandidate(program, tier, days, c) {
  const out = days.map((d) => d.map((x) => ({ ...x, testParts: x.testParts ? new Set(x.testParts) : undefined })));
  if (c.kind === "day") out[c.day] = c.sessions.filter((s) => sessionAvailable(program.sessions[s], tier)).map((s) => ({ key: s, session: s, origin: `test:${c.day}`, testSession: true }));
  else { const x = out[c.day].find((y) => y.key === c.key); x.testParts = new Set([...(x.testParts || []), c.part]); }
  return out;
}
export function planTestWeek(program, rules, library, tier, template, layout, opts = {}) {
  const prevDays = resolveWeek(program, tier, template, layout, { odd: true });
  const prev = tagWeek(program, rules, library, tier, prevDays, opts.prevWeekType || "W", { odd: true }, opts);
  let days = resolveWeek(program, tier, template, layout, { odd: true });
  const evalX = (d) => evaluateWeek(program, rules, tier, tagWeek(program, rules, library, tier, d, "X", {}, opts), { weekType: "X", prev, warnOnly: opts.warnOnly });
  const blocksOf = (iss) => new Set(iss.filter((i) => i.severity === "block").map((i) => `${i.ruleId}|${i.a}|${i.b}|${i.days}`));
  let base = blocksOf(evalX(days));
  const prio = program.testWeek?.priority || ["day", "lift", "run", "cond"];
  let cands = testCandidates(program, tier, template, days);
  if (opts.onlyLift) cands = cands.filter((c) => c.kind === "lift" && c.lift === opts.onlyLift);
  cands = cands.map((c, i) => ({ c, i })).sort((a, b) => prio.indexOf(a.c.kind) - prio.indexOf(b.c.kind) || a.i - b.i).map((x) => x.c);
  const tested = [], skipped = [];
  const usedDays = new Set();
  let after = -1;
  for (const c0 of cands) {
    // firstSessions: keep the order lower -> upper -> engine, but a test may slide to a later free training day
    const options = c0.tryDays ? c0.tryDays.filter((d) => d > after && !usedDays.has(d)).map((d) => ({ ...c0, day: d })) : [c0];
    let ok = false, because = null;
    for (const c of options) {
      const next = applyCandidate(program, tier, days, c);
      const iss = evalX(next);
      const nb = [...blocksOf(iss)].filter((k) => !base.has(k));
      if (nb.length) { because = because ?? nb[0].split("|")[0]; continue; }
      days = next; base = blocksOf(iss); tested.push(c); ok = true;
      if (c.tryDays) { usedDays.add(c.day); after = c.day; }
      break;
    }
    if (!ok) skipped.push({ ...c0, because: because ?? "noDay" });
  }
  const tagged = tagWeek(program, rules, library, tier, days, "X", {}, opts);
  return { days, tagged, prev, tested, skipped };
}

// Evaluate a layout across every week shape a block can produce (W variants, D, T, X).
export function evaluateLayout(program, rules, library, tier, template, layout, opts = {}) {
  const weekTypes = new Set(["W", "D", "X"]);
  for (const s of Object.values(program.weekLayouts[tier] || {})) for (const ch of s) weekTypes.add(ch);
  const warnOnly = !!(opts.templateSet && program.templateSets?.[opts.templateSet]?.rulesMode === "warnOnly");
  const o = { ...opts, warnOnly };
  const seen = new Map();
  const add = (iss, wt, flags) => {
    for (const i of iss) {
      const k = `${i.ruleId}|${i.severity}|${i.a ?? ""}|${i.b ?? ""}|${i.days.join(",")}`;
      if (!seen.has(k)) seen.set(k, { ...i, weekType: wt, flags });
    }
  };
  const skippedTests = [];
  for (const wt of weekTypes) {
    if (wt === "R") continue;
    if (wt === "X") {
      const cycle = opts.templateSet ? program.templateSets[opts.templateSet].cycleMode : program.cycleMode;
      const runs = cycle === "staggered" ? [...new Set(testCandidates(program, tier, template, resolveWeek(program, tier, template, layout, { odd: true })).filter((c) => c.kind === "lift").map((c) => c.lift))].map((l) => ({ onlyLift: l })) : [{}];
      for (const r of runs) {
        const plan = planTestWeek(program, rules, library, tier, template, layout, { ...o, ...r });
        add(evaluateWeek(program, rules, tier, plan.tagged, { weekType: "X", prev: plan.prev, warnOnly }), "X", {});
        skippedTests.push(...plan.skipped);
      }
      continue;
    }
    const flagSets = wt === "W" ? weekFlagSets(program, tier, template) : [{ odd: true }];
    for (const flags of flagSets) {
      const days = resolveWeek(program, tier, template, layout, flags);
      add(evaluateWeek(program, rules, tier, tagWeek(program, rules, library, tier, days, wt, flags, o), { weekType: wt, warnOnly }), wt, flags);
    }
  }
  const all = [...seen.values()];
  return { blocks: all.filter((i) => i.severity === "block"), warns: all.filter((i) => i.severity === "warn"), skippedTests };
}
// g.1 default layout for preferred weekdays: rotate template day groups onto the chosen days.
export function defaultLayout(program, rules, library, tier, days, preferredWeekdays, opts = {}) {
  const template = templateFor(program, tier, days, opts.templateSet);
  const tdays = [...new Set(template.entries.map((e) => e.day))].sort((a, b) => a - b);
  const pref = [...preferredWeekdays].sort((a, b) => a - b);
  if (pref.length !== tdays.length) throw new Error(`need ${tdays.length} weekdays`);
  const build = (assign) => {
    const L = [[], [], [], [], [], [], []];
    for (const e of template.entries) L[assign[tdays.indexOf(e.day)]].push(e.key);
    return L;
  };
  const cyc = (a, b) => Math.min((a - b + 7) % 7, (b - a + 7) % 7);
  const score = (assign) => {
    const L = build(assign);
    const r = evaluateLayout(program, rules, library, tier, template, L, opts);
    const disp = assign.reduce((s, d, i) => s + cyc(d, tdays[i]), 0);
    return { L, blocks: r.blocks.length, warns: r.warns.length, disp, issues: r };
  };
  let best = null;
  const consider = (assign, idx) => {
    const s = score(assign);
    const key = [s.blocks, s.warns, s.disp, idx];
    if (!best || key < best.key || cmp(key, best.key) < 0) best = { ...s, key, assign };
  };
  const cmp = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0; };
  for (let r = 0; r < pref.length; r++) consider(tdays.map((_, i) => pref[(i + r) % pref.length]), r);
  if (best.blocks > 0 && pref.length <= (opts.maxPermute ?? 6)) {
    let idx = pref.length;
    const permute = (arr, k) => {
      if (k === arr.length) { consider(arr.slice(), idx++); return; }
      for (let i = k; i < arr.length; i++) { [arr[k], arr[i]] = [arr[i], arr[k]]; permute(arr, k + 1); [arr[k], arr[i]] = [arr[i], arr[k]]; }
    };
    permute(pref.slice(), 0);
  }
  return { layout: best.L, blocked: best.issues.blocks, warned: best.issues.warns, assign: best.assign, templateId: Object.keys(program.templates).find((k) => program.templates[k] === template) };
}

// ---------------------------------------------------------------- validation
export function validate({ programs, rules, loads, library }, { verbose = false, scanWeekdays = true } = {}) {
  const errors = [], warnings = [], info = [];
  const ids = new Set(library.exercises.map((e) => e.id));
  library.byId = Object.fromEntries(library.exercises.map((e) => [e.id, e]));
  // 1. exercise ids
  let idCount = 0;
  for (const [pk, p] of Object.entries(programs)) {
    const walk = (o, where) => {
      if (Array.isArray(o)) return o.forEach((v, i) => walk(v, `${where}[${i}]`));
      if (!o || typeof o !== "object") return;
      for (const [k, v] of Object.entries(o)) {
        if (k === "exercise" && typeof v === "string") { idCount++; if (!ids.has(v)) errors.push(`${pk}: unknown exercise id "${v}" at ${where}.${k}`); }
        else if (k === "exercises" && Array.isArray(v)) v.forEach((x) => { idCount++; if (!ids.has(x)) errors.push(`${pk}: unknown exercise id "${x}" at ${where}.exercises`); });
        else if (k === "alternatives" && where.includes("variants")) Object.keys(v).forEach((x) => { idCount++; if (!ids.has(x)) errors.push(`${pk}: unknown variant id ${x}`); });
        else if (k === "movementMap") Object.values(v).forEach((m) => Object.values(m).forEach((x) => { idCount++; if (!ids.has(x)) errors.push(`${pk}: unknown movementMap id ${x}`); }));
        else walk(v, `${where}.${k}`);
      }
    };
    walk(p, pk);
    // every part resolves
    for (const [sk, s] of Object.entries(p.sessions)) for (const part of s.parts) {
      if (part.kind === "lift") {
        if (!p.lifts[part.lift]) errors.push(`${pk}.${sk}: lift ${part.lift} not in lifts`);
        for (const t of tiersOf(p)) {
          if (!inTier(part, t) || (s.tiers && !s.tiers.includes(t))) continue;
          const set = s.templateSet;
          const bk = liftBlockKey(p, t, part.lift, part.role, { templateSet: set });
          const tl = p.tiers[t].lifts?.[part.lift];
          if (!bk && !tl?.skillBlock) errors.push(`${pk}.${sk}.${part.id}: no block for ${part.lift} at ${t}`);
          if (bk && !p.blocks[bk]) errors.push(`${pk}: block ${bk} missing`);
          if (tl?.skillBlock && !p.skillBlocks?.[tl.skillBlock]) errors.push(`${pk}: skill block ${tl.skillBlock} missing`);
          for (const rb of tl?.rotation || []) if (!p.blocks[rb]) errors.push(`${pk}: rotation block ${rb} missing`);
          const exid = bk ? p.blocks[bk]?.exercise ?? p.lifts[part.lift]?.exercise : p.skillBlocks?.[tl?.skillBlock]?.exercise;
          if (!exid || !ids.has(exid)) errors.push(`${pk}.${sk}.${part.id}: lift ${part.lift} at ${t} has no valid exercise (${exid})`);
          if (part.variant && !p.variants?.[part.variant]) errors.push(`${pk}: variant ${part.variant} missing`);
        }
      } else if (part.kind === "accessory") { if (!part.exercise) errors.push(`${pk}.${sk}.${part.id}: accessory without exercise`); }
      else if (part.kind === "conditioning") { if (!p.conditioning?.[part.template]) errors.push(`${pk}.${sk}: conditioning ${part.template} missing`); }
      else if (part.kind === "skill") {
        for (const t of tiersOf(p)) {
          if (!inTier(part, t) || (s.tiers && !s.tiers.includes(t))) continue;
          const sb = p.tiers[t].skills?.[part.skill];
          if (sb && !p.skillBlocks[sb]) errors.push(`${pk}: skill block ${sb} missing (${t})`);
        }
      } else if (part.kind === "run") { if (!ids.has(part.exercise)) errors.push(`${pk}.${sk}: run exercise`); }
      else if (part.kind !== "note") errors.push(`${pk}.${sk}: unknown part kind ${part.kind}`);
    }
  }
  info.push(`exercise references checked: ${idCount}`);
  // 2. templates for every tier x day count
  let tplCount = 0;
  for (const [pk, p] of Object.entries(programs)) {
    for (const t of tiersOf(p)) {
      const d = p.tiers[t]?.days;
      if (!d) { errors.push(`${pk}: tier ${t} missing`); continue; }
      if (d.min < 2 || d.max > 7 || d.min > d.max || d.recommended < d.min || d.recommended > d.max) errors.push(`${pk}.${t}: bad day limits ${JSON.stringify(d)}`);
      for (let n = d.min; n <= d.max; n++) {
        const tpl = templateFor(p, t, n);
        if (!tpl) { errors.push(`${pk}.${t}: no template for ${n} days`); continue; }
        tplCount++;
        const dayset = new Set(tpl.entries.map((e) => e.day));
        if (dayset.size !== n || tpl.days !== n) errors.push(`${pk}.${t}.${n}: template has ${dayset.size} days`);
        const keys = new Set();
        for (const e of tpl.entries) {
          if (keys.has(e.key)) errors.push(`${pk}: duplicate entry key ${e.key}`);
          keys.add(e.key);
          if (!p.sessions[e.session]) errors.push(`${pk}: session ${e.session} missing`);
          for (const v of e.variants || []) if (!p.sessions[v.session]) errors.push(`${pk}: variant session ${v.session} missing`);
        }
        const avail = tpl.entries.filter((e) => sessionAvailable(p.sessions[e.session], t));
        if (new Set(avail.map((e) => e.day)).size !== n) errors.push(`${pk}.${t}.${n}: some template day has no session available at this tier`);
        for (const te of tpl.testEntries || []) { if (!keys.has(te.anchor)) errors.push(`${pk}: test anchor ${te.anchor}`); te.sessions.forEach((s) => p.sessions[s] || errors.push(`${pk}: test session ${s}`)); }
      }
    }
    for (const [setKey, set] of Object.entries(p.templateSets || {})) for (const [n, id] of Object.entries(set.templates)) if (!p.templates[id]) errors.push(`${pk}: templateSet ${setKey} ${n} -> ${id} missing`);
  }
  info.push(`tier x day-count templates checked: ${tplCount}`);
  // 2b. courses: every week has work in every session, the phases cover it, and
  // each week's parts say what they need (js/gen/course.js).
  for (const [pk, p] of Object.entries(programs)) {
    const c = p.course;
    if (!c) continue;
    const weeks = Array.from({ length: c.weeks }, (_, i) => i + 1);
    for (const w of weeks) if (!c.phases.some((x) => w >= x.from && w <= x.to)) errors.push(`${pk}: no phase covers week ${w}`);
    if (!(c.repeatFrom >= 1 && c.repeatFrom < c.weeks)) errors.push(`${pk}: bad repeatFrom ${c.repeatFrom}`);
    for (const v of c.versions) if (v.id !== "standard" && !p.templateSets?.[v.id]) errors.push(`${pk}: version ${v.id} has no template set`);
    for (const k of Object.keys(p.templateSets || {})) {
      const s = p.templateSets[k];
      if (!c.versions.some((v) => v.id === k)) errors.push(`${pk}: template set ${k} has no version`);
      for (let n = s.days.min; n <= s.days.max; n++) {
        const tpl = p.templates[s.templates[n]];
        if (!tpl) { errors.push(`${pk} ${k}: no template for ${n} days`); continue; }
        if (tpl.days !== n || new Set(tpl.entries.map((e) => e.day)).size !== n) errors.push(`${pk} ${k} ${n}: template has the wrong number of days`);
        if (new Set(tpl.entries.map((e) => e.key)).size !== tpl.entries.length) errors.push(`${pk} ${k} ${n}: duplicate entry key`);
        for (const e of tpl.entries) if (!p.sessions[e.session]) errors.push(`${pk}: session ${e.session} missing`);
      }
    }
    for (const [v, ks] of Object.entries(c.next)) for (const k of ks) if (!c.versions.some((x) => x.id === v) || !PROGRAM_KEYS.includes(k)) errors.push(`${pk}: next ${v} -> ${k}`);
    for (const [sk, s] of Object.entries(p.sessions)) for (const w of weeks) {
      const on = s.parts.filter((x) => !x.weeks || x.weeks.includes(w));
      if (!on.some((x) => x.kind !== "note")) errors.push(`${pk}.${sk}: nothing to do in week ${w}`);
      const ex = on.map((x) => (x.kind === "lift" ? p.lifts[x.lift].exercise : x.exercise)).filter(Boolean);
      if (new Set(ex).size !== ex.length) errors.push(`${pk}.${sk}: an exercise twice in week ${w}`);
    }
    if (p.runProgressions?.runWalk && p.runProgressions.runWalk.weeks.length !== c.weeks) errors.push(`${pk}: run/walk plan is not ${c.weeks} weeks`);
  }
  // 3. default layouts pass hard rules
  let layoutCount = 0;
  const lay = [];
  for (const [pk, p] of Object.entries(programs)) {
    for (const t of tiersOf(p)) {
      const d = p.tiers[t].days;
      for (let n = d.min; n <= d.max; n++) {
        const tpl = templateFor(p, t, n);
        const L = templateLayout(tpl);
        const r = evaluateLayout(p, rules, library, t, tpl, L);
        layoutCount++;
        lay.push({ pk, t, n, warns: r.warns.length, skipped: r.skippedTests });
        for (const b of r.blocks) errors.push(`${pk} ${t} ${n}-day default layout: BLOCK ${b.ruleId} ${b.a ?? ""}${b.b ? " -> " + b.b : ""} [${b.days.map((x) => WEEKDAYS[x]).join(",")}] week ${b.weekType}${b.flags?.compWeek ? " comp" : ""}${b.flags?.simWeek ? " sim" : ""}${b.flags?.even ? " even" : ""}: ${b.message}`);
        if (verbose) for (const w of r.warns) warnings.push(`${pk} ${t} ${n}-day: warn ${w.ruleId} ${w.a ?? ""}${w.b ? " -> " + w.b : ""} (${w.message})`);
      }
    }
    for (const [setKey, set] of Object.entries(p.templateSets || {})) {
      for (const [n, id] of Object.entries(set.templates)) for (const t of tiersOf(p)) {
        const tpl = p.templates[id];
        const r = evaluateLayout(p, rules, library, t, tpl, templateLayout(tpl), { templateSet: setKey });
        layoutCount++;
        for (const b of r.blocks) errors.push(`${pk} ${setKey} ${t} ${n}-day: BLOCK ${b.ruleId} ${b.a ?? ""}${b.b ? " -> " + b.b : ""}`);
        if (r.skippedTests.length && p.course) errors.push(`${pk} ${setKey} ${t} ${n}-day: a test is skipped (${r.skippedTests.map((c) => c.lift).join(", ")})`);
        if (t === "intermediate" || p.course) for (const w of r.warns) warnings.push(`${pk} templateSet "${setKey}" (${t}, ${n}-day, rules warn-only): ${w.ruleId}${w.downgraded ? " (block downgraded)" : ""} ${w.a ?? ""}${w.b ? " -> " + w.b : ""} [${w.days.map((x) => WEEKDAYS[x]).join(",")}]: ${w.message}`);
      }
    }
  }
  info.push(`default layouts evaluated (all week shapes, all tiers): ${layoutCount}; with warnings: ${lay.filter((x) => x.warns).length}`);
  const sk = lay.filter((x) => x.skipped.length);
  info.push(`test weeks planned: ${lay.length}; with a skipped test: ${sk.length}${sk.length ? " (" + sk.map((x) => `${x.pk} ${x.t} ${x.n}d: ${x.skipped.map((c) => (c.lift || c.part || c.sessions?.join("+")) + " [" + c.because + "]").join(", ")}`).join("; ") + ")" : ""}`);
  // 3b. other preferred-weekday choices (informational)
  if (scanWeekdays) {
    let subsets = 0, unsolvable = 0;
    const examples = [];
    for (const [pk, p] of Object.entries(programs)) for (const t of tiersOf(p)) {
      // A course's versions keep the person's weekdays too, so they are scanned as well.
      for (const set of [null, ...(p.course ? Object.keys(p.templateSets || {}) : [])]) {
        const d = set ? p.templateSets[set].days : p.tiers[t].days;
        for (let n = d.min; n <= d.max; n++) {
          for (let mask = 0; mask < 128; mask++) {
            const days = [0, 1, 2, 3, 4, 5, 6].filter((i) => mask & (1 << i));
            if (days.length !== n) continue;
            subsets++;
            const r = defaultLayout(p, rules, library, t, n, days, { maxPermute: 5, ...(set ? { templateSet: set } : {}) });
            if (r.blocked.length) { unsolvable++; if (examples.length < 6) examples.push(`${pk} ${t} ${days.map((x) => WEEKDAYS[x]).join("")}`); }
          }
        }
      }
    }
    info.push(`weekday choices scanned: ${subsets}; with no block-free layout: ${unsolvable}${examples.length ? " (e.g. " + examples.join("; ") + ")" : ""}`);
  }
  // 4. block plans 4..12
  let planCount = 0;
  for (const [pk, p] of Object.entries(programs)) for (const t of tiersOf(p)) for (let L = 4; L <= 12; L++) {
    for (const race of p.weekLayoutsRace ? [false, true] : [false]) {
      const s = weekLayout(p, t, L, { race });
      planCount++;
      if (s.length !== L) errors.push(`${pk} ${t} ${L}: layout ${s} has length ${s.length}`);
      const last = s[s.length - 1];
      if (last !== (race ? "R" : "X")) errors.push(`${pk} ${t} ${L}${race ? " race" : ""}: final week is ${last}, not ${race ? "R" : "X"}`);
      if (!/^[WDTXR]+$/.test(s)) errors.push(`${pk}: bad week code in ${s}`);
      const nW = [...s].filter((c) => c === "W").length;
      if (nW < 2) errors.push(`${pk} ${t} ${L}: only ${nW} build weeks`);
      const blocks = new Set();
      const tl = p.tiers[t];
      for (const v of Object.values(tl.liftBlocks || {})) blocks.add(v);
      for (const v of Object.values(tl.lifts || {})) { if (v.block) blocks.add(v.block); (v.rotation || []).forEach((b) => blocks.add(b)); }
      for (const bk of blocks) {
        const b = p.blocks[bk];
        const phases = b?.tierOverrides?.[t]?.phases ?? b?.phases;
        if (!phases?.length) continue;
        const alloc = allocatePhases(phases, nW);
        if (alloc[alloc.length - 1] < 1) errors.push(`${pk} ${t} ${L}: block ${bk} loses its peak phase (${alloc})`);
        if (nW >= phases.length && alloc.some((a) => a < 1)) errors.push(`${pk} ${t} ${L}: block ${bk} drops a phase with ${nW} build weeks (${alloc})`);
        if (alloc.reduce((a, c) => a + c, 0) !== nW) errors.push(`${pk} ${t} ${L}: block ${bk} allocation ${alloc} != ${nW}`);
      }
    }
  }
  info.push(`block plans checked (program x tier x 4..12 weeks${", + hyrox race plans"}): ${planCount}`);
  // 5. load table
  let prev = null;
  for (let n = 1; n <= 30; n += 0.5) {
    const v = loadPct(n, 0);
    if (prev != null && (n <= 20 ? !(v < prev) : v > prev)) errors.push(`load table not decreasing at n=${n}`);
    prev = v;
  }
  for (let r = 1; r <= 15; r++) for (let q = 0; q <= 5; q += 0.5) {
    if (r + q < 20 && !(loadPct(r, q + 0.5) < loadPct(r, q))) errors.push(`load table not decreasing in RIR at ${r}x${q}`);
    const g = loads.loadTable.grid[r]?.[q];
    if (g == null || Math.abs(g - loadPct(r, q)) > 1e-4) errors.push(`loads.json grid mismatch at ${r} reps RIR ${q}`);
  }
  if (Math.abs(0.9853 / (1 + 10 / 30) - 0.739) > 0.0005) errors.push("load table tail does not meet RTS at n=10");
  info.push("load table: strictly decreasing in reps+RIR up to 20 (flat beyond), continuous at n = 10, grid matches formula");
  // 6. weekly caps (informational)
  for (const [pk, p] of Object.entries(programs)) for (const [tag, caps] of Object.entries(p.weeklyCaps || {})) for (const t of tiersOf(p)) {
    const d = p.tiers[t].days;
    for (let n = d.min; n <= d.max; n++) {
      const tpl = templateFor(p, t, n);
      const days = resolveWeek(p, t, tpl, templateLayout(tpl), { odd: true });
      const tagged = tagWeek(p, rules, library, t, days, "W", { odd: true });
      const cnt = tag === "heavyLowerPlusHinge" ? tagged.flat().filter((x) => x.tags.has("heavyLower")).length : tagged.flat().filter((x) => x.tags.has(tag)).length;
      const cap = caps[t];
      if (typeof cap === "number" && cnt > cap) warnings.push(`${pk} ${t} ${n}-day: ${cnt} ${tag} sessions > weekly cap ${cap}`);
    }
  }
  return { errors, warnings, info };
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("validate-program-data.mjs")) {
  const verbose = process.argv.includes("--verbose");
  let data;
  try { data = loadAll(); } catch (e) { console.error("PARSE ERROR:", e.message); process.exit(1); }
  console.log(`parsed: ${PROGRAM_KEYS.map((k) => k + ".json").join(", ")}, rules.json, loads.json`);
  const { errors, warnings, info } = validate(data, { verbose, scanWeekdays: !process.argv.includes("--fast") });
  for (const i of info) console.log("  ok  " + i);
  for (const w of warnings) console.log("  warn " + w);
  for (const e of errors) console.log("  ERR " + e);
  console.log(errors.length ? `FAILED: ${errors.length} error(s), ${warnings.length} warning(s)` : `CLEAN: 0 errors, ${warnings.length} warning(s)`);
  process.exit(errors.length ? 1 : 0);
}
