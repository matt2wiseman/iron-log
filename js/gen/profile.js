// Profile and program-state model (engine.md §a, §d.11, §e.6, §g.2,
// decisions 1 and 3, amendments A1-A3). Pure: every change returns new
// objects and dated events; nothing reads the clock.
import { dataOf } from "./context.js";
import { weekIdAt, addWeeks, dateKeyOf, isDateKey, weeksBetween, weekdayOf, planDateKey } from "./dates.js";
import { defaultLayout, suggestWeekdays, layoutKey, layoutDays, weekLayoutKey } from "./scheduler.js";
import { settingsAt, dayLayoutFor, positionAt } from "./position.js";
import { prescribeKg } from "./loadtable.js";
import { TIERS, tierIndex, minTier, median, clamp, clone, WEEKDAY_NAMES } from "./util.js";
import { courseVersion } from "./course.js";

export const DEFAULT_PROGRAM = "crossfit";
export const OFFER_STANDARD_TEMPLATES = "standardTemplates";

export function defaultProfile() {
  return { schema: 2, bodyweightKg: null, sex: null, equipment: null, runGoal: null, activeProgram: DEFAULT_PROGRAM, programs: {} };
}

// The day counts and templates settings use: the level's, or its version's.
const planFor = (p, tier, templateSet) => (templateSet && templateSet !== "standard" && p.templateSets?.[templateSet]) || p.tiers[tier];

// `templateSet`: a course version (Intro to Lifting: "cardio", "running").
export function defaultProgramSettings(programKey, tier = "beginner", { sex = null, runTier = null, templateSet = "standard", data } = {}) {
  const p = dataOf(data).programs[programKey];
  if (p.course && !p.tiers[tier]) tier = Object.keys(p.tiers)[0];
  const set = p.course && p.templateSets?.[templateSet] ? templateSet : "standard";
  const plan = planFor(p, tier, set), t = p.tiers[tier];
  const days = plan.days?.recommended ?? 3;
  const tpl = p.templates[plan.templates?.[days]];
  const s = { tier, daysPerWeek: days, preferredWeekdays: tpl ? [...new Set(tpl.entries.map((e) => e.day))].sort((a, b) => a - b) : [],
    blockWeeks: clamp(p.course?.weeks ?? t.defaultBlockWeeks ?? 6, 4, 12), templateSet: set, loadSet: sex === "female" ? "women" : "men", ...(p.course ? { course: true } : {}) };
  if (programKey === "hybrid") Object.assign(s, { strengthTier: tier, runTier: runTier || tier, tier: minTier(tier, runTier || tier) });
  if (programKey === "hyrox") s.hyrox = { division: sex === "female" ? "womenOpen" : "menOpen", raceDate: null, goalSec: null };
  return s;
}

// A new program's state: its first block starts in the training week of `now`.
// A course teaches something different every week, so one started mid-week
// (`weekdays`: the training days, some already gone) runs its first week again
// in full from Monday.
export function newProgramState(programKey, { now, tms = {}, weekdays = null, data } = {}) {
  const at = new Date(now).toISOString(), weekId = weekIdAt(now);
  const today = weekdayOf(planDateKey(now));
  const midWeek = dataOf(data).programs[programKey]?.course && (weekdays || []).some((d) => d < today);
  return { program: programKey, events: [{ type: "start", at, weekId },
    ...(midWeek ? [{ type: "setWeek", at, weekId: addWeeks(weekId, 1), weekIndex: 0, source: "start" }] : []),
    ...Object.entries(tms).map(([exercise, v]) => ({ type: "tmSet", at, exercise, kg: typeof v === "number" ? v : v.kg, source: "onboarding", ...(v.estimated ? { estimate: true } : {}) }))],
  swaps: [], layoutOverrides: {} };
}

