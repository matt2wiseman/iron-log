#!/usr/bin/env node
// Captures golden outputs from the original single-file build (commit e7d271a)
// so the modular engine can be checked against it.
//
//   TZ=UTC node test/golden/capture-old.cjs | gzip -9n > test/golden/old-outputs.json.gz
//
// The old <script> is run in a vm context with a frozen clock and stubbed
// browser globals; nothing here is imported by the app.
"use strict";
const vm = require("node:vm");
const { execSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const OLD_COMMIT = "e7d271a";
const NOW_ISO = "2026-12-02T12:00:00.000Z"; // a Wednesday (TZ=UTC)

function oldSource(){
  const arg = process.argv[2];
  const html = arg ? fs.readFileSync(arg, "utf8")
    : execSync(`git show ${OLD_COMMIT}:index.html`, { cwd: path.join(__dirname, "..", ".."), encoding: "utf8", maxBuffer: 1 << 24 });
  const m = /<script>([\s\S]*)<\/script>/.exec(html);
  if(!m) throw new Error("no inline script found");
  return m[1].replace(/\ninit\(\);\s*$/, "\n");
}

function loadOld(){
  const ctx = vm.createContext({ console });
  vm.runInContext(`
    const __RealDate = Date; let __now = 0;
    globalThis.__setNow = ms => { __now = ms; };
    globalThis.Date = class FakeDate extends __RealDate {
      constructor(...a){ if(a.length === 0) super(__now); else super(...a); }
      static now(){ return __now; }
    };
    globalThis.localStorage = { _m:{}, getItem(k){ return k in this._m ? this._m[k] : null; }, setItem(k,v){ this._m[k] = String(v); } };
    globalThis.document = {
      createElement(){ let t = ""; return {
        set textContent(v){ t = String(v); },
        get innerHTML(){ return t.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/\\u00a0/g,"&nbsp;"); } }; },
      getElementById(){ return null; }, querySelectorAll(){ return []; }, querySelector(){ return null; },
    };
    globalThis.navigator = {};
  `, ctx);
  vm.runInContext(oldSource() + `
    globalThis.__old = { STATE, PROGRAMS, BLOCKS, DAY_ORDER, DEFAULT_ONE_RMS, MS_WEEK };
  `, ctx, { filename: "old-index.js" });
  return ctx;
}

const ctx = loadOld();
const O = new Proxy({}, { get: (_, k) => ctx.__old[k] !== undefined ? ctx.__old[k] : ctx[k] });
const NOW = new Date(NOW_ISO).getTime();
ctx.__setNow(NOW);
const clone = v => JSON.parse(JSON.stringify(v));
const S = O.STATE;

const RMS_SET = {
  defaults: clone(O.DEFAULT_ONE_RMS),
  entered: { ...clone(O.DEFAULT_ONE_RMS), frontSquat:102.5, clean:85, hipThrust:140, weightedPullup:20, bench:97.5 },
};

function anchorWeeksAgo(n){
  return new Date(O.startOfWeekSunday(new Date()).getTime() - n * O.MS_WEEK).toISOString();
}

function slotsAt(prog, week, extra){
  if(prog.syncedTesting) return { __cycle: { startDate: anchorWeeksAgo(week - 1), lastTestLogId: null, ...(extra||{}) } };
  const s = {};
  Object.keys(prog.lifts).forEach(k => { s[k] = { blockKey: prog.lifts[k].block, startDate: anchorWeeksAgo(week - 1), lastTestLogId: null, ...(extra||{}) }; });
  return s;
}

function sessionRecord(ex, rms){
  const rec = O.recommendedWeight(ex, rms, []);
  const r = { ex: clone(ex), rec, line: O.prescriptionLine(ex, rec), rir: O.rirLine(ex) };
  if(ex.type === "run"){
    S.run10k = null; r.pacesNone = O.fillPaces(ex.prescription);
    S.run10k = 2850; r.paces = O.fillPaces(ex.prescription);
    S.run10k = null;
  }
  return r;
}

function dayRecord(day, rms){
  return {
    day,
    sessions: O.buildDaySessions(day).map(ex => sessionRecord(ex, rms)),
    accessories: clone(O.dayAccessories(day)).map(a => a.id),
    conditioning: clone(O.dayConditioning(day)),
  };
}

const out = { meta: { commit: OLD_COMMIT, now: NOW_ISO, tz: "UTC" } };

// 1. Prescription grid: program x block length x week (1..L, L+1 = overdue) x day.
out.grid = [];
for(const pk of Object.keys(O.PROGRAMS)){
  const prog = O.PROGRAMS[pk];
  for(let L = 5; L <= 10; L++){
    for(let w = 1; w <= L + 1; w++){
      S.programKey = pk; S.blockWeeks = L; S.slotState = { [pk]: slotsAt(prog, w) };
      const rmsKey = (w % 2) ? "entered" : "defaults";
      out.grid.push({ program: pk, blockWeeks: L, week: w, rms: rmsKey,
        days: O.DAY_ORDER.map(d => dayRecord(d, RMS_SET[rmsKey])) });
    }
  }
}

// 2. Cycle edge cases: not started yet, and the rest of a week in which a test was logged.
out.edges = [];
for(const pk of Object.keys(O.PROGRAMS)){
  const prog = O.PROGRAMS[pk];
  S.programKey = pk; S.blockWeeks = 6;
  const nextWeek = new Date(O.startOfWeekSunday(new Date()).getTime() + O.MS_WEEK).toISOString();
  const thisWeek = O.startOfWeekSunday(new Date()).toISOString();
  const future = slotsAt(prog, 1); Object.values(future).forEach(s => { s.startDate = nextWeek; });
  const tested = slotsAt(prog, 1); Object.values(tested).forEach(s => { s.startDate = nextWeek; s.testedWeek = thisWeek; });
  for(const [name, slots] of [["future", future], ["justTested", tested]]){
    S.slotState = { [pk]: slots };
    out.edges.push({ program: pk, case: name,
      positions: Object.keys(slots).map(k => [k, O.cyclePosition(prog, k === "__cycle" ? null : k)]),
      days: O.DAY_ORDER.map(d => dayRecord(d, RMS_SET.entered)) });
  }
}

// 3. Fresh-user seeding (the stagger) per program and block length, plus what each day shows.
out.seeding = [];
for(const pk of Object.keys(O.PROGRAMS)){
  for(let L = 5; L <= 10; L++){
    S.programKey = pk; S.blockWeeks = L; S.slotState = {};
    O.seedProgramSlots(pk);
    out.seeding.push({ program: pk, blockWeeks: L, slotState: clone(S.slotState),
      days: O.DAY_ORDER.map(d => dayRecord(d, RMS_SET.defaults)) });
  }
}

// 4. recommendedWeight with history.
const day0 = new Date(NOW - 3 * 86400000).toISOString();
const day1 = new Date(NOW - 10 * 86400000).toISOString();
S.programKey = "athlete"; S.blockWeeks = 6; S.slotState = { athlete: slotsAt(O.PROGRAMS.athlete, 3) };
const athleteEx = O.DAY_ORDER.flatMap(d => O.buildDaySessions(d)).filter(e => e.type === "strength");
S.programKey = "crossfit"; S.slotState = { crossfit: slotsAt(O.PROGRAMS.crossfit, 3) };
const cfEx = O.DAY_ORDER.flatMap(d => O.buildDaySessions(d)).filter(e => e.type === "strength");
const exs = [...athleteEx, ...cfEx];
const histories = {
  none: [],
  pullupHit: [{ id:"a", date:day0, type:"strength", lift:"weightedPullup", reps:6, sets:4, weight:10, hitTarget:true }],
  pullupMiss: [{ id:"a", date:day0, type:"strength", lift:"weightedPullup", reps:6, sets:4, weight:10, hitTarget:false }],
  pullupMoreReps: [{ id:"a", date:day0, type:"strength", lift:"weightedPullup", reps:10, sets:3, weight:7.5, hitTarget:false },
                   { id:"b", date:day1, type:"strength", lift:"weightedPullup", reps:4, sets:4, weight:20, hitTarget:true }],
  sameRxHit: exs.map((e,i) => ({ id:"h"+i, date:day0, exerciseId:e.id, type:"strength", lift:e.lift, reps:e.reps, sets:e.sets, weight:200, hitTarget:true })),
  sameRxMiss: exs.map((e,i) => ({ id:"m"+i, date:day0, exerciseId:e.id, type:"strength", lift:e.lift, reps:e.reps, sets:e.sets, weight:40, hitTarget:false })),
  sameRxLowHit: exs.map((e,i) => ({ id:"l"+i, date:day0, exerciseId:e.id, type:"strength", lift:e.lift, reps:e.reps, sets:e.sets, weight:20, hitTarget:true })),
  otherRx: exs.map((e,i) => ({ id:"o"+i, date:day0, exerciseId:e.id, type:"strength", lift:e.lift, reps:e.reps + 1, sets:e.sets, weight:200, hitTarget:true })),
};
out.recommended = [];
for(const [hk, logs] of Object.entries(histories)){
  for(const [rk, rms] of Object.entries(RMS_SET)){
    out.recommended.push({ history: hk, rms: rk, results: exs.map(e => [e.id, O.recommendedWeight(e, rms, logs)]) });
  }
}
out.recommendedExercises = clone(exs);
out.recommendedHistories = histories;

// 5. Pure helpers.
const timeInputs = ["42:30","1:05:20","42","","abc","4:60","0:59","45:00","1:00:00","12:5","  49:30 ","-1","1.5"];
out.parseTime = timeInputs.map(t => [t, O.parseTime(t)]);
out.fmtTime = [0, 59, 60, 61, 599.6, 2700, 3599, 3600, 3920, 7322].map(s => [s, O.fmtTime(s)]);
out.tenK = [[10, 2700], [5, 1290], [21.0975, 6000], [8, 2200], [3, 720]].map(([km, s]) => [km, s, O.tenKEquivalent(km, s)]);
out.runPaces = [];
for(const pk of Object.keys(O.PROGRAMS)){
  for(const r of [null, 2400, 2700, 2850, 3300]){
    S.programKey = pk; S.run10k = r;
    out.runPaces.push({ program: pk, run10k: r, paces: O.runPaces(),
      text: ["I","T","E","G"].map(k => O.paceText(k, O.runPaces())) });
  }
}
S.run10k = null;
out.distribute = [];
for(const shares of [[1,1,1,1,1],[2,2,1],[2,1,1,1],[1,2,1,1],[1,1,2,1],[2,2,1]]){
  for(let t = 1; t <= 12; t++) out.distribute.push([shares, t, O.distributeWeeks(shares.map(s => ({ share: s })), t)]);
}
out.epley = [[100,1],[100,5],[102.5,3],[60,12],[0,5],[80,0]].map(([w,r]) => [w, r, O.epley1RM(w, r)]);
out.repPct = [1,2,3,5,8,10,12].map(r => [r, O.repPct(r)]);

// 6. Copy text and log formatting.
const thisWeekLog = new Date(NOW - 3600000).toISOString();
const lastWeekLog = new Date(NOW - 8 * 86400000).toISOString();
out.copyLogs = [
  { id:"1", date:thisWeekLog, day:"Wednesday", type:"strength", exerciseName:"Front Squat", lift:"frontSquat", setDetails:[{reps:6,weight:80},{reps:6,weight:80}], sets:2, reps:6, weight:80 },
  { id:"2", date:thisWeekLog, day:"Wednesday", type:"strength", exerciseName:"Weighted Pull-up", lift:"weightedPullup", setDetails:[{reps:6,weight:10},{reps:5,weight:12.5}], sets:2, reps:6, weight:12.5 },
  { id:"3", date:thisWeekLog, day:"Wednesday", type:"accessory", exerciseName:"Hanging Leg Raise", setDetails:[{reps:10,weight:0},{reps:10,weight:0}], sets:2, reps:10, weight:null, result:"2 x 10" },
  { id:"4", date:thisWeekLog, day:"Wednesday", type:"run", exerciseName:"Tempo Run", km:8, sec:2400, result:"8 km in 40:00 (5:00/km)" },
  { id:"5", date:thisWeekLog, day:"Wednesday", type:"conditioning", exerciseName:"Barbell Complex", result:"7 rounds — 24” box · felt “ok”" },
  { id:"6", date:thisWeekLog, day:"Wednesday", type:"customWod", title:"Fran", format:"For Time", movements:[{name:"Thruster",scheme:"21-15-9",load:"42.5"}], result:"5:12" },
  { id:"7", date:lastWeekLog, day:"Wednesday", type:"strength", exerciseName:"Bench Press", sets:3, reps:5, weight:90 },
  { id:"8", date:thisWeekLog, day:"Tuesday", type:"skill", exerciseName:"HSPU", result:"5 x 3" },
  { id:"9", date:thisWeekLog, day:"Wednesday", type:"strength", exerciseName:"Old Style", sets:3, reps:5, weight:0 },
];
out.copyJournal = [
  { id:"j1", date:thisWeekLog, day:"Wednesday", text:"Felt strong — ‘good’ day" },
  { id:"j2", date:lastWeekLog, day:"Wednesday", text:"old" },
];
out.copyWods = {
  none: null,
  parsed: { title:"Cindy", format:"AMRAP 20", timeCap:null, movements:[{name:"Pull-up",scheme:"5"},{name:"Push-up",scheme:"10",load:""},{name:"Air Squat",scheme:"15"}], result:"18 rounds", savedAt: thisWeekLog },
  raw: { title:"Custom WOD", format:null, timeCap:null, movements:[], rawText:"EMOM 10\n 5 burpees \n\n10 KB swings 24kg", result:"", savedAt: thisWeekLog },
  capped: { title:"Grace", format:"For Time", timeCap:"10 min", movements:[{name:"Clean & Jerk",scheme:"30",load:"60"}], result:"3:45", savedAt: thisWeekLog },
  noResult: { title:"Draft", movements:[], savedAt: thisWeekLog },
};
out.copyText = [];
for(const day of O.DAY_ORDER){
  for(const [wk, wod] of Object.entries(out.copyWods)){
    out.copyText.push([day, wk, O.buildDayWhoopText(day, out.copyLogs, out.copyJournal, wod)]);
  }
}
out.logLines = out.copyLogs.map(l => [l.id, O.logLine(l), O.logName(l)]);

// 7. Migrations.
out.migrate = [];
const legacyInputs = [
  { slotState: { Monday:{ startDate:"2026-11-08T00:00:00.000Z", lastTestLogId:null }, Tuesday:{ startDate:"2026-11-15T10:30:00.000Z", lastTestLogId:"x" }, Saturday:{ startDate:"2026-11-15T00:00:00.000Z" } },
    logs: [ { id:"1", date:NOW_ISO, day:"Monday", type:"strength", exerciseId:"Monday-primary-frontsquat", exerciseName:"Front Squat", lift:"frontSquat", sets:4, reps:6, weight:80 },
            { id:"2", date:NOW_ISO, day:"Friday", type:"strength", exerciseId:"Friday-primary-deadlift", exerciseName:"Deadlift", lift:"deadlift", sets:1, reps:1, weight:150, isTest:true },
            { id:"3", date:NOW_ISO, day:"Monday", type:"accessory", exerciseId:"mon-2", exerciseName:"RDL", sets:4, reps:8, weight:60 },
            { id:"4", date:NOW_ISO, day:"Saturday", type:"conditioning", exerciseId:"sat-1", exerciseName:"Barbell Complex Cycling", result:"7 rounds" },
            { id:"5", date:NOW_ISO, day:"Monday", type:"customWod", title:"Fran", movements:[] },
            { id:"6", date:NOW_ISO, day:"Monday", type:"strength", exerciseId:"crossfit:Monday:frontSquat", movement:"front-squat", exerciseName:"Front Squat" } ] },
  { slotState: { crossfit:{ frontSquat:{ blockKey:"frontSquatPause", startDate:"2026-11-01T00:00:00.000Z" } }, Monday:{ startDate:"2026-10-01T00:00:00.000Z" }, Wednesday:{ startDate:"2026-11-22T00:00:00.000Z" } }, logs: [] },
  { slotState: null, logs: null },
  { slotState: { powerlifting:{ __cycle:{ startDate:"2026-11-15T00:00:00.000Z" } } }, logs: [] },
];
legacyInputs.forEach(inp => out.migrate.push({ input: clone(inp), output: clone(O.migrateLegacy(clone(inp.slotState), clone(inp.logs))) }));

out.inflated = [];
const inflInputs = [
  { oneRMs:{ squat:120, deadlift:155, bench:103.33 }, prs:[
    { id:"a-pr", logId:"a", date:"2026-11-01T10:00:00.000Z", lift:"deadlift", weight:150, reps:1, estOneRM:155, prevOneRM:140 },
    { id:"b-pr", logId:"b", date:"2026-11-03T10:00:00.000Z", lift:"bench", weight:100, reps:1, estOneRM:103.5, prevOneRM:100 } ] },
  { oneRMs:{ deadlift:160 }, prs:[ { id:"a-pr", logId:"a", date:"2026-11-01T10:00:00.000Z", lift:"deadlift", weight:150, reps:1, estOneRM:155, prevOneRM:140 } ] },
  { oneRMs:{ deadlift:155 }, prs:[
    { id:"a-pr", logId:"a", date:"2026-11-01T10:00:00.000Z", lift:"deadlift", weight:150, reps:1, estOneRM:155, prevOneRM:140 },
    { id:"c-pr", logId:"c", date:"2026-11-08T10:00:00.000Z", lift:"deadlift", weight:130, reps:5, estOneRM:151.5, prevOneRM:140 } ] },
  { oneRMs:{ "heavy-farmers-carry":300, "med-ball-rotational-throw":12, "db-row":40 }, prs:[
    { id:"f-pr", logId:"f", date:"2026-11-01T10:00:00.000Z", lift:"heavy-farmers-carry", weight:40, reps:40, estOneRM:93.5, prevOneRM:0, estimated:true },
    { id:"d-pr", logId:"d", date:"2026-11-01T10:00:00.000Z", lift:"db-row", weight:30, reps:10, estOneRM:40, prevOneRM:0, estimated:true } ] },
  { oneRMs:{ squat:120 }, prs:[] },
];
inflInputs.forEach(inp => out.inflated.push({ input: clone(inp), output: clone(O.correctInflatedSingles(clone(inp.oneRMs), clone(inp.prs))) }));

// 8. Realignment / collision / delete-restore sequences on the staggered and synced programs.
function rmsReset(){ S.oneRMs = clone(RMS_SET.entered); S.prs = []; S.logs = []; }
out.sequences = [];
function seq(name, pk, L, steps){
  rmsReset(); S.programKey = pk; S.blockWeeks = L; S.slotState = {};
  O.seedProgramSlots(pk);
  const snaps = [{ step:"seed", slotState: clone(S.slotState) }];
  for(const st of steps){
    ctx.__setNow(new Date(st.at).getTime());
    if(st.test){
      const prog = O.PROGRAMS[pk];
      const id = st.id;
      S.logs = [{ id, date: new Date(st.at).toISOString(), isTest: true, programKey: pk, slot: st.test, type:"strength", lift: st.test, weight: 100, reps: 1, sets: 1 }, ...S.logs];
      O.refreshSlotAlignment();
    }
    if(st.del){ O.deleteLog(st.del); }
    if(st.setWeek){ O.setCycleWeek(st.setWeek[0], st.setWeek[1]); }
    if(st.weeks){ O.setBlockWeeks(st.weeks); }
    snaps.push({ step: st, slotState: clone(S.slotState),
      positions: Object.keys(S.slotState[pk] || {}).map(k => [k, O.cyclePosition(O.PROGRAMS[pk], k === "__cycle" ? null : k)]) });
  }
  ctx.__setNow(NOW);
  out.sequences.push({ name, program: pk, blockWeeks: L, snaps });
}
// renderMain is called by setBlockWeeks; make it a no-op in this headless context.
ctx.renderMain = () => {};
seq("crossfit deadlift test then delete", "crossfit", 6, [
  { at:"2026-12-03T18:00:00.000Z", test:"deadlift", id:"t1" },
  { at:"2026-12-04T09:00:00.000Z", del:"t1" },
]);
seq("crossfit two tests same week", "crossfit", 5, [
  { at:"2026-12-03T18:00:00.000Z", test:"deadlift", id:"t1" },
  { at:"2026-12-04T18:00:00.000Z", test:"ohp", id:"t2" },
  { at:"2026-12-05T09:00:00.000Z", del:"t2" },
]);
seq("crossfit late test", "crossfit", 6, [
  { at:"2026-12-23T18:00:00.000Z", test:"frontSquat", id:"t1" },
  { at:"2026-12-30T18:00:00.000Z", test:"bench", id:"t2" },
]);
seq("powerlifting test day and second test day", "powerlifting", 6, [
  { at:"2027-01-06T12:00:00.000Z", test:"frontSquat", id:"t1" },
  { at:"2027-01-08T12:00:00.000Z", test:"hipThrust", id:"t2" },
  { at:"2027-01-09T12:00:00.000Z", del:"t1" },
  { at:"2027-01-09T13:00:00.000Z", del:"t2" },
]);
seq("powerlifting manual week then old test ignored", "powerlifting", 6, [
  { at:"2026-12-03T12:00:00.000Z", test:"bench", id:"t1" },
  { at:"2026-12-10T12:00:00.000Z", setWeek:["__cycle", 4] },
  { at:"2026-12-10T12:05:00.000Z", del:"t1" },
]);
seq("crossfit block length change", "crossfit", 6, [
  { at:"2026-12-02T12:00:00.000Z", weeks:5 },
  { at:"2026-12-02T12:01:00.000Z", weeks:10 },
  { at:"2026-12-09T12:00:00.000Z", setWeek:["bench", 2] },
]);

process.stdout.write(JSON.stringify(out));
