// Session builder: turns a program's blocks into the concrete exercises for a
// day at the current point in each cycle. This is the seam the engine
// rewrite replaces; callers only rely on buildDaySessions / dayAccessories /
// dayConditioning and the exercise object shape they return.

import { slugify, exId, accId, liftBlock, liftFrequency } from "./data.js";
import { repPct } from "./loads.js";
import { cyclePosition } from "./cycle.js";

// ---------- Blocks as phases, not fixed week lists ----------
// A block describes the SHAPE of a progression: an ordered set of phases, each
// with its own rep scheme, intensity range and execution cue, plus a `share`
// saying roughly how much of the block it should occupy. The week list is then
// generated for whatever block length is chosen (5-10 weeks), so the coaching
// intent survives at any length instead of being stretched into nonsense.

// Spread `total` weeks across phases in proportion to their share, giving every
// phase at least one week and handing any remainder to the largest shares.
export function distributeWeeks(phases, total){
  const sumShare = phases.reduce((a,p)=>a+(p.share||1),0);
  let alloc = phases.map(p => Math.max(1, Math.floor((p.share||1)/sumShare*total)));
  let used = alloc.reduce((a,b)=>a+b,0);
  while(used > total){
    const i = alloc.indexOf(Math.max(...alloc));
    if(alloc[i] <= 1) break;
    alloc[i]--; used--;
  }
  const order = phases.map((p,i)=>({i,share:p.share||1})).sort((a,b)=>b.share-a.share);
  let k = 0;
  while(used < total){ alloc[order[k % order.length].i]++; used++; k++; }
  return alloc;
}

// Concrete week-by-week prescription for a block of `totalWeeks`. The final
// week is always the test; everything before it is working weeks.
// Blocks with a `rir` curve set heavy loads from reps-in-reserve: the target
// tightens from rir.start in week 1 to rir.end in the last working week, eased
// so most of the tightening lands late in the block. Load is then whatever you
// can lift for (reps + reserve), scaled down for paused or tempo work.
export function generateWeeks(block, totalWeeks){
  const working = Math.max(1, totalWeeks - 1);
  const alloc = distributeWeeks(block.phases, working);
  const weeks = [];
  let w = 1;
  block.phases.forEach((ph, pi)=>{
    const n = alloc[pi];
    for(let j=0;j<n;j++){
      const sets = Array.isArray(ph.sets) ? ph.sets[Math.min(j, ph.sets.length-1)] : ph.sets;
      const reps = Array.isArray(ph.reps) ? ph.reps[Math.min(j, ph.reps.length-1)] : ph.reps;
      let pct, rir = null;
      if(block.rir){
        const t = working === 1 ? 1 : (w-1)/(working-1);
        rir = block.rir.start + (block.rir.end - block.rir.start) * Math.pow(t, 1.5);
        pct = repPct(reps + rir) * (ph.loadFactor || 1);
        rir = Math.round(rir*2)/2;
      } else {
        const t = n === 1 ? 0 : j/(n-1);
        pct = ph.pctEnd === undefined ? ph.pctStart : ph.pctStart + (ph.pctEnd - ph.pctStart)*t;
      }
      weeks.push({ week: w++, sets, reps, pct: Math.round(pct*1000)/1000, rir,
                   loadFactor: ph.loadFactor || 1, style: ph.style });
    }
  });
  weeks.push({ week: w, sets: block.test.sets, reps: block.test.reps, pct: block.test.pct,
               style: block.test.style, isTest: true });
  return weeks;
}

// Skill blocks are prescriptions in words, so they scale by repeating stages
// rather than interpolating a percentage.
export function generateSkillWeeks(block, totalWeeks){
  const working = Math.max(1, totalWeeks - 1);
  const alloc = distributeWeeks(block.stages.map(s=>({share:s.share||1})), working);
  const weeks = [];
  let w = 1;
  block.stages.forEach((st, si)=>{
    for(let j=0;j<alloc[si];j++) weeks.push({ week: w++, prescription: st.prescription });
  });
  weeks.push({ week: w, prescription: block.test.prescription, isTest: true });
  return weeks;
}

