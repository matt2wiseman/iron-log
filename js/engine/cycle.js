// Cycle engine: where each lift (or a synced program's shared cycle) sits in
// its block, seeding new programs, restarting after tests, and keeping
// staggered test weeks apart.
//
// Cycle state lives at slotState[programKey]. Staggered programs keep one
// entry per lift; synced programs keep a single shared `__cycle` entry.
// Namespacing per program means switching away and back resumes each lift
// where it was rather than restarting it.
//
// Stored dates (startDate, testedWeek, prev*) are week anchors: local Sunday
// 00:00 as an ISO string. All functions are pure and take `now` explicitly.

import { MAX_BLOCK_WEEKS, PROGRAMS, programLiftKeys, firstDayOf } from "./data.js";
import { MS_WEEK, startOfWeekSunday } from "./dates.js";

// The anchor (Sunday 00:00) of the week `ref` falls in.
export function weekAnchor(ref = new Date()){ return startOfWeekSunday(new Date(ref)); }
// The anchor of a stored start/tested date.
export function storedAnchor(iso){ return startOfWeekSunday(new Date(iso)); }
export function addWeeks(anchor, n){ return new Date(new Date(anchor).getTime() + n*MS_WEEK); }
export function weeksBetween(a, b){ return Math.round((b - a) / MS_WEEK); }

export function cycleStateFor(prog, slot, progSlots){
  const slots = progSlots || {};
  return prog.syncedTesting ? slots.__cycle : slots[slot];
}

// Where a lift (or a synced program's shared cycle) sits right now.
export function cyclePosition(prog, slot, progSlots, total, now = new Date()){
  const st = cycleStateFor(prog, slot, progSlots);
  if(!st) return { weekInBlock:1, totalWeeks:total, complete:false, testWeek:false };
  const thisWeek = weekAnchor(now);
  const startWeek = storedAnchor(st.startDate);
  if(startWeek > thisWeek){
    // Next cycle is already scheduled. If that's because a test was logged
    // this week, the rest of the week is still that test week - so the logged
    // test stays visible and editable. Otherwise the lift simply hasn't
    // started yet (a staggered seed pushed it back) and shows week 1.
    if(st.testedWeek && new Date(st.testedWeek).getTime() === thisWeek.getTime()){
      return { weekInBlock: total, totalWeeks: total, complete:false, testWeek:true, justTested:true };
    }
    return { weekInBlock:1, totalWeeks:total, complete:false, testWeek:false };
  }
  const weekNumber = weeksBetween(startWeek, thisWeek) + 1;
  const weekInBlock = Math.min(weekNumber, total);
  return { weekInBlock, totalWeeks: total, complete: weekNumber > total, testWeek: weekInBlock === total };
}

// The anchor of the week a lift's final test week falls in.
export function projectedTestWeek(startDateISO, totalWeeks){
  return addWeeks(storedAnchor(startDateISO), totalWeeks - 1);
}

// Push a start date forward a week at a time until its test week is free.
// Staggered programs only; capped so a crowded schedule can't loop forever.
export function avoidTestCollision(slot, proposedStart, progSlots, prog, total){
  let start = new Date(proposedStart);
  for(let attempt=0; attempt<MAX_BLOCK_WEEKS; attempt++){
    const mine = projectedTestWeek(start.toISOString(), total).getTime();
    const clash = programLiftKeys(prog).some(other=>{
      if(other === slot) return false;
      const os = progSlots[other];
      if(!os) return false;
      return projectedTestWeek(os.startDate, total).getTime() === mine;
    });
    if(!clash) return start;
    start = addWeeks(start, 1);
  }
  return start;
}

// ---------- Realignment after tests ----------
// A cycle restarts from the week its test was actually done, not from when the
// calendar said it was due. The previous start is kept so deleting the test
// log that triggered a restart can put it back exactly.

