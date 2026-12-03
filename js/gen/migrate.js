// Migration from the old localStorage data (engine.md §i, amendments A1-A3).
// Pure and idempotent: a schema 2 input comes back unchanged.
import { dataOf } from "./context.js";
import { partsForTier, templateFor, templateLayout } from "./adjacency.js";
import { defaultLayout } from "./scheduler.js";
import { weekIdAt, addDays, localDateKey, weeksBetween, weekdayOf, isDateKey } from "./dates.js";
import { vdotFrom } from "./paces.js";
import { TIERS, tierIndex, round1, clone } from "./util.js";
import { upgradeSwapKeys } from "./swaps.js";

export const ARCHIVE_KEY = "ironlog:archive:v1";
const PROGRAM_MAP = { crossfit: "crossfitClass", powerlifting: "powerlifting", athlete: "hybrid" };
const DAY = { Monday: 0, Tuesday: 1, Wednesday: 2, Thursday: 3, Friday: 4, Saturday: 5, Sunday: 6 };
// Old js/engine data, frozen here so this module never imports it.
const LEGACY_DAY_SLOT = { Monday: "frontSquat", Tuesday: "bench", Wednesday: "hipThrust", Thursday: "ohp", Friday: "deadlift" };
const LEGACY_ACC = { "mon-2": ["Monday", "Straight Leg Deadlift (RDL)"], "mon-3": ["Monday", "Standing Calf Raise"], "tue-2": ["Tuesday", "Weighted Pull-up"], "wed-1": ["Wednesday", "Single Leg RDL"], "wed-2": ["Wednesday", "Bulgarian Split Squat"], "thu-2": ["Thursday", "DB Row"], "thu-3": ["Thursday", "Lateral Raise"], "fri-2": ["Friday", "Heavy Farmers Carry"], "fri-3": ["Friday", "Hanging Knee Raise"] };
const OLD_CROSSFIT_BLOCKS = { frontSquat: "frontSquatPause", bench: "benchPaused", hipThrust: "hipThrustDouble", ohp: "strictPressVolume", deadlift: "deadliftCluster" };
const DEFAULT_ONE_RMS = { squat: 120, bench: 100, deadlift: 140, ohp: 60 };
// Old slot -> what to look for in the new program.
const SLOT_TARGET = {
  powerlifting: { frontSquat: { lift: "squat" }, bench: { lift: "bench" }, deadlift: { lift: "deadlift" }, ohp: { lift: "ohp" }, hipThrust: { pattern: "hipExtension" }, pullup: { pattern: "verticalPull" } },
  hybrid: { clean: { lift: "olympicPull" }, frontSquat: { lift: "squat" }, bench: { lift: "horizontalPush" }, deadlift: { lift: "hinge" }, pullup: { lift: "verticalPull" }, intervalRun: { run: "intervals" }, tempoRun: { run: "threshold" }, longRun: { run: "longRun" } },
};
const SETTINGS_FOR = {
  crossfitClass: { tier: "intermediate", daysPerWeek: 6, preferredWeekdays: [0, 1, 2, 3, 4, 5], templateSet: "classic" },
  powerlifting: { tier: "intermediate", daysPerWeek: 5, preferredWeekdays: [0, 1, 2, 3, 4], templateSet: "standard" },
  hybrid: { tier: "intermediate", strengthTier: "intermediate", runTier: "intermediate", daysPerWeek: 6, preferredWeekdays: [0, 1, 2, 3, 4, 5], templateSet: "standard" },
};