// Training history (ux §2 step 2): the level it suggests on its own, and the
// highest level maxes may suggest with it (ux is silent on combining the two,
// so history caps: under a year of training is never suggested above
// intermediate, 1-3 years never above advanced).
export const HISTORY_LEVEL = { lt1: "beginner", "1to3": "intermediate", "3plus": "advanced", compete: "elite" };
export const HISTORY_CAP = { lt1: "intermediate", "1to3": "advanced", "3plus": "elite", compete: "elite" };
const HISTORY_TEXT = { lt1: "You've trained for less than a year.", "1to3": "You've trained for 1-3 years.", "3plus": "You've trained for 3+ years.", compete: "You compete." };
const HISTORY_WORDS = { lt1: "you've trained for less than a year", "1to3": "you've trained for 1-3 years", "3plus": "you've trained for 3+ years", compete: "you compete" };
const LIFT_WORD = { squat: "squat", bench: "bench", deadlift: "deadlift" };
const ratioText = (r) => String(Math.round(r * 100) / 100);

// §d.11 suggestLevel(profile, maxes) -> { level, reason, estimated: true, basis } (decision 3).
// profile: { bodyweightKg, sex, trainingHistory }. Maxes (bodyweight
// multiples vs loads.tierSuggestion) decide when there are any and the sex
// is known; history caps them. Without maxes, or with no sex given (ux:
// "Prefer not to say" uses history alone), history decides. The reason
// always names the level suggested.
export function suggestLevel(profile, maxes = {}, { data } = {}) {
  const L = dataOf(data).loads.tierSuggestion;
  const bw = profile?.bodyweightKg;
  const hist = HISTORY_LEVEL[profile?.trainingHistory] ? profile.trainingHistory : null;
  const sex = profile?.sex === "female" || profile?.sex === "male" ? profile.sex : null;
  const lifts = {
    squat: maxes["back-squat"] ?? (maxes["front-squat"] ? maxes["front-squat"] / 0.85 : null),
    bench: maxes["bench-press"] ?? null,
    deadlift: maxes.deadlift ?? null,
  };
  const given = Object.entries(lifts).filter(([, v]) => v > 0);
  const fromHistory = (extra = {}) => ({ level: HISTORY_LEVEL[hist], basis: "history", estimated: true,
    reason: [HISTORY_TEXT[hist], bw > 0 ? `Your bodyweight is ${bw} kg.` : ""].filter(Boolean).join(" "), ...extra });
  if (!given.length) return hist ? fromHistory() : { level: "beginner", basis: "none", reason: "No maxes or training history yet, so we start at beginner.", estimated: true };
  if (!(bw > 0)) return hist ? fromHistory({ needsBodyweight: true }) : { level: "beginner", basis: "none", reason: "Add your bodyweight to get a level suggestion from your maxes.", estimated: true, needsBodyweight: true };
  if (!sex && hist) return fromHistory();
  const th = L[sex || "male"];
  const per = given.map(([k, v]) => { const r = v / bw; return { k, r, level: th[k].filter((t) => r >= t).length }; });
  const fromMaxes = TIERS[Math.floor(median(per.map((x) => x.level)))];
  // "Your squat and bench are 1.5 and 1.1 x bodyweight"
  const and = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}` : xs[0]);
  const lifted = `Your ${and(per.map((x) => LIFT_WORD[x.k]))} ${per.length > 1 ? "are" : "is"} ${and(per.map((x) => ratioText(x.r)))} x bodyweight`;
  const typical = per.every((x) => TIERS[x.level] === fromMaxes) ? `typical for ${fromMaxes}` : `together, typical for ${fromMaxes}`;
  const cap = hist ? HISTORY_CAP[hist] : "elite";
  const level = tierIndex(fromMaxes) > tierIndex(cap) ? cap : fromMaxes;
  const capped = level !== fromMaxes;
  const reason = capped
    ? `${lifted}: ${typical}. But ${HISTORY_WORDS[hist]}, so we suggest ${level} for now.`
    : `${lifted}: ${typical}.${hist ? ` ${HISTORY_TEXT[hist]}` : ""}`;
  return { level, basis: "maxes", reason, estimated: true, ...(capped ? { capped: true, fromMaxes } : {}),
    perLift: per.map(({ k, r, level: l }) => ({ lift: k, ratio: Math.round(r * 100) / 100, level: TIERS[l] })) };
}

// Starting max without a max (§d.11, decision 3): bodyweight x guess, flagged estimated.
export function startingMax(profile, tier, exercise, { data } = {}) {
  const D = dataOf(data);
  const g = D.loads.startingMaxGuess;
  const bw = profile?.bodyweightKg;
  if (!(bw > 0)) return null;
  const t = g.male[tier] ? tier : "intermediate";
  const f = profile?.sex === "female" ? g.female[t]?.[exercise] : profile?.sex === "male" ? g.male[t]?.[exercise] : (g.male[t]?.[exercise] + g.female[t]?.[exercise]) / 2;
  if (!(f > 0)) return null;
  return { exercise, kg: prescribeKg(bw * f, D.library.byId[exercise]), estimated: true, basis: `${f} x bodyweight` };
}

// A tmSet event for an estimate (§h.2 seeds).
export const estimateEvent = (exercise, kg, { now, from = null } = {}) => ({ type: "tmSet", at: new Date(now).toISOString(), exercise, kg, source: "estimate", estimate: true, ...(from ? { from } : {}) });

// Decision 1: migrated CrossFit users stay on the classic week; offer the
// standard templates once until dismissed or accepted.
export function templateOffer(profile, state) {
  const s = profile?.programs?.crossfitClass;
  if (!s || s.templateSet !== "classic") return null;
  if ((state?.events || []).some((e) => e.type === "offerDismissed" && e.offer === OFFER_STANDARD_TEMPLATES)) return null;
  return { id: OFFER_STANDARD_TEMPLATES, program: "crossfitClass", dismissible: true,
    text: "Your CrossFit week is the classic one from the old app. Want the new standard week with rules that stop clashing sessions? Your maxes and swaps stay." };
}
export const dismissOffer = (state, { now, offer = OFFER_STANDARD_TEMPLATES } = {}) =>
  ({ ...state, events: [...(state.events || []), { type: "offerDismissed", at: new Date(now).toISOString(), offer }] });

// Week a change takes effect: next Monday, or this week when allowed and nothing is logged yet (§e.6).
// `change.weekId` picks the week explicitly (UX §3.5 effective-date choices:
// "This week", "From the next block"); it can't be earlier than this week.
export function effectiveWeekFor(change, { now, logs = [], program } = {}) {
  const thisWeek = weekIdAt(now);
  if (isDateKey(change.weekId)) { const w = weekIdAt(change.weekId); return w > thisWeek ? w : thisWeek; }
  const loggedThisWeek = logs.some((l) => (!program || l.programKey === program) && weekIdAt(dateKeyOf(l.date)) === thisWeek);
  if ((change.type === "days" || (change.type === "templateSet" && dataOf().programs[program]?.course)) && !loggedThisWeek) return thisWeek;
  return addWeeks(thisWeek, 1);
}

// previewPlanChange(state, profile, change, { now, logs }) -> { lines, effectiveOptions, resetsLayout } (§e.6).
export function previewPlanChange(state, profile, change, { now, logs = [], data } = {}) {
  const D = dataOf(data);
  const key = state.program;
  const p = D.programs[key];
  const cur = settingsAt(profile.programs?.[key] || {}, state.events || [], weekIdAt(now));
  const weekId = effectiveWeekFor(change, { now, logs, program: key });
  const from = weekId === weekIdAt(now) ? "from today" : "from next Monday";
  const lines = [];
  let resetsLayout = false;
  const effectiveOptions = [weekId];
  if (change.type === "blockLength") {
    lines.push(`Blocks become ${change.weeks} weeks ${from}.`);
    lines.push("If you're already past the new test week, this week becomes your test week. In a test week the change waits for the next block.");
  } else if (change.type === "tier") {
    const t = change.tier || cur.tier;
    const tplA = p.tiers[cur.tier]?.templates?.[cur.daysPerWeek], tplB = p.tiers[t]?.templates?.[cur.daysPerWeek];
    resetsLayout = tplA !== tplB;
    lines.push(`Your level changes to ${t} ${from}. Your place in the block and your maxes stay.`);
    if (cur.tier === "beginner" && t !== "beginner") lines.push("Linear progression stops; your training max carries on.");
    if (t === "beginner" && cur.tier !== "beginner") lines.push("Linear progression restarts at stage 1 from your training max.");
    if (!p.tiers[t]?.templates?.[cur.daysPerWeek]) lines.push(`${cur.daysPerWeek} days isn't offered at ${t}; pick a day count too.`);
    if (resetsLayout) lines.push("Your week layout resets to the default for the new level.");
  } else if (change.type === "days") {
    resetsLayout = true;
    lines.push(`You'll train ${change.days} days a week ${from}. Your place in the block stays.`);
  } else if (change.type === "raceDate") {
    lines.push(change.date ? `Race on ${change.date}: the plan re-shapes into a race block ${from}.` : `No race date: standard blocks ${from}.`);
  } else if (change.type === "runGoal") {
    lines.push("Paces update now; run doses change from next Monday.");
  } else if (change.type === "templateSet") {
    resetsLayout = true;
    lines.push(p.course ? `Your week changes to "${courseVersion(p, { templateSet: change.templateSet })?.name}" ${from}. Your place in the block and your weights stay.`
      : "Your week switches to the standard layout. Swaps and maxes stay.");
  }
  lines.push("Nothing you've already logged changes.");
  return { lines, effectiveOptions, effectiveWeekId: weekId, resetsLayout };
}

