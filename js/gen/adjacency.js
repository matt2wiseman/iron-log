// Session fatigue tags, adjacency rules and the test-week planner
// (engine.md §b.2-§b.4, §e.5, §g). Ported verbatim from
// docs/spec/validate-program-data.mjs; keep the two in step (test/gen checks
// they agree on every program, tier and day count).
//
// `library` is an expanded library (js/gen/library.js) with `byId`.
import { tierIndex, WEEKDAYS } from "./util.js";

export const inTier = (part, tier) => {
  const ti = tierIndex(tier);
  if (part.tiers && !part.tiers.includes(tier)) return false;
  if (part.minTier && ti < tierIndex(part.minTier)) return false;
  if (part.maxTier && ti > tierIndex(part.maxTier)) return false;
  return true;
};
export const partsForTier = (session, tier) => session.parts.filter((p) => inTier(p, tier));
// A session's label from the parts this tier has (audit C5): `labelParts`
// [{ text, part? }] keeps a segment only when its part is in the tier.
export function sessionLabel(session, tier) {
  if (!session) return "";
  if (!Array.isArray(session.labelParts) || !tier) return session.label || "";
  const ids = new Set(partsForTier(session, tier).map((p) => p.id));
  return session.labelParts.filter((s) => !s.part || ids.has(s.part)).map((s) => s.text).join(session.labelJoin ?? " / ") || session.label || "";
}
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
export const RUN_TAGS = { intervals: ["hardRun"], threshold: ["thresholdRun"], tempoLite: ["thresholdRun"], subThreshold: ["subThreshold"], longRun: ["longRun"], easy: ["aerobicEasy"], easyStrides: ["aerobicEasy"], crossTrain: ["aerobicEasy"], timeTrial: ["timeTrial"], sharpener: ["hardRun"], runWalk: ["aerobicEasy"] };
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

export const has = (tags, list, rules) => list.some((t) => (t === "@hard" ? rules.hardTags.some((h) => tags.has(h)) : t === "@notLow" ? [...tags].some((x) => !rules.lowTags.includes(x)) : tags.has(t)));
export const sevFor = (rule, tier, gap) => {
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
// Candidates for one lift's own test (staggered programs). A lift with no
// heavy part in the week (CF Class 2 days: the press and the Olympic slot
// are medium) is checked on its first part instead, so its clock can move on
// rather than sit in a test week with nothing to log (release QA).
export function liftTestCandidates(program, tier, template, days, lift) {
  const cands = testCandidates(program, tier, template, days).filter((c) => c.kind === "lift" && c.lift === lift);
  if (cands.length || program.testWeek?.mode !== "heavyBecomesTest") return cands;
  for (let di = 0; di < days.length; di++) for (const x of days[di]) {
    const p = partsForTier(program.sessions[x.session], tier).find((q) => q.kind === "lift" && q.lift === lift);
    if (p) return [{ kind: "lift", lift, key: x.key, part: p.id, day: di }];
  }
  return [];
}
export function applyCandidate(program, tier, days, c) {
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
  let cands = opts.onlyLift ? liftTestCandidates(program, tier, template, days, opts.onlyLift) : testCandidates(program, tier, template, days);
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
