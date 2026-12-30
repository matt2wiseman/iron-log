// Block position (engine.md §e.4, §e.6, §e.7, §k.1-§k.3, D31, D40): a fold over
// the program's timeline events and test logs. Nothing here is stored.
import { dataOf } from "./context.js";
import { weekLayout } from "./phases.js";
import { weekFlags, compWeekEvery } from "./planner.js";
import { weekIdAt, addWeeks, weeksBetween, logWeekId, dateKeyOf, isDateKey } from "./dates.js";
import { minTier, clamp } from "./util.js";
import { templateFor, templateLayout } from "./adjacency.js";
import { defaultLayout, layoutKey, weekLayoutKey } from "./scheduler.js";
import { nextBlockIndex, courseWeek } from "./course.js";

export const MAX_OVERDUE_WEEKS = 2;
// Audit M7: the first overdue week repeats the test week (Today offers "Skip
// the test"); from the second, training runs as a normal build week with the
// test still open (testOpen). Then the implied testSkipped starts a new block.
export const OPEN_TEST_FROM = 2;
const SETTING_EVENTS = { blockLength: ["blockWeeks"], tier: ["tier", "strengthTier", "runTier"], days: ["daysPerWeek", "preferredWeekdays"], raceDate: ["raceDate"], templateSet: ["templateSet"] };

// Week an event takes effect: its own weekId, else the next training week after `at`.
export const effectiveWeek = (e) => e.weekId ?? addWeeks(weekIdAt(e.at), 1);

const eventValue = (e, field) => {
  if (e.type === "blockLength") return e.weeks;
  if (e.type === "days") return field === "daysPerWeek" ? e.days : e.preferredWeekdays;
  if (e.type === "raceDate") return e.date;
  return e[field];
};

// Program settings in force in week `weekId`: the profile holds the current
// values; dated change events (with optional `prev`) give earlier ones. So a
// week after the last event of a kind reads the profile (which can change
// without an event, e.g. preferredWeekdays when sessions are moved, §g.2);
// a week before an event reads that event's `prev`.
export function settingsAt(settings = {}, events = [], weekId) {
  const out = { ...settings, raceDate: settings.raceDate ?? settings.hyrox?.raceDate ?? null };
  for (const [type, fields] of Object.entries(SETTING_EVENTS)) {
    const evs = events.filter((e) => e.type === type).map((e, i) => ({ e, w: effectiveWeek(e), i }))
      .sort((a, b) => (a.w < b.w ? -1 : a.w > b.w ? 1 : a.i - b.i));
    if (!evs.length) continue;
    const upto = evs.filter((x) => x.w <= weekId);
    const later = evs.find((x) => x.w > weekId);
    for (const f of fields) {
      const last = upto.length ? eventValue(upto[upto.length - 1].e, f) : undefined;
      if (later) {
        if (later.e.prev && later.e.prev[f] !== undefined) out[f] = later.e.prev[f];
        else if (last !== undefined) out[f] = last;
      } else if (out[f] === undefined && last !== undefined) out[f] = last;
    }
  }
  if (out.strengthTier && out.runTier) out.tier = minTier(out.strengthTier, out.runTier);
  out.blockWeeks = clamp(out.blockWeeks || 6, 4, 12);
  return out;
}

// Week codes for a block. raceWeeks = weeks from block start to the race week
// inclusive (§e.4), or null.
export function blockLayoutFor(program, tier, L, raceWeeks = null) {
  if (raceWeeks != null && program.weekLayoutsRace) {
    if (raceWeeks >= 4 && raceWeeks <= 12) return { layout: weekLayout(program, tier, raceWeeks, { race: true }), race: true };
    if (raceWeeks >= 1 && raceWeeks <= 3) return { layout: "T".repeat(raceWeeks - 1) + "R", race: true };
    if (raceWeeks > 12) { const l = Math.max(4, Math.min(L, raceWeeks - 4)); return { layout: weekLayout(program, tier, l), race: false }; }
  }
  return { layout: weekLayout(program, tier, L), race: false };
}

