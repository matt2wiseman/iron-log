// Swaps made because of the gym (ux §7.4): the exercises a plan uses that the
// person's equipment rules out, and the records that replace them. Pure; used
// by onboarding, Settings, program switches and plan changes, so a plan never
// asks for gear the person said they don't have.

import * as G from "./gen/index.js";

// Every lift and accessory a program can plan at these settings: the
// template's sessions, their week variants and test-day sessions, in every
// block rotation. Read from the program itself, not from one week's plan, so
// an exercise that first appears in week 3 is covered from the start.
export function plannedExercises(programKey, s){
  const program = G.defaultData().programs[programKey];
  const set = s.templateSet && s.templateSet !== "standard" ? s.templateSet : undefined;
  const tpl = program && G.templateForProgram(program, s.tier, s.daysPerWeek, set);
  if(!tpl) return [];
  const keys = [];
  for(const e of tpl.entries) keys.push(e.session, ...(e.variants || []).map(v => v.session));
  for(const te of tpl.testEntries || []) keys.push(...te.sessions);
  for(const g of [...(program.testWeek?.sessions || []), ...(program.testWeek?.twoDay || [])]) keys.push(...g);
  const out = [];
  for(const sessionKey of new Set(keys)){
    const session = program.sessions[sessionKey];
    if(!G.sessionAvailable(session, s.tier)) continue;
    for(const part of G.partsForTier(session, s.tier)){
      if(part.kind === "accessory" && part.exercise) out.push({ part, sessionKey, exercise: part.exercise });
      else if(part.kind === "lift") for(const exercise of G.liftExercises(program, s.tier, part, { templateSet: set })) out.push({ part, sessionKey, exercise });
    }
  }
  return out;
}

// Planned exercises the equipment rules out, each with the first candidate
// that fits: [{ key, kind, lift, from, to }] (`to` null when nothing does).
// A swap already in place counts as the exercise it puts there.
export function equipmentSwaps(state, profile, equipment, { level } = {}){
  if(equipment == null) return [];
  const LIB = G.defaultData().library;
  const s = (profile.programs || {})[state.program] || {};
  const swaps = G.activeSwaps(state).filter(sw => sw.scope === "program");
  const out = [], seen = new Set();
  for(const { part, sessionKey, exercise } of plannedExercises(state.program, s)){
    const key = G.swapKey(part, "program");
    if(seen.has(key)) continue;
    const sw = G.findSwap(swaps, { key, sessionKey });
    const ex = LIB.byId[sw ? sw.exercise : exercise];
    if(!ex || G.hasEquipment(ex, equipment)) continue;
    seen.add(key);
    const res = G.swapCandidates({ program: state.program, lift: part.lift, kind: part.kind, defaultExercise: exercise },
      { level: level || s.tier || "intermediate", gym: equipment });
    const pick = res.rows.find(r => !r.hidden);
    out.push({ key, kind: part.kind, lift: part.lift || null, from: ex.id, to: pick ? pick.id : null, original: exercise });
  }
  return out;
}

// Program-scope swaps for equipmentSwaps() results (origin "gym": made for
// the person's equipment, so no competition-lift warning).
export function gymSwapRecords(list, at){
  return list.filter(s => s.to).map((s, i) => ({ id: `gym-${Date.parse(at).toString(36)}-${i}`, scope: "program", key: s.key,
    exercise: s.to, from: s.original || s.from, origin: "gym", at }));
}

// Moving on from a course (Intro to Lifting): moves it never got to, like
// pull-ups, start as one it did teach. Ordinary program swaps, so they show on
// the card and can be changed back. `handover`: { exercise: [stand-ins] }.
export function courseSwaps(state, profile, handover, at){
  const LIB = G.defaultData().library, equipment = G.expandEquipment(profile.equipment);
  const out = [], seen = new Set((state.swaps || []).map(sw => sw.key));
  for(const { part, exercise } of plannedExercises(state.program, (profile.programs || {})[state.program] || {})){
    const key = G.swapKey(part, "program");
    if(!handover[exercise] || seen.has(key)) continue;
    const to = handover[exercise].find(id => LIB.byId[id] && G.hasEquipment(LIB.byId[id], equipment));
    if(!to) continue;
    seen.add(key);
    out.push({ id: `course-${Date.parse(at).toString(36)}-${out.length}`, scope: "program", key, exercise: to, from: exercise, origin: "course", at });
  }
  return out.length ? { ...state, swaps: [...(state.swaps || []), ...out] } : state;
}

// Bring a program's gym swaps in line with the person's equipment: swaps made
// for the old gym go once the original exercise is possible again, and
// anything the gym still rules out gets one. Swaps the person made are only
// replaced when their exercise isn't possible either.
// -> { state, added: [{ key, from, to }], removed: [{ key, from, to }] }
export function syncGymSwaps(state, profile, { at, level } = {}){
  const equipment = G.expandEquipment(profile.equipment);
  const LIB = G.defaultData().library;
  const originals = {};   // swap key -> the plan's own exercises under it
  if((state.swaps || []).some(sw => sw.origin === "gym"))
    for(const { part, exercise } of plannedExercises(state.program, (profile.programs || {})[state.program] || {}))
      (originals[G.swapKey(part, "program")] ??= new Set()).add(exercise);
  const removed = [];
  const kept = (state.swaps || []).filter(sw => {
    if(sw.origin !== "gym" || sw.scope !== "program") return true;
    const own = [...(originals[sw.key] || [])];
    if(!own.length || !own.every(id => LIB.byId[id] && G.hasEquipment(LIB.byId[id], equipment))) return true;
    removed.push({ key: sw.key, from: sw.exercise, to: own[0] });
    return false;
  });
  const base = removed.length ? { ...state, swaps: kept } : state;
  const added = equipmentSwaps(base, profile, equipment, { level }).filter(x => x.to);
  if(!added.length) return { state: base, added, removed };
  const keys = new Set(added.map(x => x.key));
  return { state: { ...base, swaps: [...(base.swaps || []).filter(sw => !(sw.scope === "program" && keys.has(sw.key))), ...gymSwapRecords(added, at)] }, added, removed };
}
