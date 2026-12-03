// Profile and program-state model (engine.md §a, §d.11, §e.6, §g.2,
// decisions 1 and 3, amendments A1-A3). Pure: every change returns new
// objects and dated events; nothing reads the clock.
import { dataOf } from "./context.js";
import { weekIdAt, addWeeks, dateKeyOf } from "./dates.js";
import { defaultLayout, layoutKey, layoutDays } from "./scheduler.js";
import { settingsAt, dayLayoutFor } from "./position.js";
import { prescribeKg } from "./loadtable.js";
import { TIERS, minTier, median, clamp, clone, WEEKDAY_NAMES } from "./util.js";

export const DEFAULT_PROGRAM = "crossfit";
export const OFFER_STANDARD_TEMPLATES = "standardTemplates";

export function defaultProfile() {
  return { schema: 2, bodyweightKg: null, sex: null, equipment: null, runGoal: null, activeProgram: DEFAULT_PROGRAM, programs: {} };
}

export function defaultProgramSettings(programKey, tier = "beginner", { sex = null, runTier = null, data } = {}) {
  const p = dataOf(data).programs[programKey];
  const t = p.tiers[tier];
  const days = t.days?.recommended ?? 3;
  const tpl = p.templates[t.templates?.[days]];
  const s = { tier, daysPerWeek: days, preferredWeekdays: tpl ? [...new Set(tpl.entries.map((e) => e.day))].sort((a, b) => a - b) : [],
    blockWeeks: clamp(t.defaultBlockWeeks ?? 6, 4, 12), templateSet: "standard", loadSet: sex === "female" ? "women" : "men" };
  if (programKey === "hybrid") Object.assign(s, { strengthTier: tier, runTier: runTier || tier, tier: minTier(tier, runTier || tier) });
  if (programKey === "hyrox") s.hyrox = { division: sex === "female" ? "womenOpen" : "menOpen", raceDate: null, goalSec: null };
  return s;
}

// A new program's state: its first block starts in the training week of `now`.
export function newProgramState(programKey, { now, tms = {} } = {}) {
  const at = new Date(now).toISOString();
  return { program: programKey, events: [{ type: "start", at, weekId: weekIdAt(now) },
    ...Object.entries(tms).map(([exercise, v]) => ({ type: "tmSet", at, exercise, kg: typeof v === "number" ? v : v.kg, source: "onboarding", ...(v.estimated ? { estimate: true } : {}) }))],
  swaps: [], layoutOverrides: {} };
}

// §d.11 suggestLevel(profile, maxes) -> { level, reason, estimated: true } (decision 3).
export function suggestLevel(profile, maxes = {}, { data } = {}) {
  const L = dataOf(data).loads.tierSuggestion;
  const bw = profile?.bodyweightKg;
  const sex = profile?.sex === "female" ? "female" : "male";
  const th = L[sex];
  const lifts = {
    squat: maxes["back-squat"] ?? (maxes["front-squat"] ? maxes["front-squat"] / 0.85 : null),
    bench: maxes["bench-press"] ?? null,
    deadlift: maxes.deadlift ?? null,
  };
  const given = Object.entries(lifts).filter(([, v]) => v > 0);
  if (!given.length) return { level: "beginner", reason: "No maxes yet, so we start at beginner.", estimated: true };
  if (!(bw > 0)) return { level: "beginner", reason: "Add your bodyweight to get a level suggestion from your maxes.", estimated: true, needsBodyweight: true };
  const per = given.map(([k, v]) => { const r = v / bw; return { k, r, level: th[k].filter((t) => r >= t).length }; });
  const lv = Math.floor(median(per.map((x) => x.level)));
  const top = per.slice().sort((a, b) => b.r - a.r)[0];
  const name = { squat: "squat", bench: "bench", deadlift: "deadlift" }[top.k];
  return { level: TIERS[lv], reason: `Your ${name} is ${Math.round(top.r * 100) / 100} x bodyweight, typical for ${TIERS[top.level]}.`, estimated: true, perLift: per.map(({ k, r, level }) => ({ lift: k, ratio: Math.round(r * 100) / 100, level: TIERS[level] })) };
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
export function effectiveWeekFor(change, { now, logs = [], program } = {}) {
  const thisWeek = weekIdAt(now);
  const loggedThisWeek = logs.some((l) => (!program || l.programKey === program) && weekIdAt(dateKeyOf(l.date)) === thisWeek);
  if (change.type === "days" && !loggedThisWeek) return thisWeek;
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
    lines.push("Your week switches to the standard layout. Swaps and maxes stay.");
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
    ev.days = change.days; ev.preferredWeekdays = change.preferredWeekdays ?? ps.preferredWeekdays?.slice(0, change.days);
    ev.prev = { daysPerWeek: ps.daysPerWeek, preferredWeekdays: ps.preferredWeekdays };
    ps.daysPerWeek = ev.days; ps.preferredWeekdays = ev.preferredWeekdays;
  } else if (change.type === "raceDate") {
    ev.date = change.date ?? null; ev.prev = { raceDate: ps.hyrox?.raceDate ?? null };
    ps.hyrox = { ...(ps.hyrox || {}), raceDate: ev.date };
  } else if (change.type === "templateSet") {
    ev.templateSet = change.templateSet; ev.prev = { templateSet: ps.templateSet, daysPerWeek: ps.daysPerWeek, preferredWeekdays: ps.preferredWeekdays };
    ps.templateSet = change.templateSet;
    const p = dataOf(data).programs[key];
    if (change.templateSet === "standard" && !p.tiers[ps.tier]?.templates?.[ps.daysPerWeek]) {
      const d = defaultProgramSettings(key, ps.tier, { data });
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

// Decision 1: accept the offer = switch crossfitClass to the standard templates.
export function acceptTemplateOffer(state, profile, { now, logs = [], data } = {}) {
  const r = applyPlanChange(state, profile, { type: "templateSet", templateSet: "standard" }, { now, logs, data });
  return { ...r, state: dismissOffer(r.state, { now }) };
}

// §g.2: save the user's arrangement for the current key; preferred weekdays follow it.
export function saveLayout(state, profile, layout) {
  const key = state.program;
  const ps = profile.programs[key];
  const k = layoutKey(ps.tier, ps.daysPerWeek, ps.templateSet);
  return { state: { ...state, layoutOverrides: { ...(state.layoutOverrides || {}), [k]: clone(layout) } },
    profile: { ...profile, programs: { ...profile.programs, [key]: { ...ps, preferredWeekdays: layoutDays(layout) } } } };
}

// resetLayout(state, profile) -> { state, layout } (§g.2).
export function resetLayout(state, profile, { data } = {}) {
  const ps = profile.programs[state.program];
  const k = layoutKey(ps.tier, ps.daysPerWeek, ps.templateSet);
  const overrides = { ...(state.layoutOverrides || {}) };
  delete overrides[k];
  const next = { ...state, layoutOverrides: overrides };
  return { state: next, layout: dayLayoutFor(next, ps, { data }) };
}

// Day notes (amendment A1): the store key `dayNotes`, by weekday name.
export const dayNoteFor = (dayNotes, weekday) => (typeof dayNotes?.[WEEKDAY_NAMES[weekday]] === "string" ? dayNotes[WEEKDAY_NAMES[weekday]] : "");

export { defaultLayout };
