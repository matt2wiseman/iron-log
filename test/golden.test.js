// The modular engine must reproduce the original single-file build. The
// expected values were captured from commit e7d271a by
// test/golden/capture-old.cjs, with the clock frozen on a Wednesday (so the
// Sunday week-boundary fix does not apply) in UTC.
process.env.TZ = "UTC";

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

const G = JSON.parse(gunzipSync(readFileSync(new URL("./golden/old-outputs.json.gz", import.meta.url))).toString());
const { PROGRAMS, DAY_ORDER, DEFAULT_ONE_RMS } = await import("../js/engine/data.js");
const S = await import("../js/engine/sessions.js");
const C = await import("../js/engine/cycle.js");
const DT = await import("../js/engine/dates.js");
const L = await import("../js/engine/loads.js");
const P = await import("../js/engine/paces.js");
const T = await import("../js/engine/copytext.js");
const M = await import("../js/engine/migrations.js");
const LB = await import("../js/engine/logbook.js");
const { prescriptionLine, rirLine } = await import("../js/ui/prescription.js");

const NOW = new Date(G.meta.now);
const clone = v => JSON.parse(JSON.stringify(v));
const RMS = {
  defaults: { ...DEFAULT_ONE_RMS },
  entered: { ...DEFAULT_ONE_RMS, frontSquat:102.5, clean:85, hipThrust:140, weightedPullup:20, bench:97.5 },
};

const anchorWeeksAgo = (n, now = NOW) => DT.addWeeks(DT.weekAnchor(now), -n).toISOString();
function slotsAt(prog, week){
  if(prog.syncedTesting) return { __cycle: { startDate: anchorWeeksAgo(week - 1), lastTestLogId: null } };
  const s = {};
  Object.keys(prog.lifts).forEach(k => { s[k] = { blockKey: prog.lifts[k].block, startDate: anchorWeeksAgo(week - 1), lastTestLogId: null }; });
  return s;
}
function sessionRecord(ex, rms){
  const rec = L.recommendedWeight(ex, rms, []);
  const r = { ex: clone(ex), rec, line: prescriptionLine(ex, rec), rir: rirLine(ex) };
  if(ex.type === "run"){
    r.pacesNone = P.fillPaces(ex.prescription, P.runPaces(null));
    r.paces = P.fillPaces(ex.prescription, P.runPaces(2850, PROGRAMS[ex.programKey].goal10k));
  }
  // JSON round trip, as the capture did (the old app never asked a run for a
  // weight; its NaN was stored as null).
  return clone(r);
}
function dayRecord(prog, day, slots, total, rms){
  return {
    day,
    sessions: S.buildDaySessions(prog, day, slots, total, NOW).map(ex => sessionRecord(ex, rms)),
    accessories: S.dayAccessories(prog, day, slots, total, NOW).map(a => a.id),
    conditioning: clone(S.dayConditioning(prog, day)),
  };
}

test("prescriptions: every program x block length x week x day", () => {
  assert.equal(G.grid.length, 3 * (6+7+8+9+10+11));
  for(const g of G.grid){
    const prog = PROGRAMS[g.program];
    const slots = slotsAt(prog, g.week);
    const days = DAY_ORDER.map(d => dayRecord(prog, d, slots, g.blockWeeks, RMS[g.rms]));
    assert.deepEqual(days, g.days, `${g.program} ${g.blockWeeks}wk week ${g.week}`);
  }
});

test("cycle edge cases: not started yet, and the week a test was logged", () => {
  for(const e of G.edges){
    const prog = PROGRAMS[e.program];
    const next = DT.addWeeks(DT.weekAnchor(NOW), 1).toISOString();
    const thisWeek = DT.weekAnchor(NOW).toISOString();
    const slots = slotsAt(prog, 1);
    Object.values(slots).forEach(s => { s.startDate = next; if(e.case === "justTested") s.testedWeek = thisWeek; });
    const positions = Object.keys(slots).map(k => [k, C.cyclePosition(prog, k === "__cycle" ? null : k, slots, 6, NOW)]);
    assert.deepEqual(positions, e.positions, `${e.program} ${e.case}`);
    assert.deepEqual(DAY_ORDER.map(d => dayRecord(prog, d, slots, 6, RMS.entered)), e.days, `${e.program} ${e.case} days`);
  }
});