export function blockWeeks(block, totalWeeks){
  return (block.type === "skill" || block.type === "run") ? generateSkillWeeks(block, totalWeeks) : generateWeeks(block, totalWeeks);
}

// Build one session's exercise from the lift's block and a role. Medium runs
// ~90% of the heavy load with one fewer set; light runs ~80% for 2-3 paused
// sets. Only the heavy session is meant to be genuinely hard.
export const DEFAULT_VOLUME = { sets:3, reps:[10,8], rirStart:3, rirEnd:1,
  style:"Hypertrophy sets - controlled lowering, full range" };

// Effort per role is set in reps-in-reserve so it means the same thing at any
// rep count. Medium sits 2 reps further from failure than heavy, light 4.
// (The old rule - medium = 90% of the heavy load - made medium sixes far
// easier than medium doubles.) Blocks without a reps-in-reserve curve, like
// the clean, keep simple load percentages.
export function roleRir(role, heavyRir){
  if(role === "medium") return Math.max(2, heavyRir + 2);
  if(role === "light") return Math.max(4, heavyRir + 4);
  return heavyRir;
}

export function lightStyle(loadFactor){
  return (loadFactor || 1) < 1
    ? "Technique work - keep the pause, move smoothly"
    : "Technique work - smooth, fast reps";
}

export function sessionExercise(prog, day, slot, role, pos, note){
  const block = liftBlock(prog, slot);
  if(!block) return null;
  const total = pos.totalWeeks;
  const weeks = blockWeeks(block, total);
  const base = {
    id: role === "test" ? exId(prog.key, day, slot) + ":test" : exId(prog.key, day, slot),
    slot, programKey: prog.key, role,
    name: block.name, movement: slugify(block.name),
    blockLabel: block.label, weekInBlock: pos.weekInBlock, totalWeeks: total, complete: !!pos.complete,
    testType: block.testType || "1rm", testReps: block.testReps || null,
    loadMode: block.loadMode || "percent", prFromTestOnly: !!block.prFromTestOnly,
  };

  // In a test week, sessions that aren't the test itself run off the
  // previous week's prescription rather than the test row.
  const workingWeek = pos.testWeek ? Math.max(1, total - 1) : pos.weekInBlock;
  const working = Math.max(1, total - 1);

  if(block.type === "skill"){
    const row = role === "test" ? weeks[weeks.length-1] : (weeks.find(w=>w.week===workingWeek) || weeks[0]);
    return { ...base, type:"skill", prescription: row.prescription, isTest: role === "test" };
  }

  if(block.type === "run"){
    const isTest = role === "test";
    const text = isTest ? block.test.prescription
               : role === "light" ? block.taper
               : (weeks.find(w=>w.week===workingWeek) || weeks[0]).prescription;
    return { ...base, type:"run", prescription: text, paceKeys: block.paceKeys || [],
             isTest, testKm: isTest ? (block.test.km || 10) : null };
  }

  if(role === "test"){
    const t = weeks[weeks.length-1];
    return { ...base, type:"strength", lift:block.lift, sets:t.sets, reps:t.reps, pct:t.pct, style:t.style, isTest:true, rir:null };
  }

  // Volume (hypertrophy) role: its own higher-rep scheme with a gentle
  // reps-in-reserve ramp, independent of the strength phases.
  if(role === "volume"){
    const v = { ...DEFAULT_VOLUME, ...(block.volume || {}) };
    const firstHalf = workingWeek <= Math.ceil(working / 2);
    const reps = Array.isArray(v.reps) ? (firstHalf ? v.reps[0] : v.reps[v.reps.length-1]) : v.reps;
    const t = working === 1 ? 1 : (workingWeek - 1) / (working - 1);
    const rir = Math.round((v.rirStart + (v.rirEnd - v.rirStart) * t) * 2) / 2;
    // A slow lowering costs load the same way a pause does.
    const pct = Math.round(repPct(reps + rir) * (v.loadFactor || 1) * 1000) / 1000;
    return { ...base, type:"strength", lift:block.lift, sets:v.sets, reps, pct,
             rir: base.loadMode === "progression" ? null : rir,
             style: note || v.style, isTest:false };
  }

  const row = weeks.find(w=>w.week===workingWeek) || weeks[0];
  const sets = role === "heavy" ? row.sets
             : role === "medium" ? Math.max(2, row.sets - 1)
             : Math.max(2, Math.min(3, row.sets - 2));
  let pct, rir = null;
  if(block.rir && row.rir !== null && row.rir !== undefined){
    rir = roleRir(role, row.rir);
    // Test week: non-test sessions are a true deload so you arrive fresh.
    if(pos.testWeek && role === "light") rir = Math.max(6, row.rir + 6);
    pct = Math.round(repPct(row.reps + rir) * (row.loadFactor || 1) * 1000) / 1000;
  } else {
    const factor = role === "medium" ? 0.9 : role === "light" ? 0.8 : 1;
    pct = Math.round(row.pct * factor * 1000) / 1000;
  }
  return {
    ...base, type:"strength", lift:block.lift, sets, reps:row.reps, pct, rir,
    style: note || (role === "light" ? lightStyle(row.loadFactor) : row.style),
    isTest:false,
  };
}

