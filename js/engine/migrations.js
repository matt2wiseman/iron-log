// Data migrations for stored state. Pure: each takes stored values and
// returns new ones plus a flag saying whether anything changed.

import { DAY_ORDER, PROGRAMS, slugify, exId, accId } from "./data.js";

// Version of the stored data layout. 0 = data written before versioning.
export const SCHEMA_VERSION = 1;

// Earlier builds ran Epley on singles too, recording every true 1RM ~3.3% high.
// Where a max still equals the inflated figure from a single-rep PR, bring it
// back to the weight actually lifted. Values set by hand are left alone.
export function correctInflatedSingles(oneRMs, prs){
  const next = { ...oneRMs };
  const fixedPrs = prs.map(p => ({ ...p }));
  let changed = false;
  const byLift = {};
  fixedPrs.forEach(p=>{ if(!byLift[p.lift] || new Date(p.date) > new Date(byLift[p.lift].date)) byLift[p.lift] = p; });
  fixedPrs.forEach(p=>{
    if(p.reps === 1 && p.weight && Math.round(p.estOneRM) === Math.round(p.weight*(1+1/30))){
      const current = byLift[p.lift] === p && Math.round(next[p.lift]) === Math.round(p.estOneRM);
      p.estOneRM = p.weight;
      changed = true;
      if(current) next[p.lift] = p.weight;
    }
  });
  // Drop "estimated maxes" that were calculated from carries or timed holds.
  const badKeys = new Set();
  Object.values(PROGRAMS).forEach(p => DAY_ORDER.forEach(d => ((p.days[d]||{}).accessories||[])
    .forEach(a => { if(a.repUnit || a.noEstimate) badKeys.add(a.movement); })));
  badKeys.forEach(k => { if(k in next){ delete next[k]; changed = true; } });
  const keptPrs = fixedPrs.filter(p => !badKeys.has(p.lift));
  if(keptPrs.length !== fixedPrs.length) changed = true;
  return { oneRMs: next, prs: keptPrs, changed };
}

// ---------- Legacy migration ----------
// The live app stored block state per DAY at the top level of slotState and
// used ids like "Monday-primary-..." and "mon-2". Without this, upgrading
// would find no state under the new layout and reset every block in progress.

export const LEGACY_DAY_SLOT = { Monday:"frontSquat", Tuesday:"bench", Wednesday:"hipThrust", Thursday:"ohp", Friday:"deadlift" };
export const LEGACY_ACC = {
  "mon-2":["Monday","Straight Leg Deadlift (RDL)"], "mon-3":["Monday","Standing Calf Raise"],
  "tue-2":["Tuesday","Weighted Pull-up"],
  "wed-1":["Wednesday","Single Leg RDL"], "wed-2":["Wednesday","Bulgarian Split Squat"],
  "thu-2":["Thursday","DB Row"], "thu-3":["Thursday","Lateral Raise"],
  "fri-2":["Friday","Heavy Farmers Carry"], "fri-3":["Friday","Hanging Knee Raise"],
};

export function migrateLegacy(slotState, logs){
  const ss = { ...(slotState || {}) };
  let slotsChanged = false, logsChanged = false;

  const legacyDays = Object.keys(ss).filter(k => DAY_ORDER.includes(k));
  if(legacyDays.length){
    const cf = { ...(ss.crossfit || {}) };
    legacyDays.forEach(day=>{
      const slot = LEGACY_DAY_SLOT[day];
      const old = ss[day];
      if(slot && old && old.startDate && !cf[slot]){
        cf[slot] = { blockKey: PROGRAMS.crossfit.lifts[slot].block,
                     startDate: old.startDate, lastTestLogId: old.lastTestLogId || null };
      }
      delete ss[day];
    });
    ss.crossfit = cf;
    slotsChanged = true;
  }

  const out = (logs || []).map(l=>{
    let n = l;
    const m = /^(Monday|Tuesday|Wednesday|Thursday|Friday)-primary-/.exec(l.exerciseId || "");
    if(m && LEGACY_DAY_SLOT[m[1]]){
      const slot = LEGACY_DAY_SLOT[m[1]];
      const id = exId("crossfit", m[1], slot) + (l.isTest ? ":test" : "");
      n = { ...n, exerciseId: id, programKey:"crossfit", slot };
    } else if(LEGACY_ACC[l.exerciseId]){
      const [d, name] = LEGACY_ACC[l.exerciseId];
      n = { ...n, exerciseId: accId("crossfit", d, name), programKey:"crossfit" };
    } else if(l.exerciseId === "sat-1"){
      n = { ...n, exerciseId: exId("crossfit","Saturday","cond"), programKey:"crossfit" };
    }
    if(!n.movement) n = { ...n, movement: slugify(n.exerciseName || n.title || "") };
    if(n !== l) logsChanged = true;
    return n;
  });

  return { slotState: ss, logs: out, slotsChanged, logsChanged };
}
