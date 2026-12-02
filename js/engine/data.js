// Program content: constants, the block library and the program layouts.
// Pure data plus trivial lookups over it - no DOM, no clock, no storage.
// The engine-rewrite phase replaces BLOCKS/PROGRAMS; keep the shapes stable
// until then.

export const DAY_ORDER = ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];

export const LIFT_LABELS = {
  squat:"Back Squat", frontSquat:"Front Squat", overheadSquat:"Overhead Squat",
  deadlift:"Deadlift", sumoDeadlift:"Sumo Deadlift",
  bench:"Bench Press", ohp:"Strict Press", pushPress:"Push Press", pushJerk:"Push Jerk", splitJerk:"Split Jerk",
  snatch:"Snatch", powerSnatch:"Power Snatch", hangSnatch:"Hang Snatch",
  clean:"Clean", powerClean:"Power Clean", hangClean:"Hang Clean", cleanAndJerk:"Clean & Jerk",
  thruster:"Thruster", hipThrust:"Hip Thrust", weightedPullup:"Weighted Pull-up (added kg)",
};

export const LIFT_GROUPS = [
  { title:"Squat", lifts:["squat","frontSquat","overheadSquat"] },
  { title:"Deadlift", lifts:["deadlift","sumoDeadlift"] },
  { title:"Press", lifts:["bench","ohp","pushPress","pushJerk","splitJerk"] },
  { title:"Snatch", lifts:["snatch","powerSnatch","hangSnatch"] },
  { title:"Clean", lifts:["clean","powerClean","hangClean","cleanAndJerk"] },
  { title:"Other", lifts:["thruster","hipThrust","weightedPullup"] },
];

export const LIFT_INCREMENT = {
  squat:5, frontSquat:2.5, overheadSquat:2.5, deadlift:5, sumoDeadlift:5,
  bench:2.5, ohp:2.5, pushPress:2.5, pushJerk:2.5, splitJerk:2.5,
  snatch:1, powerSnatch:1, hangSnatch:1,
  clean:2.5, powerClean:2.5, hangClean:2.5, cleanAndJerk:2.5,
  thruster:2.5, hipThrust:5, weightedPullup:2.5,
};

export const DEFAULT_ONE_RMS = Object.keys(LIFT_LABELS).reduce((acc,key)=>{
  acc[key] = key==="squat"?120 : key==="bench"?100 : key==="deadlift"?140 : key==="ohp"?60 : 0;
  return acc;
},{});

export function slugify(name){
  return String(name||"").toLowerCase().replace(/\(.*?\)/g,"")
    .replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"");
}

// ---------- Block library ----------
// See js/engine/sessions.js for how a block becomes week-by-week prescriptions.