export const slugify = (n) => String(n || "").toLowerCase().replace(/\(.*?\)/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

// Old key or exercise name -> LIB id.
export function libId(keyOrName, { data } = {}) {
  if (!keyOrName) return null;
  const LIB = dataOf(data).library;
  if (LIB.byId[keyOrName]) return keyOrName;
  const v = LIB.legacyNames?.[keyOrName] ?? LIB.legacyNames?.[slugify(keyOrName)];
  if (v) return v;
  const s = slugify(keyOrName);
  return LIB.byId[s] ? s : null;
}

// Run tier from a 10 km time (loads.json -> tierSuggestion.run10kSec).
export function runTierFrom10k(sec, { data } = {}) {
  const t = dataOf(data).loads.tierSuggestion?.run10kSec || {};
  const lo = (s) => +String(s).match(/[\d.]+/)[0];
  if (t.elite && sec < lo(t.elite)) return "elite";
  if (t.advanced && sec < lo(String(t.advanced).split("..")[1] ?? t.advanced) + 1) return "advanced";
  if (t.intermediate && sec < lo(String(t.intermediate).split("..")[1] ?? t.intermediate) + 1) return "intermediate";
  return "beginner";
}

// Old cycle dates are ISO strings of local Sunday 00:00; the new week is the Monday after.
export function oldStartToWeekId(iso) {
  const key = localDateKey(new Date(iso));
  const wd = weekdayOf(key);
  return addDays(key, wd === 6 ? 1 : -wd);
}
function oldPosition(st, L, nowWeekId) {
  const startW = oldStartToWeekId(st.startDate);
  const testedThisWeek = st.testedWeek && oldStartToWeekId(st.testedWeek) === nowWeekId;
  if (startW > nowWeekId) return testedThisWeek ? { weekIndex: L - 1, nextStart: startW, justTested: true } : { weekIndex: null, nextStart: startW };
  const weekNumber = weeksBetween(startW, nowWeekId) + 1;
  return { weekIndex: Math.min(weekNumber, L) - 1, overdue: weekNumber > L, startWeekId: startW };
}

export const isMigrated = (d) => d && d.schema === 2;

// migrate(oldData, { now, data }) -> NewData. oldData = parsed old `ironlog:` values
// (oneRMs, logs, prs, journal, slotState, dayWods, setTicks, settings) plus, when
// present, the already-new keys `profile` and `dayNotes`, which are kept.
export function migrate(old, { now, data } = {}) {
  if (isMigrated(old)) return old;
  if (!now) throw new Error("migrate needs { now }");
  const D = dataOf(data);
  const P = D.programs;
  now = new Date(now);
  const nowWeekId = weekIdAt(now);
  const at = now.toISOString();
  const report = { programs: {}, maxesKept: {}, maxesDropped: [], logsRewritten: 0, logsLegacyId: [], notes: [] };
  const settings = old.settings || {};
  const L = Math.min(12, Math.max(4, settings.blockWeeks || 6));
  const logsIn = old.logs || [];
  const id = (k) => libId(k, { data });

  // slotState: legacy weekday keys -> crossfit lifts
  const ss = clone(old.slotState || {});
  for (const day of Object.keys(ss).filter((k) => DAY[k] != null)) {
    const slot = LEGACY_DAY_SLOT[day];
    ss.crossfit = ss.crossfit || {};
    if (slot && ss[day]?.startDate && !ss.crossfit[slot]) ss.crossfit[slot] = { blockKey: OLD_CROSSFIT_BLOCKS[slot], startDate: ss[day].startDate, lastTestLogId: ss[day].lastTestLogId || null, from: `slotState.${day}` };
    delete ss[day];
  }
  if (logsIn.some((l) => /^(Monday|Tuesday|Wednesday|Thursday|Friday)-primary-|^(mon|tue|wed|thu|fri|sat)-\d$/.test(l.exerciseId || ""))) ss.crossfit = ss.crossfit || {};

  // profile (A1-A3: no dayNotes here, runGoal on the profile, null equipment = full gym)
  const kept = old.profile && typeof old.profile === "object" ? old.profile : {};
  const oldActive = settings.programKey || "crossfit";
  const profile = { bodyweightKg: null, sex: null, equipment: null, runGoal: null, ...kept, schema: 2,
    activeProgram: PROGRAM_MAP[oldActive] || "crossfitClass", programs: {} };
  if (!profile.runGoal && settings.run10k > 0) profile.runGoal = { distanceM: 10000, timeSec: settings.run10k };
  const loadSet = profile.sex === "female" ? "women" : "men";
  const programStates = {};
  const layouts = {};
  for (const [oldKey, st] of Object.entries(ss)) {
    const key = PROGRAM_MAP[oldKey];
    if (!key) { report.notes.push(`unknown program ${oldKey} kept in archive only`); continue; }
    const s = { ...SETTINGS_FOR[key], blockWeeks: L, loadSet };
    if (key === "hybrid" && settings.run10k) {
      s.runTier = runTierFrom10k(settings.run10k, { data });
      s.tier = TIERS[Math.min(tierIndex(s.strengthTier), tierIndex(s.runTier))];
    }
    profile.programs[key] = s;
    const events = [], swaps = [];
    const p = P[key];
    const tpl = templateFor(p, s.tier, s.daysPerWeek, s.templateSet === "classic" ? "classic" : undefined);
    const lay = s.templateSet === "classic" ? templateLayout(tpl) : defaultLayout(key, s.tier, s.daysPerWeek, s.preferredWeekdays, { data }).layout;
    layouts[key] = { layout: lay, template: tpl };
    const pushPos = (stt, lift) => {
      const pos = oldPosition(stt, L, nowWeekId);
      const base = lift ? { lift } : {};
      if (pos.nextStart && !pos.justTested) events.push({ type: "start", at, weekId: pos.nextStart, ...base, source: "migration" });
      else {
        events.push({ type: "setWeek", at, weekId: nowWeekId, weekIndex: pos.weekIndex, ...base, source: "migration", ...(pos.overdue ? { overdue: true } : {}) });
        if (pos.nextStart) events.push({ type: "start", at, weekId: pos.nextStart, ...base, source: "migration" });
      }
      return pos;
    };
    if (st.__cycle) report.programs[key] = { from: oldKey, position: pushPos(st.__cycle) };
    else {
      report.programs[key] = { from: oldKey, lifts: {} };
      for (const [lift, lst] of Object.entries(st)) if (lst?.startDate) report.programs[key].lifts[lift] = pushPos(lst, lift);
    }
    if (key === "powerlifting") {
      swaps.push({ id: "mig-squat", scope: "program", key: "squat", exercise: "front-squat", at, origin: "migration" });
      swaps.push(...upgradeSwapKeys([{ id: "mig-vpull", scope: "program", key: "pattern:verticalPull", exercise: "weighted-pull-up", at, origin: "migration" }], key, { data }));
    }
    programStates[key] = { program: key, events, swaps, layoutOverrides: s.templateSet === "classic" ? {} : { [`${s.tier}:${s.daysPerWeek}:${s.templateSet}`]: lay } };
  }

  // training maxes
  const oneRMs = old.oneRMs || {};
  const tm = {};
  const loggedLifts = new Set(logsIn.map((l) => l.lift || l.slot).filter(Boolean));
  const prLifts = new Set((old.prs || []).map((p) => p.lift));
  const tested = new Map();
  for (const l of logsIn) if (l.isTest && (l.lift || l.slot)) tested.set(l.lift || l.slot, l);
  for (const [k, v] of Object.entries(oneRMs)) {
    if (!v || v <= 0) { report.maxesDropped.push({ key: k, value: v, reason: "zero" }); continue; }
    if (DEFAULT_ONE_RMS[k] === v && !loggedLifts.has(k) && !prLifts.has(k)) { report.maxesDropped.push({ key: k, value: v, reason: "untouched default" }); continue; }
    const ex = id(k);
    if (!ex || ex === "run") { report.maxesDropped.push({ key: k, value: v, reason: ex === "run" ? "run block key" : "no library match" }); continue; }
    const cand = { exercise: ex, kg: v, from: k, tested: tested.has(k) };
    const prev = tm[ex];
    if (!prev || (cand.tested && !prev.tested) || (cand.tested === prev.tested && v > prev.kg)) {
      if (prev) report.notes.push(`oneRMs.${prev.from} and oneRMs.${k} both map to ${ex}; kept ${k}`);
      tm[ex] = cand;
    } else report.notes.push(`oneRMs.${k} and oneRMs.${prev.from} both map to ${ex}; kept ${prev.from}`);
  }
  const tmEvents = Object.values(tm).map((t) => ({ type: "tmSet", at, exercise: t.exercise, kg: t.kg, source: "migration", fromKey: t.from, ...(t.exercise === "weighted-pull-up" ? { basis: "addedKg" } : {}) }));
  report.maxesKept = Object.fromEntries(Object.values(tm).map((t) => [t.exercise, { kg: t.kg, from: t.from }]));
  for (const k of Object.keys(programStates)) programStates[k].events.push(...tmEvents.map((e) => ({ ...e })));

  // logs
  const findPart = (key, want, oldDay) => {
    const { layout, template } = layouts[key];
    const p = P[key];
    const tier = profile.programs[key].tier;
    const cands = [];
    layout.forEach((keys, day) => keys.forEach((sk) => {
      const e = template.entries.find((x) => x.key === sk);
      for (const part of partsForTier(p.sessions[e.session], tier)) {
        const hit = (want.lift && part.kind === "lift" && part.lift === want.lift) || (want.pattern && part.kind === "accessory" && part.pattern === want.pattern) ||
          (want.run && part.kind === "run" && part.run === want.run) || (want.exercise && part.exercise === want.exercise) || (want.legacyName && slugify(part.legacyName) === want.legacyName) || (want.kind && part.kind === want.kind);
        if (hit) cands.push({ sk, part, day, score: (day === oldDay ? 0 : 10) + (part.role === "heavy" ? 0 : 1) });
      }
    }));
    cands.sort((a, b) => a.score - b.score);
    return cands[0] ? `${key}:${cands[0].sk}:${cands[0].part.id}` : null;
  };
  const idMap = {};
  const logs = logsIn.map((l) => {
    const n = { ...l, schema: 2 };
    const legacy = {};
    let oldProg = l.programKey, oldDay = null, slot = l.slot, accName = null, isCond = false;
    let m;
    const eid = l.exerciseId || "";
    if ((m = /^(Monday|Tuesday|Wednesday|Thursday|Friday)-primary-/.exec(eid))) { oldProg = "crossfit"; oldDay = m[1]; slot = LEGACY_DAY_SLOT[m[1]]; }
    else if (LEGACY_ACC[eid]) { oldProg = "crossfit"; [oldDay, accName] = LEGACY_ACC[eid]; accName = slugify(accName); }
    else if (eid === "sat-1") { oldProg = "crossfit"; oldDay = "Saturday"; isCond = true; }
    else if ((m = /^([a-zA-Z]+):([A-Za-z]+):(acc:)?([^:]+)(:test)?$/.exec(eid))) { oldProg = m[1]; oldDay = m[2]; if (m[3]) accName = m[4]; else if (m[4] === "cond") isCond = true; else slot = m[4]; }
    const newProg = PROGRAM_MAP[oldProg] || oldProg;
    if (l.exerciseId) {
      let nid = null;
      if (newProg && layouts[newProg]) {
        const want = isCond ? { kind: "conditioning" } : newProg === "crossfitClass" ? (accName ? { legacyName: accName } : { lift: slot })
          : accName ? { exercise: id(accName) } : SLOT_TARGET[newProg]?.[slot] ?? { lift: slot };
        nid = findPart(newProg, want, DAY[oldDay]);
      }
      if (!nid) { nid = `${newProg}:legacy:${accName ? "acc:" + accName : isCond ? "cond" : slot}`; report.logsLegacyId.push(l.id); }
      if (l.isTest || /:test$/.test(eid)) nid += ":test";
      idMap[eid] = nid;
      if (nid !== eid) { legacy.exerciseId = eid; n.exerciseId = nid; }
    }
    if (newProg && newProg !== l.programKey) { legacy.programKey = l.programKey ?? null; n.programKey = newProg; }
    if (slot && slot !== l.slot) { legacy.slot = l.slot ?? null; n.slot = slot; }
    let ex = null;
    if (l.type === "run") ex = "run";
    else if (l.type === "customWod") ex = null;
    else if (isCond) ex = id(l.movement) || id(l.exerciseName) || "barbell-complex";
    else if (accName) ex = id(accName) || id(l.exerciseName);
    else if (slot) ex = id(slot === "pullup" ? "weightedPullup" : slot) || id(l.exerciseName);
    else ex = id(l.movement) || id(l.exerciseName);
    if (ex) n.exercise = ex;
    if (l.movement && ex && l.movement !== ex) { legacy.movement = l.movement; n.movement = ex; }
    n.weekId = weekIdAt(isDateKey(l.date) ? l.date : localDateKey(new Date(l.date)));
    if (l.isTest) n.testProtocol = l.type === "run" ? "timeTrial" : (l.setDetails?.[0]?.reps ?? l.reps) > 1 ? "repMax" : "e1rmTopSingle";
    if (Object.keys(legacy).length) { n.legacy = legacy; report.logsRewritten++; }
    return n;
  });

  // dayWods: weekday keys -> dates in the training week the WOD was saved
  const dayWods = {};
  for (const [day, w] of Object.entries(old.dayWods || {})) {
    if (DAY[day] == null) { dayWods[day] = w; continue; }
    const wk = weekIdAt(w.savedAt ? new Date(w.savedAt) : now);
    dayWods[addDays(wk, DAY[day])] = { ...w, legacyDay: day };
  }
  // setTicks: only the current week survives; keys follow the exerciseId rewrites
  const setTicks = { weekId: nowWeekId, ticks: {} };
  if (old.setTicks?.weekStart && weekIdAt(new Date(new Date(old.setTicks.weekStart).getTime() + 3600e3)) === nowWeekId)
    setTicks.ticks = Object.fromEntries(Object.entries(old.setTicks.ticks || {}).map(([k, v]) => [idMap[k] ?? k, v]));
  if (settings.run10k) report.vdotFromRun10k = round1(vdotFrom(10000, settings.run10k));

  return {
    schema: 2,
    archive: { key: ARCHIVE_KEY, value: old },
    profile, programStates, logs,
    journal: old.journal || [],
    legacyPrs: old.prs || [],
    dayWods, setTicks,
    dayNotes: old.dayNotes && typeof old.dayNotes === "object" ? old.dayNotes : {},
    report,
  };
}
