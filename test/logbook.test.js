// Logging against the program engine's plan: a card is one part of one
// planned session on one date; logs carry the plan date and no weekday in any
// id; maxes and the block position are folds over the logs, so deleting a
// test brings both back.
process.env.TZ = "Europe/London";

import test from "node:test";
import assert from "node:assert/strict";

const S = await import("../js/store.js");
const G = await import("../js/gen/index.js");
const LB = await import("../js/engine/logbook.js");
const { programDef } = await import("../js/programs.js");
const { NOW, NOW_WEEK_ID, oldData } = await import("./fixtures/old-data.js");

const WEEKDAY = /monday|tuesday|wednesday|thursday|friday|saturday|sunday/i;
const upgradedData = () => S.upgradeV1(oldData(), { now: new Date(NOW) }).data;

function setup(key){
  const data = upgradedData();
  const state = data.programStates[key];
  const settings = data.profile.programs[key];
  const profile = { ...data.profile, activeProgram: key, runGoal: data.profile.runGoal || { distanceM: 10000, timeSec: 2700 } };
  const def = programDef(key);
  const plan = (logs, date) => G.sessionsForDate(state, profile, null, logs, date, {});
  const maxes = (logs, at) => G.trainingMaxes(state, logs, at, { ctxFor: G.tmCtxFor(def) });
  const pos = (logs, at) => G.positionAt(state, logs, at, { settings });
  return { data, state, settings, plan, maxes, pos };
}

// The first planned part on or after `from` that matches `pick`.
function findPart(plan, logs, from, pick, days = 70){
  for(let i = 0; i < days; i++){
    const date = G.addDays(from, i);
    const day = plan(logs, date);
    for(const s of day.sessions) for(const p of s.parts) if(pick(p)) return { day, session: s, part: p };
  }
  return null;
}

const ctxAt = (date, card, h = 18) => ({ now: new Date(`${date}T${String(h).padStart(2, "0")}:00:00`), day: card.day, date });

test("logging then deleting a test restores the max and the block position", () => {
  const { data, plan, maxes, pos } = setup("powerlifting");
  const logs = data.logs;
  const hit = findPart(plan, logs, NOW_WEEK_ID, p => p.kind === "lift" && p.isTest && p.exercise);
  assert.ok(hit, "a lift test is planned within the block");
  const card = LB.cardFor(hit.day, hit.session, hit.part);
  const date = card.planDate;
  const nextWeek = G.addDays(date, 7);
  const tmBefore = maxes(logs, nextWeek);
  const posBefore = pos(logs, nextWeek);
  const old = tmBefore[card.exercise]?.kg ?? 100;

  const patch = LB.logSets({ logs, journal: [] }, card, [{ reps: 1, weight: old + 5 }], ctxAt(date, card));
  const entry = patch.logs[0];
  assert.equal(entry.isTest, true);
  assert.equal(entry.planDate, date);
  assert.equal(entry.programKey, "powerlifting");
  assert.ok(!WEEKDAY.test(entry.id) && !WEEKDAY.test(entry.exerciseId) && !WEEKDAY.test(entry.sessionKey), "no weekday in any id");

  const tmAfter = maxes(patch.logs, nextWeek);
  // A single logged with no RPE reads as the prescribed RPE 9 (audit S2).
  assert.equal(tmAfter[card.exercise].kg, Math.round((old + 5) / G.loadPct(1, 1) * 10) / 10, "the test sets the max");
  assert.equal(tmAfter[card.exercise].source, "test");
  const posAfter = pos(patch.logs, nextWeek);
  assert.equal(posAfter.weekIndex, 0, "the week after the test starts a new block");
  assert.notDeepEqual(posAfter, posBefore);

  const del = LB.deleteLog({ logs: patch.logs, journal: [] }, entry.id);
  assert.deepEqual(del.logs, logs, "only that entry goes");
  assert.deepEqual(maxes(del.logs, nextWeek), tmBefore, "max restored");
  assert.deepEqual(pos(del.logs, nextWeek), posBefore, "block position restored");
});