export const BLOCKS = {
  frontSquatPause: {
    key:"frontSquatPause", label:"Pause to Peak", type:"barbell", lift:"frontSquat",
    name:"Front Squat", testType:"1rm", rir:{ start:4, end:0.5 },
    volume:{ sets:3, reps:[8,6], rirStart:3, rirEnd:1.5, loadFactor:0.92, style:"Hypertrophy sets - 3s lowering, upright torso" },
    phases:[
      {sets:4, reps:6, loadFactor:0.92, share:2, style:"2s pause in the hole, controlled up"},
      {sets:5, reps:3, share:2, style:"No pause, drive hard out of the bottom"},
      {sets:3, reps:2, share:1, style:"Doubles - end the set if the elbows drop"},
    ],
    test:{sets:1, reps:1, pct:0.95, style:"Build to a max single"},
  },
  benchPaused: {
    key:"benchPaused", label:"Paused Strength to Overload", type:"barbell", lift:"bench",
    name:"Bench Press", testType:"1rm", rir:{ start:4, end:0.5 },
    volume:{ sets:3, reps:[10,8], rirStart:3, rirEnd:1, loadFactor:0.95, style:"Hypertrophy sets - 3s lowering, touch and press" },
    phases:[
      {sets:4, reps:6, loadFactor:0.95, share:2, style:"1s pause on the chest every rep"},
      {sets:5, reps:4, loadFactor:0.93, share:1, style:"2s pause on the chest, stay tight"},
      {sets:4, reps:4, share:1, style:"Touch-and-go, use the overload"},
      {sets:3, reps:2, share:1, style:"Touch-and-go doubles, sharp lockout"},
    ],
    test:{sets:1, reps:1, pct:0.95, style:"Build to a max single"},
  },
  hipThrustDouble: {
    key:"hipThrustDouble", label:"Double Progression", type:"barbell", lift:"hipThrust",
    name:"Hip Thrust", testType:"repMax", testReps:5, rir:{ start:4, end:0.5 },
    phases:[
      {sets:4, reps:12, share:2, style:"2s squeeze at lockout every rep"},
      {sets:4, reps:8, share:2, style:"Full lockout, ribs down"},
      {sets:3, reps:6, share:1, style:"Full lockout, 1s squeeze at the top"},
    ],
    test:{sets:1, reps:5, pct:0.85, style:"Test: heaviest clean set of 5"},
  },
  strictPressVolume: {
    key:"strictPressVolume", label:"Volume Accumulation", type:"barbell", lift:"ohp",
    name:"Strict Press", testType:"1rm", rir:{ start:6.5, end:0.5 },
    phases:[
      {sets:5, reps:8, share:1, style:"Strict - no leg drive, no layback"},
      {sets:5, reps:[6,5], share:2, style:"Strict, brace hard, full lockout"},
      {sets:4, reps:4, share:1, style:"Strict, reset each rep at the shoulder"},
      {sets:3, reps:2, share:1, style:"Doubles - strict, full lockout"},
    ],
    test:{sets:1, reps:1, pct:0.95, style:"Build to a max single"},
  },
  deadliftCluster: {
    key:"deadliftCluster", label:"Cluster Loading", type:"barbell", lift:"deadlift",
    name:"Deadlift", testType:"1rm", rir:{ start:5.5, end:1 },
    phases:[
      {sets:4, reps:5, share:1, style:"Straight sets, dead stop each rep"},
      {sets:5, reps:3, share:1, style:"Cluster sets: each set is 3 singles with 20s rest between reps"},
      {sets:[5,6], reps:2, share:2, style:"Cluster sets: each set is 2 singles with 30s rest between reps"},
      {sets:3, reps:1, share:1, style:"Singles - full reset and brace before each"},
    ],
    test:{sets:1, reps:1, pct:0.95, style:"Build to a max single"},
  },
  // Added-load lift: bodyweight is part of what's lifted, so a percentage of
  // the added-weight max would prescribe nonsense. Load progresses from the
  // last session instead, and only a genuine test single sets the max.
  weightedPullup: {
    key:"weightedPullup", label:"Weighted Progression", type:"barbell", lift:"weightedPullup",
    name:"Weighted Pull-up", testType:"1rm", loadMode:"progression", prFromTestOnly:true,
    volume:{ sets:3, reps:[10,8], rirStart:2, rirEnd:1, style:"Bodyweight for clean reps - add load once every set hits the reps" },
    phases:[
      {sets:4, reps:6, pctStart:0, share:2, style:"Dead hang to chin over bar, every rep clean"},
      {sets:4, reps:4, pctStart:0, share:2, style:"Strict, no kip"},
      {sets:3, reps:3, pctStart:0, share:1, style:"Triples, full range"},
    ],
    test:{sets:1, reps:1, pct:0, style:"Max added weight for one strict rep"},
  },
  // Clean: percentage-based technical progression inside Prilepin's ranges
  // (70-80%: 3-6 reps/set; 80-90%: 2-4; 90%+: 1-2). No reps-in-reserve curve -
  // on a technical lift, failure is a missed catch, not a grind.
  cleanTechnical: {
    key:"cleanTechnical", label:"Technique to Heavy Singles", type:"barbell", lift:"clean",
    name:"Clean", testType:"1rm",
    phases:[
      {sets:5, reps:3, pctStart:0.70, pctEnd:0.75, share:2, style:"Smooth off the floor, fast elbows - catch every rep in a solid front rack"},
      {sets:6, reps:2, pctStart:0.78, pctEnd:0.82, share:2, style:"Doubles - stay over the bar, finish the pull before pulling under"},
      {sets:5, reps:1, pctStart:0.88, pctEnd:0.90, share:1, style:"Singles - only take what you can catch cleanly"},
    ],
    test:{sets:1, reps:1, pct:0.95, style:"Work up in singles to a max clean"},
  },
  // Runs follow the FIRST model: intervals, tempo and a long run, at least a
  // day apart. {I} {T} {E} {G} are filled from your current 10k time.
  runIntervals: {
    key:"runIntervals", label:"VO2max Intervals", type:"run", name:"Interval Run", paceKeys:["I","E"],
    stages:[
      {share:1, prescription:"10 min easy, then 5 x 800m @ {I} with 2 min easy jog, then 10 min easy"},
      {share:1, prescription:"10 min easy, then 6 x 800m @ {I} with 2 min easy jog, then 10 min easy"},
      {share:1, prescription:"10 min easy, then 5 x 1km @ {I} with 2.5 min easy jog, then 10 min easy"},
      {share:1, prescription:"10 min easy, then 6 x 1km @ {I} with 2.5 min easy jog, then 10 min easy"},
      {share:1, prescription:"10 min easy, then 4 x 1.2km @ {I} with 3 min easy jog, then 10 min easy"},
    ],
    taper:"Sharpener: 10 min easy, 4 x 400m @ {I} with full recovery, 10 min easy",
    test:{prescription:"Sharpener: 10 min easy, 4 x 400m @ {I} with full recovery, 10 min easy"},
  },
  runTempo: {
    key:"runTempo", label:"Threshold Tempo", type:"run", name:"Tempo Run", paceKeys:["T","E"],
    stages:[
      {share:1, prescription:"10 min easy, 15 min @ {T}, 10 min easy"},
      {share:1, prescription:"10 min easy, 2 x 10 min @ {T} with 2 min jog, 10 min easy"},
      {share:1, prescription:"10 min easy, 20 min @ {T}, 10 min easy"},
      {share:1, prescription:"10 min easy, 3 x 8 min @ {T} with 2 min jog, 10 min easy"},
      {share:1, prescription:"10 min easy, 25 min @ {T}, 10 min easy"},
    ],
    taper:"Short tempo: 10 min easy, 10 min @ {T}, 10 min easy",
    test:{prescription:"Short tempo: 10 min easy, 10 min @ {T}, 10 min easy"},
  },
  runLong: {
    key:"runLong", label:"Long Run", type:"run", name:"Long Run", paceKeys:["E","T"], testLabel:"10k time trial",
    stages:[
      {share:1, prescription:"50 min @ {E}"},
      {share:1, prescription:"60 min @ {E}"},
      {share:1, prescription:"65 min @ {E}"},
      {share:1, prescription:"70 min: 55 min @ {E}, then the last 15 min @ {T}"},
      {share:1, prescription:"75 min: 55 min @ {E}, then the last 20 min @ {T}"},
    ],
    taper:"30 min @ {E}",
    test:{prescription:"10k time trial: 15 min easy warm-up with 4 strides, then run 10km as fast as you can hold. Goal pace {G}.", km:10},
  },
  hspuSkill: {
    key:"hspuSkill", label:"Gymnastics Skill Progression", type:"skill",
    name:"Handstand Push-up",
    stages:[
      {share:1, prescription:"Wall-facing Handstand Hold 5 x 30-45s + Pike Push-up 4 x 8"},
      {share:1, prescription:"Wall-facing Handstand Hold 5 x 45-60s + Deficit Pike Push-up 4 x 10"},
      {share:1, prescription:"Kick-up to Handstand practice 8 attempts + Negative HSPU 4 x 3"},
      {share:1, prescription:"Strict HSPU singles/doubles with light assistance, 5 sets"},
      {share:1, prescription:"Strict HSPU 4 x 3-5 unbroken, minimal assistance"},
    ],
    test:{prescription:"Test: max unbroken strict Handstand Push-ups"},
  },
};