const isTestLogFor = (programKey, lift) => (l) => l && l.isTest && l.programKey === programKey && (!lift || l.slot === lift || l.lift === lift);

// Lifts with their own clock in a staggered program, in first-day order of the layout.
export function staggeredLifts(program, tier, templateSet, layout) {
  const sessions = (layout || []).flat();
  const order = [];
  const tpl = templateSet && templateSet !== "standard" ? program.templateSets[templateSet] : null;
  const entryOf = (k) => Object.values(program.templates).flatMap((t) => t.entries).find((e) => e.key === k);
  for (const k of sessions) {
    const s = program.sessions[entryOf(k)?.session ?? k];
    for (const p of s?.parts || []) if (p.kind === "lift" && !order.includes(p.lift)) order.push(p.lift);
  }
  const known = new Set([...Object.keys(tpl?.liftBlocks || {}), ...Object.keys(program.tiers[tier]?.lifts || {}), ...Object.keys(program.tiers[tier]?.liftBlocks || {})]);
  return order.filter((l) => known.has(l));
}

// The fold for one clock. anchors: start/setWeek events for this clock (already
// expanded for stagger); returns the position in `target` week.
function foldClock({ program, programKey, settings, events, logs, target, anchors, lift }) {
  if (!anchors.length) return null;
  const tests = new Set(logs.filter(isTestLogFor(programKey, lift)).map(logWeekId));
  const skipped = new Set(events.filter((e) => e.type === "testSkipped" && (!e.lift || e.lift === lift)).map((e) => e.weekId));
  const sorted = anchors.map((a, i) => ({ ...a, i })).sort((a, b) => (a.weekId < b.weekId ? -1 : a.weekId > b.weekId ? 1 : (a.at || "") < (b.at || "") ? -1 : (a.at || "") > (b.at || "") ? 1 : a.i - b.i));
  const first = sorted[0];
  const raceWeekOf = (s) => (s.raceDate ? weekIdAt(isDateKey(s.raceDate) ? s.raceDate : dateKeyOf(s.raceDate)) : null);

  let w = first.weekId, block = 0, blockStart, idx, L, layout, race = false, overdue = 0, implied = [], finished = 0;
  // A block whose week `index` is `atWeek`.
  const startBlock = (atWeek, index = 0) => {
    const start = addWeeks(atWeek, -index);
    const s = settingsAt(settings, events, start);
    L = s.blockWeeks;
    const rw = raceWeekOf(s);
    const r = rw && rw >= start ? weeksBetween(start, rw) + 1 : null;
    ({ layout, race } = blockLayoutFor(program, s.tier, L, r));
    L = layout.length;
    blockStart = start; idx = index; overdue = 0;
  };
  // The block after a test week. A course repeats from its later weeks, not
  // from the start: someone who has just tested a 5-rep max doesn't go back
  // to learning the moves.
  const afterTest = (atWeek, done = true) => { block++; if (done) finished++; startBlock(atWeek, nextBlockIndex(program)); };
  const applyAnchor = (a) => {
    if (a.type === "start" || a.weekIndex < nextBlockIndex(program)) finished = 0;
    if (a.type === "setWeek") {
      startBlock(a.weekId, Math.min(a.weekIndex, 11));
      if (idx >= L) idx = L - 1;
      if (a.overdue) overdue = 1;
    } else startBlock(a.weekId, 0);
  };
  // Before the first anchor: the block that ends just before it.
  if (target < first.weekId) {
    applyAnchor(first);
    const back = weeksBetween(target, first.weekId) + (first.type === "setWeek" ? first.weekIndex : 0);
    const i = ((L - (back % L)) % L);
    return describe({ program, settings, events, target, block: -1, blockStart: addWeeks(target, -i), idx: i, L, layout, race, overdue: 0, early: false, lift, implied });
  }
  applyAnchor(first);
  let ai = 1;
  for (;;) {
    while (ai < sorted.length && sorted[ai].weekId <= w) { if (sorted[ai].weekId === w || sorted[ai].weekId > blockStart) { if (sorted[ai].type === "start" && sorted[ai].weekId === w && w !== blockStart) block++; applyAnchor(sorted[ai]); } ai++; }
    // Mid-block length change (§e.6).
    if (!race && layout[idx] !== "X") {
      const s = settingsAt(settings, events, w);
      const rw = raceWeekOf(s);
      if (rw && rw >= w && rw <= addWeeks(blockStart, L - 1) && program.weekLayoutsRace) {
        startBlock(w, 0); // race date inside this block: re-plan from this week
      } else if (s.blockWeeks !== L && s.blockWeeks >= 4) {
        const L2 = s.blockWeeks;
        layout = weekLayout(program, s.tier, L2); L = L2;
        if (idx >= L2 - 1) idx = L2 - 1;
      }
    }
    const type = layout[idx];
    const tested = tests.has(w);
    const early = tested && type !== "X" && type !== "R" && idx > 0;
    if (w === target) return describe({ program, settings, events, target, block, blockStart, idx, L, layout, race, overdue, early, lift, implied, finished, skippedNow: type === "X" && !tested && skipped.has(w) });
    // advance one week
    const last = idx >= L - 1;
    if ((type === "X" && (tested || skipped.has(w))) || (early && program.course)) afterTest(addWeeks(w, 1));
    else if (type === "R" || early) { block++; startBlock(addWeeks(w, 1), 0); }
    else if (type === "X" && last) {
      if (overdue < MAX_OVERDUE_WEEKS) overdue++;
      else { implied.push({ type: "testSkipped", weekId: w, implied: true, ...(lift ? { lift } : {}) }); afterTest(addWeeks(w, 1), false); }
    } else if (last) { block++; startBlock(addWeeks(w, 1), 0); }
    else idx++;
    w = addWeeks(w, 1);
  }
}