test("an edited test log moves the max; the plan shows the card as logged", () => {
  const { data, plan, maxes } = setup("powerlifting");
  const hit = findPart(plan, data.logs, NOW_WEEK_ID, p => p.kind === "lift" && p.isTest && p.exercise);
  const card = LB.cardFor(hit.day, hit.session, hit.part);
  const p1 = LB.logSets({ logs: data.logs, journal: [] }, card, [{ reps: 1, weight: 150 }], ctxAt(card.planDate, card));
  const id = p1.logs[0].id;
  assert.equal(LB.logForCard(p1.logs, card).id, id);
  const p2 = LB.updateSetLog({ logs: p1.logs, journal: [] }, id, card, [{ reps: 1, weight: 152.5 }], ctxAt(card.planDate, card, 19));
  assert.equal(p2.logs.length, p1.logs.length);
  assert.equal(maxes(p2.logs, G.addDays(card.planDate, 7))[card.exercise].kg, 159.7, "152.5 x 1 at the prescribed RPE 9");
});

test("logForCard: same slot on another date is a different card; old logs match by weekday in the same week", () => {
  const { data, plan } = setup("hybrid");
  const hit = findPart(plan, data.logs, NOW_WEEK_ID, p => p.kind !== "note" && !p.isTest);
  const card = LB.cardFor(hit.day, hit.session, hit.part);
  assert.equal(card.key, `${card.planDate}|${card.slotId}`);
  assert.ok(!WEEKDAY.test(card.slotId));
  const at = `${card.planDate}T09:00:00.000Z`;
  const other = { id: "o", exerciseId: card.slotId, planDate: G.addDays(card.planDate, 7), date: at, day: card.day };
  const mine = { id: "m", exerciseId: card.slotId, planDate: card.planDate, date: at, day: card.day };
  assert.equal(LB.logForCard([other], card), null);
  assert.equal(LB.logForCard([other, mine], card).id, "m");
  // Logs from before the upgrade have no planDate: same weekday, same training week.
  const legacy = { id: "l", exerciseId: card.slotId, date: at, day: card.day };
  assert.equal(LB.logForCard([legacy], card).id, "l");
  assert.equal(LB.logForCard([{ ...legacy, date: `${G.addDays(card.planDate, -7)}T09:00:00.000Z` }], card), null, "last week's doesn't count");
  assert.equal(LB.logForCard([{ ...legacy, day: card.day === "Monday" ? "Tuesday" : "Monday" }], card), null, "another weekday doesn't count");
});

test("logForCard: a slot planned on two days this week keeps each day's log apart; a moved session still finds its log", () => {
  // Hybrid advanced 7 days plans the easy run on Tuesday and Friday (same slot).
  const slotId = "hybrid:runEasy:run1", weekId = "2027-02-08";
  const card = date => ({ slotId, planDate: date, weekId, day: "x" });
  const tue = { id: "tue", exerciseId: slotId, planDate: "2027-02-09", date: "2027-02-09T08:00:00.000Z" };
  const twice = () => ["2027-02-09", "2027-02-12"];
  assert.equal(LB.logForCard([tue], card("2027-02-09"), { plannedDates: twice }).id, "tue");
  assert.equal(LB.logForCard([tue], card("2027-02-12"), { plannedDates: twice }), null, "Friday's run is still to do");
  // Without plan information (or planned once) the old rule holds: moved after logging.
  assert.equal(LB.logForCard([tue], card("2027-02-12")).id, "tue");
  assert.equal(LB.logForCard([tue], card("2027-02-11"), { plannedDates: () => ["2027-02-11"] }).id, "tue");
  // Tuesday's logged run moved to Wednesday; Friday's still planned: Wednesday has it.
  const moved = () => ["2027-02-10", "2027-02-12"];
  assert.equal(LB.logForCard([tue], card("2027-02-10"), { plannedDates: moved }).id, "tue");
  assert.equal(LB.logForCard([tue], card("2027-02-12"), { plannedDates: moved }), null);
  // Both logged on their own days: each card has its own.
  const fri = { ...tue, id: "fri", planDate: "2027-02-12" };
  assert.equal(LB.logForCard([tue, fri], card("2027-02-12"), { plannedDates: twice }).id, "fri");
});

test("ticked subset: logs only those sets and hitTarget reflects it", () => {
  const card = { slotId: "lp:squat", exercise: "back-squat", name: "Back Squat", kind: "lift", lift: "squat", sets: 4, reps: 5,
    planDate: "2026-12-02", weekId: "2026-11-30", programKey: "powerlifting" };
  const ctx = { now: new Date(2026, 11, 2, 10), day: "Wednesday", date: "2026-12-02" };
  const three = LB.logSets({ logs: [], journal: [] }, card, [1, 2, 3].map(() => ({ reps: 5, weight: 80 })), ctx);
  assert.equal(three.logs[0].sets, 3);
  assert.equal(three.logs[0].hitTarget, false, "3 of 4 sets is not the target");
  const four = LB.logSets({ logs: [], journal: [] }, card, [1, 2, 3, 4].map(() => ({ reps: 5, weight: 80 })), ctx);
  assert.equal(four.logs[0].hitTarget, true);
  assert.equal(LB.logSets({ logs: [], journal: [] }, card, [{ reps: 0, weight: 80 }], ctx), null, "nothing to log");
});