// ---------- Programs ----------
// A program names its lifts (each running one block) and lays out the week
// as sessions of those lifts. A lift can appear on several days with a
// heavy / medium / light role, which is how high-frequency training spreads
// weekly volume without every session being hard.
//
// syncedTesting: every lift runs one shared cycle and tests in the same week
// (on the program's testDays). Otherwise each lift cycles independently and
// test weeks are staggered so no two land together.

function acc(name, sets, reps, detail, extra){
  return { name, sets, reps, detail, type:"accessory", movement:slugify(name), ...(extra||{}) };
}

export const PROGRAMS = {
  crossfit: {
    key:"crossfit",
    name:"CrossFit / Hyrox",
    blurb:"Six days. One focus lift per weekday on staggered blocks, plus a barbell-cycling conditioning day Saturday.",
    syncedTesting:false,
    lifts:{
      frontSquat:{ block:"frontSquatPause" },
      bench:{ block:"benchPaused" },
      hipThrust:{ block:"hipThrustDouble" },
      ohp:{ block:"strictPressVolume" },
      deadlift:{ block:"deadliftCluster" },
    },
    days:{
      Monday:    { kind:"strength", sessions:[{lift:"frontSquat", role:"heavy"}], accessories:[
                    acc("Straight Leg Deadlift (RDL)",4,8,"Moderate-heavy, control the stretch"),
                    acc("Standing Calf Raise",3,15,"Pause 1s at the top") ]},
      Tuesday:   { kind:"strength", sessions:[{lift:"bench", role:"heavy"}], accessories:[
                    acc("Weighted Pull-up",4,7,"Added load, full hang each rep",{noEstimate:true}) ]},
      Wednesday: { kind:"strength", sessions:[{lift:"hipThrust", role:"heavy"}], accessories:[
                    acc("Single Leg RDL",3,10,"Per leg, light-moderate DB"),
                    acc("Bulgarian Split Squat",3,8,"Per leg") ]},
      Thursday:  { kind:"strength", sessions:[{lift:"ohp", role:"heavy"}], accessories:[
                    acc("DB Row",3,10,"Per side"),
                    acc("Lateral Raise",3,14,"Light, strict") ]},
      Friday:    { kind:"strength", sessions:[{lift:"deadlift", role:"heavy"}], accessories:[
                    acc("Heavy Farmers Carry",4,40,"Heavy, tall posture",{repUnit:"m"}),
                    acc("Hanging Knee Raise",3,14,"No swing",{bodyweight:true}) ]},
      Saturday:  { focus:"Long Barbell Cycling", conditioning:{
                    name:"Barbell Complex Cycling",
                    detail:"Cycle without dropping the bar: 5 Deadlifts, 5 Hang Cleans, 5 Front Squats, 5 Push Press. Rest 90s, repeat for 6-8 rounds",
                    cap:"Log rounds / total time" }},
      Sunday:    { focus:"Rest" },
    },
  },

  powerlifting: {
    key:"powerlifting",
    name:"High-Frequency Powerlifting",
    blurb:"Five days built on the Norwegian frequency research: bench and front squat 4x/week on heavy, medium and light days. Tuesday and Thursday are short, leaving room for a CrossFit session.",
    syncedTesting:true,
    // Test week: maxes in meet order on Wednesday, the two lifts that would
    // be compromised after a deadlift max on Friday.
    testDays:{
      Wednesday:["frontSquat","bench","deadlift","ohp"],
      Friday:["hipThrust","pullup"],
    },
    lifts:{
      frontSquat:{ block:"frontSquatPause" },
      bench:{ block:"benchPaused" },
      deadlift:{ block:"deadliftCluster" },
      ohp:{ block:"strictPressVolume" },
      hipThrust:{ block:"hipThrustDouble" },
      pullup:{ block:"weightedPullup" },
    },
    days:{
      Monday:    { kind:"strength", sessions:[
                    {lift:"frontSquat", role:"heavy"}, {lift:"bench", role:"medium"}, {lift:"ohp", role:"heavy"} ],
                   accessories:[
                    acc("Straight Leg Deadlift (RDL)",3,8,"Moderate, feel the hamstring stretch"),
                    acc("Standing Calf Raise",3,15,"Pause 1s at the bottom stretch"),
                    acc("DB Curl",3,12,"Controlled, full range") ]},
      Tuesday:   { kind:"light", sessions:[
                    {lift:"bench", role:"light"}, {lift:"frontSquat", role:"light"}, {lift:"pullup", role:"medium"} ]},
      Wednesday: { kind:"strength", sessions:[
                    {lift:"bench", role:"heavy"}, {lift:"frontSquat", role:"medium"}, {lift:"hipThrust", role:"heavy"} ],
                   accessories:[
                    acc("Chest-supported Row",3,10,"Squeeze the shoulder blades"),
                    acc("Overhead Triceps Extension",3,12,"Deep stretch at the bottom"),
                    acc("Standing Calf Raise",3,15,"Pause 1s at the bottom stretch") ]},
      Thursday:  { kind:"light", sessions:[
                    {lift:"frontSquat", role:"light"} ]},
      Friday:    { kind:"strength", sessions:[
                    {lift:"deadlift", role:"heavy"}, {lift:"bench", role:"medium"},
                    {lift:"ohp", role:"medium"}, {lift:"pullup", role:"heavy"} ],
                   accessories:[
                    acc("Chest-supported Row",3,10,"Squeeze the shoulder blades"),
                    acc("DB Curl",3,12,"Controlled, full range"),
                    acc("Overhead Triceps Extension",3,12,"Deep stretch at the bottom") ]},
      Saturday:  { focus:"Rest" },
      Sunday:    { focus:"Rest" },
    },
  },
};