function describe({ program, settings, events, target, block, blockStart, idx, L, layout, race, overdue, early, lift, implied, finished = 0, skippedNow = false }) {
  const s = settingsAt(settings, events, target);
  const testOpen = !early && layout[idx] === "X" && overdue >= OPEN_TEST_FROM;
  const type = early ? "X" : testOpen ? "W" : layout[idx];
  // An open-test week trains like the block's last build week.
  const buildIndex = type === "W" ? [...layout.slice(0, idx + 1)].filter((c) => c === "W").length : null;
  const flags = weekFlags(program, s.tier, buildIndex, { every: compWeekEvery(program, s.tier) });
  const cw = courseWeek(program, { weekIndex: idx, weekType: type });
  return { block, blockId: `${program.key}:${blockStart}${lift ? ":" + lift : ""}`, startWeekId: blockStart, weekId: target,
    weekIndex: idx, weekType: type, buildIndex, flags, overdue: overdue > 0, overdueWeeks: overdue, testedEarly: early, ...(testOpen ? { testOpen: true } : {}),
    // The user skipped this test week's test (M7): the next block starts next week.
    ...(skippedNow ? { testSkipped: true } : {}),
    // A course: its week, and whether its tests were done (or skipped by hand;
    // weeks away don't count) at least once.
    ...(cw != null ? { courseWeek: cw, courseDone: finished > 0 } : {}),
    blockWeeks: L, layout, race, tier: s.tier, ...(lift ? { lift } : {}), impliedEvents: implied.slice() };
}

