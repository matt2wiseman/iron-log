// Scheduler (engine.md §g): default layouts, weekday suggestions, move
// validation and fatigue chips. Pure; program data comes from `data`.
import * as A from "./adjacency.js";
import { dataOf } from "./context.js";
import { describeDays } from "./guidance.js";
import { WEEKDAYS, memo } from "./util.js";

const layoutCache = new Map();
const isTemplateSet = (s) => s && s !== "standard";
const setOpt = (templateSet) => (isTemplateSet(templateSet) ? { templateSet } : {});

export const layoutKey = (tier, days, templateSet = "standard") => `${tier}:${days}:${templateSet || "standard"}`;
// A layout for one training week only (moves in a test week, UX §3.3).
export const weekLayoutKey = (key, weekId) => `${key}@${weekId}`;
export const emptyLayout = () => [[], [], [], [], [], [], []];
export const layoutDays = (layout) => layout.map((d, i) => (d.length ? i : -1)).filter((i) => i >= 0);

export function templateFor(program, tier, days, { templateSet, data } = {}) {
  const p = typeof program === "string" ? dataOf(data).programs[program] : program;
  return A.templateFor(p, tier, days, isTemplateSet(templateSet) ? templateSet : undefined);
}
export const templateIdOf = (program, template) => Object.keys(program.templates).find((k) => program.templates[k] === template) ?? null;

// Issue a/b/days as directed text, to match a warn against a block.
const issueSpot = (i) => `${i.ruleId}|${i.a ?? ""}|${i.b ?? ""}|${i.days.join(",")}`;

// §g.1. Memoised: the layout search runs the full rule set many times.
export function defaultLayout(programKey, tier, days, preferredWeekdays, { templateSet, data } = {}) {
  const D = dataOf(data);
  const p = D.programs[programKey];
  const pref = preferredWeekdays ? [...preferredWeekdays].sort((a, b) => a - b) : null;
  const key = `${programKey}|${tier}|${days}|${pref ? pref.join("") : "-"}|${templateSet || "standard"}|${data ? "x" : ""}`;
  const run = () => {
    const tpl = A.templateFor(p, tier, days, isTemplateSet(templateSet) ? templateSet : undefined);
    if (!tpl) throw new Error(`${programKey}: no ${days}-day template at ${tier}`);
    const tdays = [...new Set(tpl.entries.map((e) => e.day))].sort((a, b) => a - b);
    const r = A.defaultLayout(p, D.rules, D.library, tier, days, pref || tdays, setOpt(templateSet));
    // A warn at the same spot as a block of the same rule adds nothing.
    const blockSpots = new Set(r.blocked.map(issueSpot));
    const warned = r.warned.filter((i) => !blockSpots.has(issueSpot(i)));
    return { layout: r.layout, templateId: r.templateId, blocked: r.blocked, warned, assign: r.assign };
  };
  const out = data ? run() : memo(layoutCache, key, run);
  return { ...out, layout: out.layout.map((d) => d.slice()) };
}
export const arrange = defaultLayout;

function combinations(n, k, start = 0, acc = [], out = []) {
  if (acc.length === k) { out.push(acc.slice()); return out; }
  for (let i = start; i < n; i++) { acc.push(i); combinations(n, k, i + 1, acc, out); acc.pop(); }
  return out;
}

// §g.1: weekday sets of the same size whose default layout has no block,
// ordered by overlap with the preferred days (then by fewest warnings).
export function suggestWeekdays(programKey, tier, days, preferred = [], { templateSet, data, limit = 5 } = {}) {
  const pref = new Set(preferred);
  const rows = [];
  for (const set of combinations(7, days)) {
    const r = defaultLayout(programKey, tier, days, set, { templateSet, data });
    if (r.blocked.length) continue;
    rows.push({ set, overlap: set.filter((d) => pref.has(d)).length, warns: r.warned.length });
  }
  rows.sort((a, b) => b.overlap - a.overlap || a.warns - b.warns || a.set.join("").localeCompare(b.set.join("")));
  return rows.filter((r) => r.set.join() !== [...pref].sort((a, b) => a - b).join()).slice(0, limit).map((r) => r.set);
}

// Short label for an issue: the week rule's label, or the message without its gap text.
export function issueShort(issue, rules) {
  const w = rules.weekRules?.[issue.ruleId];
  if (w?.label) return w.label;
  return issue.message.replace(/ (on the same day|on back-to-back days|\d+ days apart)$/, "").replace(/ within .*$/, "");
}
const present = (i, rules) => ({ ruleId: i.ruleId, severity: i.severity, ...(i.a != null ? { a: i.a, b: i.b } : {}), days: i.days.slice(),
  ...(i.gap != null ? { gap: i.gap } : {}), weekType: i.weekType, message: i.message, short: issueShort(i, rules), long: i.message,
  ...(i.downgraded ? { downgraded: true } : {}) });

// evaluateLayout over every week shape (§g.3).
export function evaluateLayout(programKey, tier, layout, { templateSet, days, data } = {}) {
  const D = dataOf(data);
  const p = D.programs[programKey];
  const n = days ?? layoutDays(layout).length;
  const tpl = A.templateFor(p, tier, n, isTemplateSet(templateSet) ? templateSet : undefined);
  if (!tpl) throw new Error(`${programKey}: no ${n}-day template at ${tier}`);
  return A.evaluateLayout(p, D.rules, D.library, tier, tpl, layout, setOpt(templateSet));
}