test("a time trial sets the paces; deleting it goes back to the goal", () => {
  const { data, plan } = setup("hybrid");
  const goal = { distanceM: 10000, timeSec: 2700 };
  const card = { slotId: "run:tt", exercise: "run", name: "Time trial", kind: "run", isTest: true, planDate: "2026-12-03", weekId: NOW_WEEK_ID, programKey: "hybrid" };
  const p = LB.logRun({ logs: data.logs, journal: [] }, card, 5, 1200, "", { now: new Date(2026, 11, 3, 8), day: "Thursday", date: "2026-12-03" });
  assert.equal(p.logs[0].testProtocol, "timeTrial");
  const tt = G.latestTimeTrial(p.logs, "2026-12-04");
  assert.equal(G.paces(goal, tt).source, "timeTrial");
  const back = LB.deleteLog({ logs: p.logs }, p.logs[0].id);
  assert.deepEqual(G.paces(goal, G.latestTimeTrial(back.logs, "2026-12-04")), G.paces(goal, G.latestTimeTrial(data.logs, "2026-12-04")));
  assert.ok(plan(back.logs, "2026-12-03"));
});

test("journal notes can be added, edited and deleted", () => {
  const ctx = { now: new Date(2026, 11, 2, 10), day: "Wednesday" };
  let book = { journal: [] };
  book = { ...book, ...LB.addJournal(book, "Felt good", { ...ctx, id: "j1" }) };
  book = { ...book, ...LB.addJournal(book, "Knee tight", { ...ctx, id: "j2" }) };
  const ed = LB.updateJournal(book, "j1", "  Felt great  ", { now: new Date(2026, 11, 2, 11) });
  assert.equal(ed.journal.find(j => j.id === "j1").text, "Felt great");
  assert.ok(ed.journal.find(j => j.id === "j1").editedAt);
  assert.equal(LB.deleteJournal(ed, "j2").journal.length, 1);
  assert.equal(LB.updateJournal(book, "j1", "   ", ctx), null);
});

test("Last time follows what was done: a substitute's log only shows on the swapped card (release QA)", () => {
  const card = { slotId: "hyrox:lowerSleds:cond1", exercise: "sled-push", name: "Sled Push", swapped: null };
  const swappedCard = { ...card, exercise: "unpowered-treadmill-push", name: "Unpowered Treadmill Push", swapped: { from: "sled-push", scope: "program" } };
  const orig = { id: "o", date: "2027-01-01T08:00:00.000Z", type: "conditioning", exerciseId: card.slotId, exercise: "sled-push", exerciseName: "Sled Push", result: "6:10" };
  const sub = { id: "s", date: "2027-01-04T08:00:00.000Z", type: "conditioning", exerciseId: card.slotId, exercise: "unpowered-treadmill-push", exerciseName: "Unpowered Treadmill Push", swappedFrom: "sled-push", result: "9:45" };
  assert.equal(LB.lastLogFor([sub, orig], swappedCard).id, "s");
  assert.equal(LB.lastLogFor([sub, orig], card).id, "o", "switched back: the original's own last result");
  assert.equal(LB.lastLogFor([sub], card), null);
  // Runs log exercise "run" whatever was done; the name tells them apart.
  const run = { slotId: "hybrid:int:run", exercise: "run", name: "Run", swapped: null };
  const tread = { ...run, name: "Treadmill Run", swapped: { from: "run", scope: "program" } };
  const r1 = { id: "r1", date: "2026-12-08T08:00:00.000Z", type: "run", exerciseId: run.slotId, exercise: "run", exerciseName: "Run", result: "8 km" };
  const r2 = { id: "r2", date: "2026-12-15T08:00:00.000Z", type: "run", exerciseId: run.slotId, exercise: "run", exerciseName: "Treadmill Run", swappedFrom: "run", result: "1.7 km" };
  assert.equal(LB.lastLogFor([r2, r1], tread).id, "r2");
  assert.equal(LB.lastLogFor([r2, r1], run).id, "r1");
});
