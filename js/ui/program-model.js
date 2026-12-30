// Program tab: pure helpers behind the day editor and the plan-change sheets.
// No DOM and no STATE, so test/ui-program can run them under node --test.
//
//   - words: dates, weekday lists, fatigue chip labels, rule issues
//   - the week: per-day titles and chips for a layout, accepted warnings,
//     move-target states from validateMove
//   - plan changes: the plain-words preview (what changes, from when, what
//     stays) for block length, level, days, program and the classic offer
//   - undo: put back exactly what one plan action changed

import * as G from "../gen/index.js";
import * as A from "../gen/adjacency.js";
import { tp } from "./strings-program.js";

export const WD_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const WD_LONG = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const TIER_LABEL = { beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced", elite: "Elite" };
export const TIERS = ["beginner", "intermediate", "advanced", "elite"];

// ---------------------------------------------------------------- words
// "Mon 7 Dec" from "2026-12-07"; "No date" for anything else.
export function fmtDateKey(key){
  if(typeof key !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return "No date";
  const [y, m, d] = key.split("-").map(Number);
  const wd = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
  return `${WD_SHORT[wd]} ${d} ${MONTHS[m - 1]}`;
}
// "Mon Tue Thu" (sorted, no repeats).
export const dayListShort = days => [...new Set(days)].sort((a, b) => a - b).map(d => WD_SHORT[d]).join(" ");
// "Mon, Tue" or "Mon-Sat" for longer runs, in the order given.
export function dayRun(days){
  const u = [...new Set(days)];
  if(u.length <= 2) return u.map(d => WD_SHORT[d]).join(", ");
  return `${WD_SHORT[u[0]]}-${WD_SHORT[u[u.length - 1]]}`;
}
// "a, b and c"
export const andList = xs => xs.length <= 1 ? (xs[0] || "") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
const noStop = s => String(s || "").replace(/\.\s*$/, "");

// Fatigue chip words (§3.2): the spec's plain words, else the engine's label.
const TAG_WORDS = { heavyLower: "tag.heavyLower", heavyHinge: "tag.heavyLower", heavyPush: "tag.heavyUpper", heavyPull: "tag.heavyUpper",
  explosive: "tag.explosive", hardRun: "tag.keyRunHard", longRun: "tag.longRun", sledHeavy: "tag.sledHeavy" };
export function tagLabel(tag, rules){
  if(TAG_WORDS[tag]) return tp(TAG_WORDS[tag]);
  return rules?.tags?.[tag]?.label || tag;
}
export function chipLabels(tags, rules){
  return [...new Set(tags.map(x => tagLabel(x, rules)))];
}

// ---------------------------------------------------------------- the week
export const layoutsEqual = (a, b) => JSON.stringify(a || []) === JSON.stringify(b || []);
export const layoutDays = layout => layout.map((d, i) => (d.length ? i : -1)).filter(i => i >= 0);

// A session key's label (template entry -> session, or a session key itself).
export function sessionLabel(program, key, template){
  const e = template?.entries?.find(x => x.key === key);
  const s = program.sessions[e ? e.session : key] || program.sessions[String(key).replace(/~\d+$/, "")];
  return s?.label || String(key);
}

// Per weekday: titles and up to two chips of the week (a build week by
// default, so a deload week doesn't hide why a move is blocked; "X" for a
// test week).
export function weekView(programKey, { tier, templateSet, layout, weekType = "W", data } = {}){
  const D = G.defaultData();
  const p = (data || D).programs[programKey];
  const rules = (data || D).rules, library = (data || D).library;
  const n = layoutDays(layout).length;
  const set = templateSet && templateSet !== "standard" ? templateSet : undefined;
  const tpl = A.templateFor(p, tier, n, set);
  if(!tpl) return layout.map(() => ({ title: "", chips: [], tags: [] }));
  const days = A.resolveWeek(p, tier, tpl, layout, { odd: true });
  const tagged = A.tagWeek(p, rules, library, tier, days, weekType, { odd: true }, set ? { templateSet: set } : {});
  return tagged.map(d => {
    const tags = [...new Set(d.flatMap(x => [...x.tags]))];
    const chips = G.dayFatigueChips(tags, { data });
    return { title: d.map(x => G.sessionLabel(p.sessions[x.session], tier) || x.key).join(" + "), chips: chipLabels(chips, rules), tags };
  });
}

// An issue in plain words. short: "Two heavy lower-body sessions (Mon, Tue)."
// long: the rule's message, then which sessions and days.
export function issueWords(issue, { program, template } = {}){
  issue = inOrder(issue);
  const days = issue.days || [];
  const short = `${noStop(issue.short || issue.message)} (${dayRun(days)}).`;
  let long = noStop(issue.long || issue.message);
  if(issue.a != null && issue.b != null && program){
    const a = sessionLabel(program, issue.a, template), b = sessionLabel(program, issue.b, template);
    const da = WD_LONG[days[0]], db = WD_LONG[days[1] ?? days[0]];
    long += a === b && da === db ? `: ${a} on ${da}.` : `: ${a} on ${da} and ${b} on ${db}.`;
  } else long += ` (${dayRun(days)}).`;
  return { short, long, ruleId: issue.ruleId, severity: issue.severity || issue.level, days };
}
// Pair rules can report a clash once from each side; read it from the
// earlier day (Sunday then Monday across the week's wrap).
function inOrder(i){
  const d = i.days || [];
  if(d.length !== 2 || d[0] === d[1]) return i;
  return (d[1] - d[0] + 7) % 7 <= (d[0] - d[1] + 7) % 7 ? i : { ...i, a: i.b, b: i.a, days: [d[1], d[0]] };
}
const issueId = x => { const i = inOrder(x); return `${i.ruleId}|${i.a ?? ""}|${i.b ?? ""}|${(i.days || []).join(",")}`; };
const uniqueIssues = list => { const seen = new Set(); return list.filter(i => { const k = issueId(i); if(seen.has(k)) return false; seen.add(k); return true; }); };

// A move target in move mode (§3.3 table). testWeek: only the test week's
// own issues count (moves then apply to that week only).
export function targetView(target, { testWeek = false, program, template, sourceTitle, targetTitle } = {}){
  const only = list => uniqueIssues((list || []).filter(i => !testWeek || i.weekType === "X"));
  const blocked = only(target.blocked).map(i => issueWords(i, { program, template }));
  const warned = only(target.warned).map(i => issueWords(i, { program, template }));
  const empty = target.action === "move";
  const okLabel = empty ? tp("move.ok.empty") : tp("move.ok.swap");
  const more = (list) => list.length > 1 ? tp("move.more", { short: noStop(list[0].short), n: list.length - 1 }) : list[0].short;
  if(blocked.length){
    return { state: "block", label: tp("move.blocked.label"), line: tp("move.blocked.prefix", { short: more(blocked) }), issues: blocked, warned };
  }
  if(warned.length) return { state: "warn", label: okLabel, line: more(warned), issues: warned };
  return { state: "ok", label: okLabel, line: empty ? "" : tp("move.ok.swapWith", { session: targetTitle || sourceTitle || "" }), issues: [] };
}

// Warnings the person accepted: ones in their layout that the recommended
// layout doesn't have (the recommended one's own warnings aren't theirs).
export function acceptedWarnings(current, recommended){
  const base = new Set(recommended.map(issueId));
  return uniqueIssues(current.filter(i => (i.level || i.severity) === "warn" && !base.has(issueId(i))));
}

// "Mon Upper A · Tue Lower A · Thu Upper B"
export function weekListing(view, layout){
  return layout.map((d, i) => (d.length ? `${WD_SHORT[i]} ${view[i].title}` : null)).filter(Boolean).join(" · ");
}
// Sessions a new week drops or adds compared with the old one, by label.
export function weekDiff(oldView, oldLayout, newView, newLayout){
  const labels = (view, layout) => layout.flatMap((d, i) => (d.length ? view[i].title.split(" + ") : []));
  const count = xs => xs.reduce((m, x) => m.set(x, (m.get(x) || 0) + 1), new Map());
  const a = count(labels(oldView, oldLayout)), b = count(labels(newView, newLayout));
  const dropped = [], added = [];
  const put = (list, k, n) => { if(n > 0) list.push(n > 1 ? `${n} x ${k}` : k); };
  for(const [k, n] of a) put(dropped, k, n - (b.get(k) || 0));
  for(const [k, n] of b) put(added, k, n - (a.get(k) || 0));
  return { dropped, added };
}

// ---------------------------------------------------------------- block card
export const CELL = { W: { cls: "b", txt: null, word: "building" }, D: { cls: "d", txt: "D", word: "deload" },
  T: { cls: "tp", txt: "TP", word: "taper" }, X: { cls: "t", txt: "T", word: "test" }, R: { cls: "t", txt: "R", word: "race" } };

// Status line under the strip (§3.1).
// Beginners (linear) get the check-in words instead of test ones. A race
// block has no test: the race line says when it is.
export function blockStatus(pos, { linear = false } = {}){
  if(!pos || pos.staggered) return "";
  const k = linear ? "prog.checkin" : "prog.block";
  if(pos.testOpen) return tp(`${k}.testOpen`);
  if(pos.testSkipped) return tp(`${k}.testSkipped`);
  if(pos.overdue) return tp(`${k}.overdue`);
  const lay = pos.layout || "";
  if(pos.weekType === "R") return "";
  if(pos.weekType === "X") return tp(`${k}.${linear ? "now" : "testNow"}`);
  if(lay.indexOf("X") < 0) return pos.weekType === "D" ? tp("prog.block.deloadOnly") : "";
  const x = lay.indexOf("X");
  if(pos.weekType === "D") return tp(`${k}.deloadNow`, { t: x + 1 });
  const left = x - pos.weekIndex;
  if(left === 1) return tp(`${k}.${linear ? "next" : "testNext"}`);
  if(left > 1) return tp(`${k}.${linear ? "in" : "testIn"}`, { n: left });
  return "";
}
// A cell's word in the week picker ("6 check-in" for beginners).
export const cellWord = (c, linear = false) => c === "X" && linear ? tp("prog.checkin.word") : (CELL[c] || CELL.W).word;

// The week the next block starts (for "From the next block"), never before next Monday.
export function nextBlockWeek(pos, thisWeek){
  const nextMonday = G.addWeeks(thisWeek, 1);
  if(!pos || pos.staggered || pos.overdue || pos.weekType === "X" || pos.weekType === "R") return nextMonday;
  const w = G.addWeeks(pos.startWeekId, pos.blockWeeks);
  return w > nextMonday ? w : nextMonday;
}

// ---------------------------------------------------------------- plan changes
// Every preview is { heading, groups: [{ title, lines }], confirm }.
const group = (title, lines) => ({ title, lines: lines.filter(Boolean) });
const fromTitle = (weekId, thisWeek) => weekId === thisWeek ? tp("plan.preview.now") : tp("plan.preview.from", { date: fmtDateKey(weekId) });
const keptGroup = (lines) => group(tp("plan.preview.kept"), [...lines, tp("plan.kept.logs")]);

// Block length L -> n (engine §e.6: from next Monday; in a test week, from the next block).
export function blockLengthPreview({ program, tier, pos, thisWeek, n }){
  const nextMonday = G.addWeeks(thisWeek, 1);
  const heading = tp("plan.block.title", { n });
  const shape = G.describeLayout(G.weekLayout(program, tier, n));
  const confirm = tp("change.confirm");
  if(!pos) return { heading, groups: [group(fromTitle(nextMonday, thisWeek), [tp("plan.block.next", { shape })]), keptGroup([])], confirm };
  if(pos.staggered){
    return { heading, confirm, groups: [group(fromTitle(nextMonday, thisWeek), [tp("plan.block.staggered", { n, last: n - 1 })]), keptGroup([tp("plan.kept.positionLifts")])] };
  }
  if(pos.weekType === "X" || pos.overdue){
    return { heading, confirm, groups: [group(tp("plan.preview.next"), [tp("plan.block.next", { shape })]), keptGroup([tp("plan.block.inTest")])] };
  }
  const w = pos.weekIndex + 1;
  if(n <= w){
    return { heading, confirm, groups: [group(fromTitle(nextMonday, thisWeek), [tp("change.block.short", { w })]),
      group(tp("plan.preview.next"), [tp("plan.block.next", { shape })]), keptGroup([])] };
  }
  const lay = G.weekLayout(program, tier, n);
  const d = [...lay].findIndex((c, i) => c === "D" && i > pos.weekIndex);
  const body = d >= 0 ? tp("change.block.body", { n, w, d: d + 1 }).replace(/^[^?]*\?\s*/, "") : tp("plan.block.noDeload", { w, n });
  return { heading, confirm, groups: [group(fromTitle(nextMonday, thisWeek), [body]), keptGroup([])] };
}

// The level sheet's description of a level (§8.2 level.*.how).
export function levelHow(tier, { min = 4, max = 12 } = {}){
  return tp(`level.${tier}.how`, { min, max });
}

// Level change. field: "tier" | "strengthTier" | "runTier" (hybrid).
// opt: "next" (from the next block) | "now" (new block next Monday) | null.
// Returns the preview plus the events to write: { change, start } (start =
// the week a new block begins, or null).
export function levelPreview({ program, cur, field = "tier", level, pos, thisWeek, opt, resetsLayout, effTier, daysLine }){
  const nextMonday = G.addWeeks(thisWeek, 1);
  const name = TIER_LABEL[level] || level;
  const from = cur.tier;
  const to = effTier || level;
  const heading = field === "strengthTier" ? tp("plan.level.title.strength", { level: name })
    : field === "runTier" ? tp("plan.level.title.run", { level: name })
    : from === "beginner" && to !== "beginner" ? tp("change.levelUpFromBeginner.title", { level: name })
    : to === "beginner" && from !== "beginner" ? tp("change.toBeginner.title")
    : tp("change.level.title", { level: name });
  const extra = [effTier && effTier !== level ? tp("plan.level.hybridMin", { level: TIER_LABEL[effTier] }) : null,
    daysLine || null, resetsLayout ? tp("plan.week.layoutResetLevel", { level: TIER_LABEL[to] }) : null];
  const difference = noStop(levelHow(to));
  const base = { heading, confirm: tp("change.confirm") };
  if(from === to){
    return { ...base, weekId: nextMonday, start: null, options: null,
      groups: [group(fromTitle(nextMonday, thisWeek), [tp("plan.level.fromMonday", { level: name, date: fmtDateKey(nextMonday) }), ...extra]), keptGroup([])] };
  }
  if(from === "beginner"){
    const lay = G.weekLayout(program, to, cur.blockWeeks || 6);
    const body = lay.includes("D") ? tp("change.levelUpFromBeginner.body", { date: fmtDateKey(nextMonday), weeks: lay.length })
      : tp("plan.level.upBody", { date: fmtDateKey(nextMonday), weeks: lay.length });
    return { ...base, weekId: nextMonday, start: nextMonday, options: null,
      groups: [group(fromTitle(nextMonday, thisWeek), [body, ...extra]), keptGroup([])] };
  }
  if(to === "beginner"){
    return { ...base, weekId: nextMonday, start: null, options: null,
      groups: [group(fromTitle(nextMonday, thisWeek), [tp("plan.level.toBeginner", { date: fmtDateKey(nextMonday) }), ...extra]), keptGroup([])] };
  }
  const nextBlock = nextBlockWeek(pos, thisWeek);
  if(pos && !pos.staggered && nextBlock !== nextMonday){
    const o = opt === "now" ? "now" : "next";
    const options = [{ id: "next", label: tp("change.level.optNext") }, { id: "now", label: tp("change.level.optNow") }];
    if(o === "next"){
      return { ...base, weekId: nextBlock, start: null, options, opt: o,
        groups: [group(fromTitle(nextBlock, thisWeek), [tp("change.level.body", { level: name, difference, date: fmtDateKey(nextBlock) }), ...extra]),
          keptGroup([tp("plan.kept.block")])] };
    }
    return { ...base, weekId: nextMonday, start: nextMonday, options, opt: o,
      groups: [group(fromTitle(nextMonday, thisWeek), [tp("plan.level.difference", { level: name, difference }) + ".", tp("plan.level.startNow", { level: name, date: fmtDateKey(nextMonday) }), tp("plan.level.startNow.kept"), ...extra]),
        keptGroup([])] };
  }
  // Lifts on their own clocks, or the next block starts next Monday anyway.
  const keep = pos && pos.staggered ? [tp("plan.kept.positionLifts")] : [];
  return { ...base, weekId: nextMonday, start: null, options: null,
    groups: [group(fromTitle(nextMonday, thisWeek), [tp("plan.level.difference", { level: name, difference }) + ".", tp("plan.level.fromMonday", { level: name, date: fmtDateKey(nextMonday) }), ...extra]), keptGroup(keep)] };
}

// Days per week / which weekdays.
//   applyNow: a weekday-only change applied to the standing layout now.
export function daysPreview({ cur, pos, thisWeek, n, days, oldView, oldLayout, newView, newLayout, custom, weekId, applyNow }){
  const sameCount = n === cur.daysPerWeek;
  const heading = sameCount ? tp("change.weekdays.title", { days: dayListShort(days) }) : tp("change.days.title", { n });
  const listing = weekListing(newView, newLayout);
  const { dropped, added } = weekDiff(oldView, oldLayout, newView, newLayout);
  const lines = [tp("plan.week.preview", { list: listing }),
    dropped.length ? tp("plan.week.dropped", { list: andList(dropped) }) : null,
    added.length ? tp("plan.week.added", { list: andList(added) }) : null,
    applyNow ? tp("plan.days.applyNow") : null,
    custom && !applyNow ? tp("plan.week.layoutReset") : null];
  const keep = pos && !pos.staggered && pos.weekIndex != null ? [tp("plan.kept.position", { w: pos.weekIndex + 1, total: pos.blockWeeks })]
    : pos && pos.staggered ? [tp("plan.kept.positionLifts")] : [];
  return { heading, confirm: sameCount ? tp("change.confirm") : tp("change.days.confirm", { n }),
    groups: [group(fromTitle(applyNow ? thisWeek : weekId, thisWeek), lines), keptGroup(keep)] };
}

// Another version of a course (Intro to Lifting: with cardio, with running).
export function versionPreview({ name, pos, thisWeek, weekId, n, days, sameDays, oldView, oldLayout, newView, newLayout, custom }){
  const { dropped, added } = weekDiff(oldView, oldLayout, newView, newLayout);
  const lines = [sameDays ? null : tp("plan.version.days", { n, days: dayListShort(days) }), tp("plan.week.preview", { list: weekListing(newView, newLayout) }),
    dropped.length ? tp("plan.week.dropped", { list: andList(dropped) }) : null, added.length ? tp("plan.week.added", { list: andList(added) }) : null,
    custom ? tp("plan.week.layoutReset") : null];
  return { heading: tp("plan.version.title", { name }), confirm: tp("change.confirm"), weekId,
    groups: [group(fromTitle(weekId, thisWeek), lines), keptGroup([pos ? tp("plan.kept.position", { w: pos.weekIndex + 1, total: pos.blockWeeks }) : null, tp("plan.version.kept")])] };
}

// Switching program: the old one pauses, the new one resumes or starts.
//   resume: { kind, paused } from resumeProgram (dry run); newPos after it.
export function programPreview({ oldName, newName, oldPos, resume, newPos, newSummary, created, swapped = [] }){
  const lines = [];
  if(oldPos && !oldPos.staggered && oldPos.weekIndex != null) lines.push(tp("change.program.body", { old: oldName, w: oldPos.weekIndex + 1, total: oldPos.blockWeeks }));
  else lines.push(tp("plan.program.pausedLifts", { old: oldName }));
  const next = [];
  const at = newPos && !newPos.staggered && newPos.weekIndex != null ? { w: newPos.weekIndex + 1, total: newPos.blockWeeks } : null;
  if(created) next.push(tp("plan.program.fresh", { new: newName, summary: newSummary }));
  else if(resume?.kind === "resume") next.push(at ? tp("plan.program.resume", { new: newName, ...at }) : tp("plan.program.resumeLifts", { new: newName }));
  else if(resume?.kind === "restart") next.push(tp("plan.program.restart", { new: newName }));
  else if(at) next.push(tp("plan.program.same", { new: newName, ...at }));
  for(const s of swapped) next.push(tp("plan.program.swapped", s));
  next.push(tp("plan.program.after"));
  return { heading: tp("change.program.title", { new: newName }), confirm: tp("change.program.confirm", { new: newName }),
    groups: [group(newName, next), group(oldName, lines)] };
}

// Decision 1 / D24: the classic CrossFit week -> the standard one.
export function offerPreview({ thisWeek, weekId, n, days, offerText }){
  return { heading: tp("offer.sheet.title"), confirm: tp("offer.accept"),
    groups: [group(fromTitle(weekId, thisWeek), [offerText, tp("offer.consequences", { date: fmtDateKey(weekId), n, days: dayListShort(days) })]),
      keptGroup([tp("plan.kept.swaps")])] };
}

// ---------------------------------------------------------------- undo
// Put back what one plan action changed between `before` and `after`
// ({ profile, programStates }), keeping anything else that changed since
// (swaps, maxes typed in elsewhere). Events the action added are removed by
// identity; layouts and settings it replaced go back to their old values.
export function revertChange(current, before, after){
  const programStates = { ...current.programStates };
  const keys = new Set([...Object.keys(before.programStates || {}), ...Object.keys(after.programStates || {})]);
  for(const k of keys){
    const b = before.programStates[k], a = after.programStates[k], c = programStates[k];
    if(a === b) continue;
    if(!b){ delete programStates[k]; continue; }
    if(!c){ programStates[k] = b; continue; }
    const added = new Set((a?.events || []).filter(e => !(b.events || []).includes(e)));
    const removed = (b.events || []).filter(e => !(a?.events || []).includes(e));
    const next = { ...c, events: [...(c.events || []).filter(e => !added.has(e)), ...removed] };
    if(removed.length) next.events.sort((x, y) => String(x.at).localeCompare(String(y.at)));
    if(a && a.layoutOverrides !== b.layoutOverrides) next.layoutOverrides = b.layoutOverrides;
    programStates[k] = next;
  }
  let profile = current.profile;
  if(after.profile !== before.profile){
    profile = { ...current.profile };
    for(const f of Object.keys({ ...before.profile, ...after.profile })){
      if(f === "programs" || after.profile[f] === before.profile[f]) continue;
      if(before.profile[f] === undefined) delete profile[f]; else profile[f] = before.profile[f];
    }
    const bp = before.profile.programs || {}, ap = after.profile.programs || {};
    const programs = { ...(current.profile.programs || {}) };
    for(const k of new Set([...Object.keys(bp), ...Object.keys(ap)])){
      if(ap[k] === bp[k]) continue;
      if(bp[k] === undefined) delete programs[k]; else programs[k] = bp[k];
    }
    profile.programs = programs;
  }
  return { profile, programStates };
}