// applyPlanChange(state, profile, change, { now, logs }) -> { state, profile } with a dated event.
export function applyPlanChange(state, profile, change, { now, logs = [], data } = {}) {
  const key = state.program;
  const at = new Date(now).toISOString();
  const weekId = effectiveWeekFor(change, { now, logs, program: key });
  const ps = { ...(profile.programs?.[key] || {}) };
  const ev = { type: change.type, at, weekId };
  if (change.type === "blockLength") { ev.weeks = clamp(change.weeks, 4, 12); ev.prev = { blockWeeks: ps.blockWeeks }; ps.blockWeeks = ev.weeks; }
  else if (change.type === "tier") {
    ev.prev = { tier: ps.tier, strengthTier: ps.strengthTier, runTier: ps.runTier };
    for (const f of ["tier", "strengthTier", "runTier"]) if (change[f]) { ev[f] = change[f]; ps[f] = change[f]; }
    if (ps.strengthTier && ps.runTier) ps.tier = minTier(ps.strengthTier, ps.runTier);
  } else if (change.type === "days") {
    ev.days = change.days; ev.preferredWeekdays = weekdaysFor(key, ps.tier, change.days, change.preferredWeekdays ?? ps.preferredWeekdays, { templateSet: ps.templateSet, data });
    ev.prev = { daysPerWeek: ps.daysPerWeek, preferredWeekdays: ps.preferredWeekdays };
    ps.daysPerWeek = ev.days; ps.preferredWeekdays = ev.preferredWeekdays;
  } else if (change.type === "raceDate") {
    ev.date = change.date ?? null; ev.prev = { raceDate: ps.hyrox?.raceDate ?? null };
    ps.hyrox = { ...(ps.hyrox || {}), raceDate: ev.date };
  } else if (change.type === "templateSet") {
    ev.templateSet = change.templateSet; ev.prev = { templateSet: ps.templateSet, daysPerWeek: ps.daysPerWeek, preferredWeekdays: ps.preferredWeekdays };
    ps.templateSet = change.templateSet;
    const p = dataOf(data).programs[key];
    const plan = planFor(p, ps.tier, change.templateSet);
    if ((change.templateSet === "standard" || p.course) && !plan?.templates?.[ps.daysPerWeek]) {
      const d = defaultProgramSettings(key, ps.tier, { templateSet: change.templateSet, data });
      // Another version of a course: the nearest day count it has, on as many
      // of the same weekdays as fit.
      if (p.course) {
        const n = ps.daysPerWeek < plan.days.min ? plan.days.min : plan.days.max;
        const own = suggestWeekdays(key, ps.tier, n, ps.preferredWeekdays || [], { templateSet: change.templateSet, limit: 1, data })[0];
        if (own) { d.daysPerWeek = n; d.preferredWeekdays = own; }
      }
      ps.daysPerWeek = d.daysPerWeek; ps.preferredWeekdays = d.preferredWeekdays;
      ev.days = d.daysPerWeek; ev.preferredWeekdays = d.preferredWeekdays;
      state = { ...state, events: [...state.events, { type: "days", at, weekId, days: d.daysPerWeek, preferredWeekdays: d.preferredWeekdays, prev: ev.prev }] };
    }
  } else if (change.type === "runGoal") {
    ev.distanceM = change.distanceM; ev.timeSec = change.timeSec;
    return { state: { ...state, events: [...state.events, ev] }, profile: { ...profile, runGoal: { distanceM: change.distanceM, timeSec: change.timeSec } } };
  } else throw new Error(`unknown change ${change.type}`);
  return { state: { ...state, events: [...state.events, ev] }, profile: { ...profile, programs: { ...profile.programs, [key]: ps } } };
}