export function realignSlotsAfterTests(allSlotState, logs, prog, total){
  const slots = { ...(allSlotState[prog.key] || {}) };
  let changed = false;

  // Tests logged before a manual week change are history, not a signal to
  // restart - otherwise moving back a week gets undone by old tests.
  const testLogs = (slotFilter, st) => logs
    .filter(l => l.isTest && l.programKey === prog.key && (!slotFilter || l.slot === slotFilter))
    .filter(l => !st || !st.manualSetAt || new Date(l.date) > new Date(st.manualSetAt))
    .sort((a,b)=> new Date(b.date) - new Date(a.date));

  const schedule = (st, testLog) => {
    const testedWeek = weekAnchor(testLog.date);
    return {
      ...st,
      startDate: addWeeks(testedWeek, 1).toISOString(),
      testedWeek: testedWeek.toISOString(),
      lastTestLogId: testLog.id,
      prevStartDate: st.startDate,
      prevTestLogId: st.lastTestLogId || null,
      prevTestedWeek: st.testedWeek || null,
    };
  };

  if(prog.syncedTesting){
    const st = slots.__cycle;
    const latest = testLogs(null, st)[0];
    // Only a test from the current cycle can restart it - so logging the
    // Friday tests after Wednesday's doesn't shift the cycle a second time.
    if(st && latest && st.lastTestLogId !== latest.id && isFromCycle(latest, st)){
      slots.__cycle = schedule(st, latest);
      changed = true;
    }
  } else {
    programLiftKeys(prog).forEach(slot=>{
      const st = slots[slot];
      if(!st) return;
      const latest = testLogs(slot, st)[0];
      if(!latest || st.lastTestLogId === latest.id) return;
      if(!isFromCycle(latest, st)) return;
      const next = schedule(st, latest);
      next.startDate = avoidTestCollision(slot, new Date(next.startDate), slots, prog, total).toISOString();
      slots[slot] = next;
      changed = true;
    });
  }

  return { slotState: { ...allSlotState, [prog.key]: slots }, changed };
}

// A test counts toward a cycle only if it was logged on or after the cycle began.
function isFromCycle(testLog, st){
  return new Date(testLog.date) >= storedAnchor(st.startDate);
}

// Deleting a test that restarted a cycle puts the cycle back exactly where it
// was. Realignment should run afterwards to pick up any other test still
// standing (e.g. deleting Wednesday's max while Friday's remains).
export function restoreSlotsAfterTestDelete(allSlotState, logId){
  const all = { ...allSlotState };
  let touched = false;
  Object.keys(all).forEach(pk=>{
    const slots = { ...(all[pk] || {}) };
    Object.keys(slots).forEach(k=>{
      const st = slots[k];
      if(st && st.lastTestLogId === logId){
        slots[k] = { ...st,
          startDate: st.prevStartDate || st.startDate,
          lastTestLogId: st.prevTestLogId || null,
          testedWeek: st.prevTestedWeek || null,
          prevStartDate: null, prevTestLogId: null, prevTestedWeek: null };
        touched = true;
      }
    });
    all[pk] = slots;
  });
  return { slotState: all, touched };
}

// ---------- Seeding ----------

