// Load maths: rep percentages, estimated maxes, recommended weights and PRs.
// Pure functions; PR helpers take and return a { oneRMs, prs } "book".

import { LIFT_INCREMENT, LIFT_LABELS } from "./data.js";

export function round25(n){ return Math.round(n/2.5)*2.5; }

// Fraction of 1RM you can lift for `reps` (inverse Epley).
export function repPct(reps){ return 1/(1 + reps/30); }

// Reps in reserve implied by a load, after undoing any pause/tempo factor.
export function rirFromPct(pct, reps, loadFactor){
  const eff = pct / (loadFactor || 1);
  if(!(eff > 0)) return null;
  return Math.max(0, Math.round((30*(1/eff - 1) - reps) * 2) / 2);
}

// Epley estimates a max from a multi-rep set. A single IS the max, so it must
// not be inflated - Epley applied to 1 rep adds ~3.3%.
export function epley1RM(w,r){ if(!w||!r) return 0; return r <= 1 ? w : w*(1+r/30); }

export function recommendedWeight(ex, oneRMs, logs){
  const lift = ex.lift;
  const increment = LIFT_INCREMENT[lift] || 2.5;

  // Added-load lifts progress from the last session: add a step when every
  // rep was hit (or the rep target dropped), otherwise repeat the load.
  if(ex.loadMode === "progression"){
    if(ex.isTest){
      const m = oneRMs[lift] || 0;
      return m ? round25(m + increment) : null;
    }
    const prior = logs.filter(l => l.lift === lift && l.type === "strength" && !l.isTest)
      .sort((a,b)=> new Date(b.date) - new Date(a.date))[0];
    if(!prior || !prior.weight) return null;
    const step = (prior.hitTarget && prior.reps === ex.reps) || prior.reps > ex.reps ? increment : 0;
    const w = round25(prior.weight + step);
    return ex.role === "light" ? round25(w * 0.8) : w;
  }

  if(ex.isTest && ex.testType !== "repMax") return round25((oneRMs[lift]||0)+increment);
  const base = round25((oneRMs[lift]||0)*ex.pct);
  const prior = logs.filter(l=>l.exerciseId===ex.id).sort((a,b)=>new Date(b.date)-new Date(a.date));
  const last = prior[0];
  if(!last || !last.weight) return base;
  // The block's reps-in-reserve curve sets the load. Last time at this same
  // prescription only adjusts it: missed reps hold the load at what you
  // managed, and a successful session never makes the target go backwards.
  if(last.reps === ex.reps && last.sets === ex.sets){
    return last.hitTarget ? Math.max(base, round25(last.weight)) : Math.min(base, round25(last.weight));
  }
  return base;
}

// Raise the 1RM if this set beats it, recording both which log produced the
// PR and what the max was beforehand, so the change can be undone exactly if
// that log is later edited or deleted. Returns the (possibly unchanged) book.
export function applyPrIfBeaten(book, logId, lift, weight, reps, dateISO, opts){
  if(!lift || !weight) return book;
  // Nearest 0.5kg - whole-kilo rounding turned a 102.5kg single into 103.
  const est = Math.round(epley1RM(weight, reps) * 2) / 2;
  const prev = book.oneRMs[lift] || 0;
  if(!(est > prev)) return book;
  return {
    oneRMs: { ...book.oneRMs, [lift]: est },
    prs: [{ id:`${logId}-pr`, logId, date:dateISO, lift,
      estOneRM:est, prevOneRM: prev, weight, reps,
      estimated: !!(opts && opts.estimated), label: (opts && opts.label) || null }, ...book.prs],
  };
}

// Strip any PR created by this log and restore the max that preceded it -
// but only if the current max is still the one that PR set, so a manually
// entered number is never silently overwritten.
export function revertPrsForLog(book, logId){
  const doomed = book.prs.filter(p => p.logId === logId);
  if(!doomed.length) return book;
  const nextRMs = { ...book.oneRMs };
  doomed.forEach(d=>{
    if(Math.abs((nextRMs[d.lift]||0) - d.estOneRM) < 0.51){
      nextRMs[d.lift] = d.prevOneRM ?? nextRMs[d.lift];
    }
  });
  return { oneRMs: nextRMs, prs: book.prs.filter(p => p.logId !== logId) };
}

// Accessory movements aren't in the curated lift list, so build their labels
// from whatever has actually been recorded.
export function accessoryMaxKeys(oneRMs, prs){
  const curated = new Set(Object.keys(LIFT_LABELS));
  const keys = new Set();
  prs.forEach(p=>{ if(p.estimated && !curated.has(p.lift)) keys.add(p.lift); });
  Object.keys(oneRMs).forEach(k=>{
    if(!curated.has(k) && oneRMs[k] > 0) keys.add(k);
  });
  return Array.from(keys);
}

export function accessoryLabel(key, prs, logs){
  const pr = prs.find(p=>p.lift===key && p.label);
  if(pr) return pr.label;
  const log = logs.find(l=>l.movement===key);
  if(log) return log.exerciseName;
  return String(key).replace(/-/g," ").replace(/\b\w/g, c=>c.toUpperCase());
}