test("seeding a fresh program staggers lifts exactly as before", () => {
  for(const s of G.seeding){
    const r = C.seedProgramSlots({}, s.program, s.blockWeeks, NOW);
    assert.deepEqual(r.slotState, s.slotState, `${s.program} ${s.blockWeeks}`);
    const prog = PROGRAMS[s.program];
    assert.deepEqual(DAY_ORDER.map(d => dayRecord(prog, d, r.slotState[s.program], s.blockWeeks, RMS.defaults)), s.days);
  }
});

test("recommendedWeight matches for every history and max set", () => {
  const exs = G.recommendedExercises;
  for(const r of G.recommended){
    const logs = G.recommendedHistories[r.history];
    const got = exs.map(e => [e.id, L.recommendedWeight(e, RMS[r.rms], logs)]);
    assert.deepEqual(got, r.results, `${r.history} / ${r.rms}`);
  }
});

test("time, pace and distribution helpers match", () => {
  for(const [t, v] of G.parseTime) assert.equal(P.parseTime(t), v, `parseTime(${JSON.stringify(t)})`);
  for(const [s, v] of G.fmtTime) assert.equal(P.fmtTime(s), v);
  for(const [km, s, v] of G.tenK) assert.equal(P.tenKEquivalent(km, s), v);
  for(const r of G.runPaces){
    const p = P.runPaces(r.run10k, PROGRAMS[r.program].goal10k);
    assert.deepEqual(p, r.paces);
    assert.deepEqual(["I","T","E","G"].map(k => P.paceText(k, p)), r.text);
  }
  for(const [shares, t, v] of G.distribute) assert.deepEqual(S.distributeWeeks(shares.map(s => ({ share:s })), t), v);
  for(const [w, r, v] of G.epley) assert.equal(L.epley1RM(w, r), v);
  for(const [r, v] of G.repPct) assert.equal(L.repPct(r), v);
});

test("copy text (ASCII mode) and log lines match", () => {
  for(const [day, wk, text] of G.copyText){
    assert.equal(T.buildDayCopyText(day, G.copyLogs, G.copyJournal, G.copyWods[wk], { now: NOW, ascii: true }), text, `${day} ${wk}`);
  }
  for(const [id, line, name] of G.logLines){
    const l = G.copyLogs.find(x => x.id === id);
    assert.equal(T.logLine(l), line);
    assert.equal(T.logName(l), name);
  }
});

test("migrations match", () => {
  for(const m of G.migrate) assert.deepEqual(clone(M.migrateLegacy(clone(m.input.slotState), clone(m.input.logs))), m.output);
  for(const m of G.inflated) assert.deepEqual(clone(M.correctInflatedSingles(clone(m.input.oneRMs), clone(m.input.prs))), m.output);
});

test("realign / delete-restore / manual week / block length sequences match", () => {
  for(const s of G.sequences){
    const prog = PROGRAMS[s.program];
    let total = s.blockWeeks;
    let book = { logs: [], oneRMs: clone(RMS.entered), prs: [], slotState: {}, run10k: null, journal: [] };
    book.slotState = C.seedProgramSlots({}, s.program, total, NOW).slotState;
    assert.deepEqual(book.slotState, s.snaps[0].slotState, `${s.name}: seed`);
    for(const snap of s.snaps.slice(1)){
      const st = snap.step, now = new Date(st.at);
      const ctx = { day: "Monday", now, prog, total };
      if(st.test){
        const logs = [{ id: st.id, date: now.toISOString(), isTest: true, programKey: s.program, slot: st.test, type:"strength", lift: st.test, weight: 100, reps: 1, sets: 1 }, ...book.logs];
        book = { ...book, logs, ...LB.realignPatch(book.slotState, logs, ctx) };
      }
      if(st.del) book = { ...book, ...LB.deleteLog(book, st.del, ctx) };
      if(st.setWeek) book.slotState = C.setCycleWeek(book.slotState, book.logs, prog, st.setWeek[0], st.setWeek[1], total, now) || book.slotState;
      if(st.weeks){ total = st.weeks; book.slotState = C.respaceSlots(book.slotState, prog, total, now); }
      assert.deepEqual(book.slotState, snap.slotState, `${s.name}: ${JSON.stringify(st)}`);
      const positions = Object.keys(book.slotState[s.program] || {}).map(k => [k, C.cyclePosition(prog, k === "__cycle" ? null : k, book.slotState[s.program], total, now)]);
      assert.deepEqual(positions, snap.positions, `${s.name}: positions after ${JSON.stringify(st)}`);
    }
  }
});