// positionAt(state, logs, date, { settings, layout, data }) -> position (§e.7).
// settings = profile.programs[program]; layout = the day layout in force (staggered lift order).
export function positionAt(state, logs = [], date, { settings = {}, layout = null, data } = {}) {
  const D = dataOf(data);
  const programKey = state.program;
  const program = D.programs[programKey];
  const target = isDateKey(date) ? weekIdAt(date) : weekIdAt(date);
  const events = state.events || [];
  const s = settingsAt(settings, events, target);
  const staggered = (s.templateSet && s.templateSet !== "standard" ? program.templateSets?.[s.templateSet]?.cycleMode : program.cycleMode) === "staggered";
  const anchorsOf = (lift) => events.filter((e) => (e.type === "start" || e.type === "setWeek") && (lift ? e.lift === lift : !e.lift));
  if (!staggered) {
    const anchors = anchorsOf(null);
    const pos = foldClock({ program, programKey, settings, events, logs, target, anchors });
    return pos ? { ...pos, staggered: false } : null;
  }
  const lifts = staggeredLifts(program, s.tier, s.templateSet, layout || dayLayoutFor(state, s, { data }));
  let global = anchorsOf(null);
  if (!global.length && events.length) {
    // Lifts with no clock of their own (e.g. a migrated lift that had no old
    // cycle) start staggered from the first event's week.
    const firstAt = events.map((e) => e.at).filter(Boolean).sort()[0];
    if (firstAt) global = [{ type: "start", at: firstAt, weekId: weekIdAt(firstAt), synthetic: true }];
  }
  const perLift = {};
  const xWeeks = new Map();
  if (global.length) for (const lift of lifts) {
    const own = anchorsOf(lift);
    if (!own.length) continue;
    const p0 = foldClock({ program, programKey, settings, events, logs, target: global[0].weekId, anchors: own, lift });
    if (p0) xWeeks.set(lift, addWeeks(p0.startWeekId, p0.blockWeeks - 1));
  }
  lifts.forEach((lift, i) => {
    let anchors = anchorsOf(lift);
    if (!anchors.length && global.length) {
      // D40: fresh lifts start a week apart; push a lift on while its test week clashes.
      anchors = global.map((g) => ({ ...g, weekId: addWeeks(g.weekId, -Math.min(i, s.blockWeeks - 2)) }));
      for (let k = 0; k < 12; k++) {
        const x = addWeeks(anchors[0].weekId, s.blockWeeks - 1);
        if (![...xWeeks.values()].includes(x)) break;
        anchors = anchors.map((a) => ({ ...a, weekId: addWeeks(a.weekId, 1) }));
      }
      xWeeks.set(lift, addWeeks(anchors[0].weekId, s.blockWeeks - 1));
    }
    const pos = foldClock({ program, programKey, settings, events, logs, target, anchors, lift });
    if (pos) perLift[lift] = pos;
  });
  const any = Object.values(perLift);
  if (!any.length) return null;
  const inTest = any.filter((p) => p.weekType === "X").map((p) => p.lift);
  return { staggered: true, weekId: target, weekType: inTest.length ? "X" : "W", testLifts: inTest, perLift,
    tier: s.tier, flags: { odd: true, even: false, compWeek: false, simWeek: false } };
}

// The day layout in force for program settings `s` (§g.2): that week's own
// layout (with `weekId`), the saved override for its key, the classic
// template as written, else the default layout.
export function dayLayoutFor(state, s, { data, weekId } = {}) {
  const D = dataOf(data);
  const program = D.programs[state.program];
  const set = s.templateSet || "standard";
  const key = layoutKey(s.tier, s.daysPerWeek, set);
  const saved = (weekId && state.layoutOverrides?.[weekLayoutKey(key, weekId)]) || state.layoutOverrides?.[key];
  if (saved) return saved.map((d) => d.slice());
  // The classic week keeps its own days; every other set follows the person's.
  if (set !== "standard" && program.templateSets?.[set]?.rulesMode === "warnOnly") return templateLayout(templateFor(program, s.tier, s.daysPerWeek, set));
  return defaultLayout(state.program, s.tier, s.daysPerWeek, s.preferredWeekdays, { templateSet: set, data }).layout;
}