// Hybrid Athlete: strength + hypertrophy for clean, front squat, bench,
// deadlift and pull-ups; a 10k goal of 45:00 via three FIRST-style key runs;
// medicine-ball rotational power, anti-rotation and carries for the trunk.
// Lower-body strength and the clean sit on days with no run (explosive
// strength is the one quality concurrent running reliably blunts, mostly
// within the same session), and key runs are at least a day apart.
PROGRAMS.athlete = {
  key:"athlete",
  name:"Hybrid Athlete",
  blurb:"Six days: strength and size on clean, front squat, bench, deadlift and pull-ups, three key runs toward a 45:00 10k, and a lot of rotational and core work. Big, moderate, easy and open days.",
  syncedTesting:true,
  goal10k: 45*60,
  testDays:{
    Wednesday:["clean","frontSquat","deadlift"],
    Thursday:["bench","pullup"],
    Saturday:["longRun"],
  },
  lifts:{
    clean:{ block:"cleanTechnical" },
    frontSquat:{ block:"frontSquatPause" },
    bench:{ block:"benchPaused" },
    deadlift:{ block:"deadliftCluster" },
    pullup:{ block:"weightedPullup" },
    intervalRun:{ block:"runIntervals" },
    tempoRun:{ block:"runTempo" },
    longRun:{ block:"runLong" },
  },
  days:{
    Monday:{ kind:"big", label:"Lower A",
      note:"Clean first while you're fresh, then front squats. No running today.",
      sessions:[ {lift:"clean", role:"heavy"}, {lift:"frontSquat", role:"heavy"} ],
      accessories:[
        acc("Straight Leg Deadlift (RDL)",3,8,"Hips back, feel the hamstring stretch"),
        acc("Bulgarian Split Squat",3,8,"Front foot flat, control the way down",{perSide:true}),
        acc("Ab Wheel Rollout",3,8,"Ribs down - stop before your lower back sags",{bodyweight:true}),
        acc("Med Ball Rotational Throw",3,6,"Explosive: load the back hip and throw through the wall. Weight = ball",{perSide:true,noEstimate:true}) ]},
    Tuesday:{ kind:"big", label:"Upper A + Intervals",
      note:"Run the intervals 3+ hours after lifting if you can. If not, lift first, then run.",
      sessions:[ {lift:"bench", role:"heavy"}, {lift:"pullup", role:"heavy"}, {lift:"intervalRun", role:"run"} ],
      accessories:[
        acc("Chest-supported Row",3,10,"Squeeze the shoulder blades, pause at the top"),
        acc("Incline DB Press",3,10,"Controlled lowering, full stretch"),
        acc("Landmine Rotation",3,8,"Turn from the hips, arms stay long",{perSide:true,noEstimate:true}) ]},
    Wednesday:{ kind:"big", label:"Lower B",
      note:"Fast cleans first, then deadlifts, then front squat volume. No running today.",
      sessions:[ {lift:"clean", role:"medium", note:"Speed work - crisp turnover, catch high and ride it down"},
                 {lift:"deadlift", role:"heavy"}, {lift:"frontSquat", role:"volume"} ],
      accessories:[
        acc("Pallof Press",3,10,"Press out and hold 2s - don't let the cable turn you",{perSide:true,noEstimate:true}),
        acc("Suitcase Carry",3,30,"Heavy, one hand - stay tall, don't lean",{repUnit:"m",perSide:true}),
        acc("Hanging Leg Raise",3,10,"Slow, no swing",{bodyweight:true}) ]},
    Thursday:{ kind:"moderate", label:"Upper B + Tempo",
      note:"Hypertrophy work for the upper body, then a tempo run on fresh legs. Tempo is comfortably hard, not race pace.",
      sessions:[ {lift:"bench", role:"volume"}, {lift:"pullup", role:"volume"}, {lift:"tempoRun", role:"run"} ],
      accessories:[
        acc("Lateral Raise",3,15,"Lead with the elbows, slow lowering"),
        acc("DB Curl",3,12,"Controlled, full range"),
        acc("Overhead Triceps Extension",3,12,"Deep stretch at the bottom"),
        acc("Cable Woodchop",3,10,"Rotate through the torso, hips follow",{perSide:true,noEstimate:true}) ]},
    Friday:{ kind:"easy", label:"Core + Mobility",
      note:"Core and rotation circuit, then 10-15 min of mobility. Optional: a 20-30 min easy jog, or your own easy EMOM if you feel fresh - log it in the WOD section.",
      sessions:[],
      accessories:[
        acc("Med Ball Scoop Toss",3,6,"Hip-driven, explosive. Weight = ball",{perSide:true,noEstimate:true}),
        acc("Dead Bug",3,10,"Lower back pinned to the floor",{perSide:true,bodyweight:true}),
        acc("Side Plank",3,30,"Straight line, don't let the hip drop",{repUnit:"s",perSide:true,bodyweight:true}),
        acc("Back Extension",3,12,"Squeeze the glutes at the top"),
        acc("Standing Calf Raise",3,15,"Full stretch at the bottom - good for running") ]},
    Saturday:{ kind:"moderate", label:"Long Run",
      note:"Easy and conversational. The finish segments in later weeks are at tempo pace.",
      sessions:[ {lift:"longRun", role:"run"} ] },
    Sunday:{ kind:"open", label:"Open Day", focus:"Open day",
      note:"Your call: EMOM, extra cardio, sport, or full rest. Log anything you do in the WOD section. Keep it easy if you want Monday's cleans and squats to go well.",
      sessions:[] },
  },
};