export function seedProgramSlots(allSlotState, programKey, total, now = new Date()){
  const prog = PROGRAMS[programKey];
  if(!prog) return { slotState: allSlotState, changed: false };
  const existing = { ...(allSlotState[programKey] || {}) };
  const thisWeek = weekAnchor(now);
  let changed = false;

  if(prog.syncedTesting){
    if(!existing.__cycle){
      existing.__cycle = { startDate: thisWeek.toISOString(), lastTestLogId: null };
      changed = true;
    }
  } else {
    // Fresh lifts start one week apart (the first at week 1), so their test
    // weeks are staggered from the outset; collision avoidance tidies up any
    // overlap when a short block leaves more lifts than weeks.
    const order = programLiftKeys(prog).sort((a,b)=> firstDayOf(prog,a) - firstDayOf(prog,b));
    order.forEach((slot, i)=>{
      const want = prog.lifts[slot].block;
      const st = existing[slot];
      if(st && st.blockKey === want) return;
      let start = addWeeks(thisWeek, -Math.min(i, total - 2));
      start = avoidTestCollision(slot, start, existing, prog, total);
      existing[slot] = { blockKey: want, startDate: start.toISOString(), lastTestLogId: null };
      changed = true;
    });
  }

  // Drop entries the program no longer uses.
  Object.keys(existing).forEach(k=>{
    if(k === "__cycle"){ if(!prog.syncedTesting){ delete existing[k]; changed = true; } return; }
    if(!prog.lifts[k]){ delete existing[k]; changed = true; }
  });

  return { slotState: changed ? { ...allSlotState, [programKey]: existing } : allSlotState, changed };
}

// ---------- Manual week changes ----------

// Put a cycle (one lift, or a synced program's shared cycle) at a chosen week.
// Week N means this calendar week becomes week N. Any tests already logged
// are marked as accounted for, so realignment can't override the choice, and
// the delete-undo trail is cleared so deleting an old test won't undo it.
export function setCycleWeek(allSlotState, logs, prog, slot, week, total, now = new Date()){
  const w = Math.min(total, Math.max(1, parseInt(week,10) || 1));
  const key = prog.syncedTesting ? "__cycle" : slot;
  const slots = { ...(allSlotState[prog.key] || {}) };
  const st = slots[key];
  if(!st) return null;
  const latestTest = logs
    .filter(l => l.isTest && l.programKey === prog.key && (prog.syncedTesting || l.slot === slot))
    .sort((a,b)=> new Date(b.date) - new Date(a.date))[0];
  const thisWeek = weekAnchor(now);
  slots[key] = { ...st,
    startDate: addWeeks(thisWeek, -(w-1)).toISOString(),
    lastTestLogId: latestTest ? latestTest.id : (st.lastTestLogId || null),
    testedWeek: null, prevStartDate: null, prevTestLogId: null, prevTestedWeek: null,
    manualSetAt: new Date(now).toISOString() };
  return { ...allSlotState, [prog.key]: slots };
}

// Lifts in a staggered program whose test weeks now coincide.
export function testWeekClashes(prog, progSlots, total){
  if(prog.syncedTesting) return [];
  const slots = progSlots || {};
  const byWeek = {};
  programLiftKeys(prog).forEach(k=>{
    if(!slots[k]) return;
    const wk = projectedTestWeek(slots[k].startDate, total).getTime();
    (byWeek[wk] = byWeek[wk] || []).push(k);
  });
  return Object.values(byWeek).filter(g => g.length > 1);
}

// After a block-length change, keep each cycle at its current position
// (clamped to the new length) and re-space staggered test weeks so none collide.
export function respaceSlots(allSlotState, prog, total, now = new Date()){
  const thisWeek = weekAnchor(now);
  const slots = { ...(allSlotState[prog.key] || {}) };
  const keys = prog.syncedTesting ? ["__cycle"]
    : programLiftKeys(prog).sort((a,b)=> firstDayOf(prog,a) - firstDayOf(prog,b));
  keys.forEach(k=>{
    const st = slots[k];
    if(!st) return;
    const startWeek = storedAnchor(st.startDate);
    if(startWeek > thisWeek) return;   // next cycle already scheduled - leave it
    const elapsed = weeksBetween(startWeek, thisWeek);
    const pos = Math.min(Math.max(0, elapsed), total - 1);
    let start = addWeeks(thisWeek, -pos);
    if(!prog.syncedTesting) start = avoidTestCollision(k, start, slots, prog, total);
    slots[k] = { ...st, startDate: start.toISOString() };
  });
  return { ...allSlotState, [prog.key]: slots };
}