// Weekdays for `days` sessions: the given ones when they fit, else the
// template's own days for that count.
function weekdaysFor(programKey, tier, days, given, { templateSet, data } = {}) {
  const ok = Array.isArray(given) && given.length === days && new Set(given).size === days && given.every((d) => Number.isInteger(d) && d >= 0 && d <= 6);
  if (ok) return [...given].sort((a, b) => a - b);
  const p = dataOf(data).programs[programKey];
  const tpl = p.templates[planFor(p, tier, templateSet)?.templates?.[days]];
  return tpl ? [...new Set(tpl.entries.map((e) => e.day))].sort((a, b) => a - b) : Array.from({ length: days }, (_, i) => i);
}

// Decision 1: accept the offer = switch crossfitClass to the standard templates.
export function acceptTemplateOffer(state, profile, { now, logs = [], data } = {}) {
  const r = applyPlanChange(state, profile, { type: "templateSet", templateSet: "standard" }, { now, logs, data });
  return { ...r, state: dismissOffer(r.state, { now }) };
}

// §g.2: save the user's arrangement for the current key; preferred weekdays follow it.
//   settings: the settings the layout belongs to (default the profile's). While
//     a change waits for next Monday, this week's layout has this week's key,
//     and the profile's preferred weekdays belong to the new plan.
//   weekId: a layout for that training week only (UX §3.3: moves in a test
//     week apply to that week). Week-only layouts of earlier weeks are dropped.
export function saveLayout(state, profile, layout, { settings, weekId } = {}) {
  const key = state.program;
  const ps = profile.programs[key];
  const s = settings || ps;
  const k = layoutKey(s.tier, s.daysPerWeek, s.templateSet);
  const overrides = { ...(state.layoutOverrides || {}) };
  if (weekId) {
    for (const o of Object.keys(overrides)) { const w = o.split("@")[1]; if (w && w < weekId) delete overrides[o]; }
    overrides[weekLayoutKey(k, weekId)] = clone(layout);
    return { state: { ...state, layoutOverrides: overrides }, profile };
  }
  overrides[k] = clone(layout);
  const own = k === layoutKey(ps.tier, ps.daysPerWeek, ps.templateSet);
  return { state: { ...state, layoutOverrides: overrides },
    profile: own ? { ...profile, programs: { ...profile.programs, [key]: { ...ps, preferredWeekdays: layoutDays(layout) } } } : profile };
}