export const DEFAULT_PROGRAM_KEY = "crossfit";
export const MIN_BLOCK_WEEKS = 5, MAX_BLOCK_WEEKS = 10, DEFAULT_BLOCK_WEEKS = 6;
export const ROLE_LABEL = { heavy:"Heavy", medium:"Medium", light:"Light", test:"Test", volume:"Volume", run:"Run" };
export const KIND_LABEL = { big:"Big day", moderate:"Moderate day", easy:"Easy day", open:"Open day", light:"Light day", strength:"Strength day" };

// ---------- Lookups ----------

export function getProgram(key){ return PROGRAMS[key] || PROGRAMS[DEFAULT_PROGRAM_KEY]; }

// Block length in weeks, clamped to the supported range.
export function clampBlockWeeks(n){
  const v = n || DEFAULT_BLOCK_WEEKS;
  return Math.min(MAX_BLOCK_WEEKS, Math.max(MIN_BLOCK_WEEKS, v));
}

// Namespaced, stable ids.
export function exId(programKey, day, slot){ return `${programKey}:${day}:${slot}`; }
export function accId(programKey, day, name){ return `${programKey}:${day}:acc:${slugify(name)}`; }

export function programLiftKeys(prog){ return Object.keys(prog.lifts || {}); }
export function liftBlock(prog, slot){
  const l = prog.lifts && prog.lifts[slot];
  return l ? BLOCKS[l.block] : null;
}
// How many sessions a week a lift appears in this program.
export function liftFrequency(prog, slot){
  return DAY_ORDER.reduce((n,d)=> n + ((prog.days[d] && prog.days[d].sessions) || []).filter(s=>s.lift===slot).length, 0);
}
export function firstDayOf(prog, slot){
  const i = DAY_ORDER.findIndex(d=> ((prog.days[d] && prog.days[d].sessions) || []).some(s=>s.lift===slot));
  return i < 0 ? 99 : i;
}

export function dayConfig(prog, day){ return prog.days[day] || { focus:"Rest" }; }