// UX: issues with level/short/long; `testWeek` limits them to the X week.
export function checkLayout(layout, { program, tier, templateSet, days, testWeek = false, data } = {}) {
  const D = dataOf(data);
  const r = evaluateLayout(program, tier, layout, { templateSet, days, data });
  return [...r.blocks, ...r.warns].filter((i) => !testWeek || i.weekType === "X")
    .map((i) => ({ ...present(i, D.rules), level: i.severity }));
}

const diffKey = (i) => `${i.ruleId}|${i.severity}|${i.a ?? ""}|${i.b ?? ""}${i.a ? "" : "|" + i.days.join(",")}`;

export function swapDays(layout, a, b) {
  const L = layout.map((d) => d.slice());
  [L[a], L[b]] = [L[b], L[a]];
  return L;
}

// §g.3. from = { day } moves or swaps a whole day; from = { key } moves one
// session (to an empty day: move; to an occupied day: join as its next visit).
export function validateMove(layout, from, { program, tier, templateSet, days, data } = {}) {
  const D = dataOf(data);
  const n = days ?? layoutDays(layout).length;
  const opts = { templateSet, days: n, data };
  const before = evaluateLayout(program, tier, layout, opts);
  const bset = new Map([...before.blocks, ...before.warns].map((i) => [diffKey(i), i]));
  const fromDay = from.day ?? layout.findIndex((d) => d.includes(from.key));
  if (fromDay < 0) throw new Error(`session ${from.key} is not in the layout`);
  const targets = [];
  for (let d = 0; d < 7; d++) {
    if (d === fromDay) continue;
    const L = layout.map((x) => x.slice());
    let action;
    if (from.key != null && layout[fromDay].length > 1) {
      action = L[d].length ? "join" : "move";
      L[fromDay] = L[fromDay].filter((k) => k !== from.key);
      L[d].push(from.key);
    } else {
      action = L[d].length ? "swap" : "move";
      if (action === "move") { L[d] = L[fromDay]; L[fromDay] = []; } else [L[d], L[fromDay]] = [L[fromDay], L[d]];
    }
    const after = evaluateLayout(program, tier, L, opts);
    const aset = new Map([...after.blocks, ...after.warns].map((i) => [diffKey(i), i]));
    const added = [...aset].filter(([k]) => !bset.has(k)).map(([, i]) => i);
    const resolved = [...bset].filter(([k]) => !aset.has(k)).map(([, i]) => present(i, D.rules));
    const blocked = added.filter((i) => i.severity === "block").map((i) => present(i, D.rules));
    const warned = added.filter((i) => i.severity === "warn").map((i) => present(i, D.rules));
    targets.push({ day: d, action, ok: blocked.length === 0, blocked, warned, resolved, layout: L });
  }
  return { from: { day: fromDay, ...(from.key != null ? { key: from.key } : {}) }, targets };
}

// §g.4: at most two chips, in this order, skipping tags implied by a shown one.
export const CHIP_ORDER = ["testLower", "testHinge", "testUpper", "testEngine", "timeTrial", "raceSim", "heavyHinge", "heavyLower", "olyHeavy",
  "hardRun", "thresholdRun", "compromisedRun", "glycolytic", "sledHeavy", "volumeLower", "longRun", "heavyPush", "heavyPull",
  "gymnasticsVolume", "aerobicThreshold", "aerobicEasy", "recovery"];
export function dayFatigueChips(sessionOrTags, { data } = {}) {
  const { rules } = dataOf(data);
  const tags = new Set(sessionOrTags instanceof Set ? sessionOrTags : Array.isArray(sessionOrTags) ? sessionOrTags : sessionOrTags?.tags || []);
  const impliedBy = (t) => { const out = new Set(); const walk = (x) => (rules.implies[x] || []).forEach((y) => { if (!out.has(y)) { out.add(y); walk(y); } }); walk(t); return out; };
  const hidden = new Set();
  for (const t of tags) impliedBy(t).forEach((x) => { if (x !== t) hidden.add(x); });
  return CHIP_ORDER.filter((t) => tags.has(t) && !hidden.has(t)).slice(0, 2);
}

// §c.5 (UX): the day counts a program offers at a tier.
// `templateSet`: a course version (or classic week) with its own counts.
export function validDayCounts(programKey, tier, { templateSet, data } = {}) {
  const p = dataOf(data).programs[programKey];
  const t = (isTemplateSet(templateSet) && p.templateSets?.[templateSet]) || p.tiers[tier];
  const lim = t.days || {};
  const options = [], unavailable = [];
  for (let n = 2; n <= 7; n++) {
    const id = t.templates?.[n];
    if (id && n >= (lim.min ?? 2) && n <= (lim.max ?? 7)) options.push({ n, templateId: id, description: describeDays(programKey, tier, n, { templateSet, data }) || `${n} days`, recommended: n === lim.recommended });
    else unavailable.push({ n, reason: n < (lim.min ?? 2) ? `At least ${lim.min} days ${p.course ? "in this version" : "at this level"}` : `At most ${lim.max} days ${p.course ? "in this version" : "at this level"}` });
  }
  return { options, unavailable };
}

export { WEEKDAYS };