// resetLayout(state, profile, { settings, weekId }) -> { state, layout } (§g.2).
// With weekId, only that week's own layout goes (the standing one is kept).
export function resetLayout(state, profile, { data, settings, weekId } = {}) {
  const ps = settings || profile.programs[state.program];
  const k = layoutKey(ps.tier, ps.daysPerWeek, ps.templateSet);
  const overrides = { ...(state.layoutOverrides || {}) };
  if (weekId) delete overrides[weekLayoutKey(k, weekId)];
  else delete overrides[k];
  const next = { ...state, layoutOverrides: overrides };
  return { state: next, layout: dayLayoutFor(next, ps, { data, weekId }) };
}

// Program switches (§e.6, UX §3.5): switching away pauses a program where it
// is; switching back within RESUME_WITHIN_WEEKS picks up at that week, later
// starts a new block (maxes kept). A program's clock runs on calendar weeks,
// so the pause is an event and the resume re-anchors the clock.
export const RESUME_WITHIN_WEEKS = 4;
const pauseOf = (events) => {
  for (let i = events.length - 1; i >= 0; i--) {
    if (events[i].type === "resumed") return null;
    if (events[i].type === "paused") return events[i];
  }
  return null;
};

export function pauseProgram(state, { now, logs = [], settings = {}, data } = {}) {
  const weekId = weekIdAt(now);
  const pos = positionAt(state, logs, weekId, { settings, data });
  if (!pos) return state;
  const ev = { type: "paused", at: new Date(now).toISOString(), weekId };
  if (pos.staggered) ev.perLift = Object.fromEntries(Object.entries(pos.perLift).map(([l, p]) => [l, { weekIndex: p.weekIndex, blockWeeks: p.blockWeeks, ...(p.overdue ? { overdue: true } : {}) }]));
  else Object.assign(ev, { weekIndex: pos.weekIndex, blockWeeks: pos.blockWeeks, ...(pos.overdue ? { overdue: true } : {}) });
  return { ...state, events: [...(state.events || []), ev] };
}