// Test-week layout for a synced program: test days carry the maxes and every
// other session drops to light (runs to a short taper). A lift trained only
// once a week skips its usual session when it's tested on another day - but
// anything not being tested keeps its session.
export function isSyncedTestDay(prog, day, pos){
  return prog.syncedTesting && pos.testWeek && !!(prog.testDays||{})[day];
}

export function testedLifts(prog){
  return new Set(Object.values(prog.testDays || {}).flat());
}

// The exercises for one day of `prog`, given the program's cycle state.
export function buildDaySessions(prog, day, progSlots, total, now = new Date()){
  const cfg = prog.days[day];
  if(!cfg) return [];
  const slots = progSlots || {};

  if(prog.syncedTesting){
    const pos = cyclePosition(prog, null, slots, total, now);
    if(pos.testWeek){
      const tests = (prog.testDays||{})[day];
      if(tests) return tests.map(slot => sessionExercise(prog, day, slot, "test", pos)).filter(Boolean);
      const tested = testedLifts(prog);
      return (cfg.sessions||[])
        .filter(s => !(tested.has(s.lift) && liftFrequency(prog, s.lift) === 1))
        .map(s => sessionExercise(prog, day, s.lift, "light", pos, s.note)).filter(Boolean);
    }
    return (cfg.sessions||[]).map(s => sessionExercise(prog, day, s.lift, s.role, pos, s.note)).filter(Boolean);
  }

  // Staggered: each lift is on its own cycle. In its test week the heavy
  // session becomes the test and anything else goes light.
  return (cfg.sessions||[]).map(s=>{
    const pos = cyclePosition(prog, s.lift, slots, total, now);
    const role = pos.testWeek ? (s.role === "heavy" ? "test" : "light") : s.role;
    return sessionExercise(prog, day, s.lift, role, pos, s.note);
  }).filter(Boolean);
}

// Accessories are skipped on a synced program's test days.
export function dayAccessories(prog, day, progSlots, total, now = new Date()){
  const cfg = prog.days[day];
  if(!cfg || !cfg.accessories) return [];
  if(prog.syncedTesting && isSyncedTestDay(prog, day, cyclePosition(prog, null, progSlots || {}, total, now))) return [];
  return cfg.accessories.map(a => ({ ...a, id: accId(prog.key, day, a.name), programKey: prog.key }));
}

export function dayConditioning(prog, day){
  const cfg = prog.days[day];
  if(!cfg || !cfg.conditioning) return null;
  return { ...cfg.conditioning, type:"conditioning", movement:slugify(cfg.conditioning.name),
           id: exId(prog.key, day, "cond"), programKey: prog.key };
}

export function testLabel(prog, slot){
  const b = liftBlock(prog, slot);
  if(!b) return slot;
  if(b.testLabel) return b.testLabel;
  return b.name + (b.testType === "repMax" ? ` ${b.testReps}RM` : "");
}