// -> { state, kind: null | "same" | "resume" | "restart", paused, weeksAway }
//   same: back in the week it paused (nothing to re-anchor); resume: setWeek
//   at the paused week; restart: a new block from this week.
export function resumeProgram(state, { now, settings = {} } = {}) {
  const events = state.events || [];
  const paused = pauseOf(events);
  if (!paused) return { state, kind: null, paused: null, weeksAway: 0 };
  const weekId = weekIdAt(now), at = new Date(now).toISOString();
  const weeksAway = weeksBetween(paused.weekId, weekId);
  const add = [];
  let kind;
  if (weeksAway <= 0) kind = "same";
  else if (weeksAway <= RESUME_WITHIN_WEEKS) {
    kind = "resume";
    if (paused.perLift) for (const [lift, p] of Object.entries(paused.perLift)) add.push({ type: "setWeek", at, weekId, weekIndex: p.weekIndex, lift, ...(p.overdue ? { overdue: true } : {}) });
    else if (paused.weekIndex != null) add.push({ type: "setWeek", at, weekId, weekIndex: paused.weekIndex, ...(paused.overdue ? { overdue: true } : {}) });
  } else {
    kind = "restart";
    if (paused.perLift) {
      // Lifts with their own clocks start a week apart, as fresh lifts do (D40).
      const L = settings.blockWeeks || 6;
      Object.keys(paused.perLift).forEach((lift, i) => add.push({ type: "setWeek", at, weekId, weekIndex: Math.min(i, Math.max(0, L - 2)), lift }));
    } else add.push({ type: "start", at, weekId });
  }
  add.push({ type: "resumed", at, weekId, kind });
  return { state: { ...state, events: [...events, ...add] }, kind, paused, weeksAway };
}

// Day notes (amendment A1): the store key `dayNotes`, by weekday name.
export const dayNoteFor = (dayNotes, weekday) => (typeof dayNotes?.[WEEKDAY_NAMES[weekday]] === "string" ? dayNotes[WEEKDAY_NAMES[weekday]] : "");

export { defaultLayout };
