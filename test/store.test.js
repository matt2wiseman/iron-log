import test from "node:test";
import assert from "node:assert/strict";
import { repairData, repairV1, createStore, memoryBackend, parseImport, buildExport, summarize, exportFilename,
         createBackups, memoryBackupAdapter, DATA_KEYS, STORAGE_KEYS, VERSION_KEY, V1_KEYS, BACKUPS_KEPT, SAFETY_BACKUPS_KEPT,
         DAY_NOTE_MAX, SCHEMA_VERSION } from "../js/store.js";
import { defaultProgramSettings, newProgramState } from "../js/gen/index.js";

const D = "2026-12-01T09:00:00.000Z";
const NOW = new Date("2026-12-02T12:00:00.000Z");
const quiet = { warn(){}, error(){}, log(){} };
const v2Storage = data => ({ ...Object.fromEntries(Object.entries(data).map(([k, v]) => [STORAGE_KEYS[k], JSON.stringify(v)])), [VERSION_KEY]: "2" });

// A valid schema 2 data set (what the store keeps).
const validData = () => ({
  profile: { schema: 2, bodyweightKg: 82.5, bodyweightAt: D, sex: "male", trainingHistory: "1to3",
             equipment: ["barbell", "rack", "dumbbell"], gymPreset: "home", runGoal: { distanceM: 10000, timeSec: 2700 },
             activeProgram: "strength", programs: { strength: defaultProgramSettings("strength", "intermediate", { sex: "male" }) } },
  programStates: { strength: { ...newProgramState("strength", { now: new Date("2026-11-23T09:00:00Z") }),
    events: [{ type: "start", at: "2026-11-23T09:00:00.000Z", weekId: "2026-11-23" },
             { type: "tmSet", at: "2026-11-23T09:00:00.000Z", exercise: "back-squat", kg: 140, source: "onboarding" },
             { type: "setWeek", at: D, weekId: "2026-11-30", weekIndex: 2 }] } },
  logs: [
    { id: "a", schema: 2, date: D, day: "Tuesday", type: "strength", exercise: "back-squat", exerciseId: "strength:sqA:main",
      exerciseName: "Back Squat", programKey: "strength", lift: "squat", weekId: "2026-11-30", planDate: "2026-12-01",
      setDetails: [{ reps: 5, weight: 110 }], sets: 1, reps: 5, weight: 110, hitTarget: true, isTest: false },
    { id: "b", date: D, day: "Tuesday", type: "customWod", title: "Fran", format: "For Time", timeCap: null,
      movements: [{ name: "Thruster", scheme: "21-15-9", load: "42.5" }], rawText: "fran", result: "5:12" },
  ],
  journal: [{ id: "j", date: D, day: "Tuesday", text: "good" }],
  dayWods: { "2026-12-01": { title: "Cindy", format: "AMRAP 20", timeCap: null, movements: [], rawText: "", result: "", savedAt: D, savedToHistory: false } },
  setTicks: { weekId: "2026-11-30", ticks: { "2026-12-01|strength:sqA:main": [true, false] } },
  dayNotes: { Monday: "5 min bike\n90/90 hips 2 x 8", Thursday: "Left knee: Spanish squat holds" },
  legacyPrs: [{ id: "a-pr", logId: "a", date: D, lift: "frontSquat", estOneRM: 96, prevOneRM: 90, weight: 80, reps: 6, estimated: false, label: null }],
  meta: { schema: 2, origin: "new", at: D, setupPending: false },
  archive: null,
});

// What the old app (schema 1) stored.
const v1Data = () => ({
  oneRMs: { squat: 120, frontSquat: 102.5, "db-row": 40 },
  logs: [
    { id: "a", date: D, day: "Monday", type: "strength", exerciseId: "crossfit:Monday:frontSquat", exerciseName: "Front Squat",
      lift: "frontSquat", setDetails: [{ reps: 6, weight: 80 }], sets: 1, reps: 6, weight: 80, hitTarget: false, isTest: false },
    { id: "b", date: D, day: "Monday", type: "customWod", title: "Fran", format: "For Time", timeCap: null,
      movements: [{ name: "Thruster", scheme: "21-15-9", load: "42.5" }], rawText: "fran", result: "5:12" },
  ],
  journal: [{ id: "j", date: D, day: "Monday", text: "good" }],
  prs: [{ id: "a-pr", logId: "a", date: D, lift: "frontSquat", estOneRM: 96, prevOneRM: 90, weight: 80, reps: 6, estimated: false, label: null }],
  slotState: { crossfit: { frontSquat: { blockKey: "frontSquatPause", startDate: "2026-11-29T00:00:00.000Z", lastTestLogId: null } } },
  dayWods: { Monday: { title: "Cindy", format: "AMRAP 20", timeCap: null, movements: [], rawText: "", result: "", savedAt: D, savedToHistory: false } },
  setTicks: { weekStart: "2026-11-29T23:00:00.000Z", ticks: { x: [true, false] } },
  settings: { programKey: "crossfit", blockWeeks: 6, run10k: 2850 },
});

// ---------- Schema 2 repair ----------

test("valid data passes through unchanged (repair is idempotent)", () => {
  const v = validData();
  const r = repairData(v, { now: NOW });
  assert.deepEqual(r.repairs, []);
  assert.deepEqual(r.data, v);
  assert.deepEqual(repairData(r.data, { now: NOW }).data, r.data);
});

test("missing keys get defaults without counting as repairs; the active program always has a plan", () => {
  const r = repairData({}, { now: NOW });
  assert.deepEqual(r.repairs, []);
  assert.deepEqual(r.data.logs, []);
  assert.deepEqual(Object.keys(r.data).sort(), [...DATA_KEYS].sort());
  const key = r.data.profile.activeProgram;
  assert.ok(r.data.profile.programs[key], "settings for the active program");
  assert.equal(r.data.programStates[key].program, key, "a state for the active program");
  assert.equal(r.data.archive, null);
});

test("wrong top-level shapes are reset and reported", () => {
  for(const bad of [null, {}, "abc", 5]){
    const r = repairData({ logs: bad, legacyPrs: bad, journal: bad }, { now: NOW });
    assert.deepEqual(r.data.logs, []); assert.deepEqual(r.data.legacyPrs, []); assert.deepEqual(r.data.journal, []);
    assert.equal(r.repairs.length, 3, JSON.stringify(bad));
  }
  const r = repairData({ programStates: [], dayWods: [], setTicks: null, dayNotes: null, meta: 3, archive: "x" }, { now: NOW });
  assert.deepEqual(r.data.dayWods, {}); assert.deepEqual(r.data.setTicks, {}); assert.deepEqual(r.data.dayNotes, {});
  assert.equal(r.data.archive, null); assert.equal(r.data.meta.schema, 2);
  assert.ok(r.data.programStates[r.data.profile.activeProgram], "the active program's state is rebuilt");
  assert.ok(r.changed.has("programStates") && r.changed.has("meta") && r.changed.has("archive"));
});

test("profile: personal fields repaired as before, program settings checked against the engine", () => {
  const good = defaultProgramSettings("powerlifting", "advanced");
  const r = repairData({ profile: { schema: 2, bodyweightKg: "80.5", sex: "other", futureField: { a: 1 }, activeProgram: "powerlifting",
    programs: { powerlifting: { ...good, blockWeeks: 40, loadSet: "x" }, zumba: {}, hyrox: { tier: "legend", daysPerWeek: 99 } } } }, { now: NOW });
  const p = r.data.profile;
  assert.equal(p.bodyweightKg, 80.5); assert.equal(p.sex, null); assert.deepEqual(p.futureField, { a: 1 });
  assert.equal(p.programs.powerlifting.blockWeeks, 12);
  assert.equal(p.programs.powerlifting.loadSet, "men");
  assert.equal(p.programs.powerlifting.tier, "advanced");
  assert.ok(!("zumba" in p.programs));
  assert.equal(p.programs.hyrox.tier, "beginner", "an impossible week is reset to the program's defaults");
  assert.equal(p.activeProgram, "powerlifting");
  assert.ok(r.data.programStates.powerlifting, "the active program gets a state");
  assert.deepEqual(repairData(r.data, { now: NOW }).repairs, [], "repair is idempotent");
  const unknown = repairData({ profile: { schema: 2, activeProgram: "zumba", programs: {} } }, { now: NOW });
  assert.ok(unknown.repairs.some(m => /activeProgram/.test(m)));
  assert.ok(unknown.data.programStates[unknown.data.profile.activeProgram]);
});

test("program states: bad events, swaps and layouts are dropped", () => {
  const st = { program: "wrong", events: [
      { type: "start", at: D, weekId: "2026-11-30" },
      { type: "tmSet", at: D, exercise: "deadlift", kg: "180" },
      { type: "tmSet", at: D, exercise: "deadlift", kg: 9000 },
      { type: "setWeek", at: D, weekId: "2026-11-30", weekIndex: -1 },
      { type: "start", at: "not a date", weekId: "2026-11-30" },
      { type: "futureThing", at: D }, null, "x"],
    swaps: [{ key: "squat", exercise: "front-squat" }, { key: 1 }], layoutOverrides: { a: [[], [], []], b: [[], [], [], [], [], [], []] } };
  const r = repairData({ programStates: { strength: st, zumba: {} } }, { now: NOW });
  const s = r.data.programStates.strength;
  assert.equal(s.program, "strength");
  assert.deepEqual(s.events.map(e => e.type), ["start", "tmSet", "futureThing"], "unknown event types are kept for newer builds");
  assert.equal(s.events[1].kg, 180);
  assert.equal(s.swaps.length, 1);
  assert.deepEqual(Object.keys(s.layoutOverrides), ["b"]);
  assert.ok(!("zumba" in r.data.programStates));
  assert.deepEqual(repairData(r.data, { now: NOW }).repairs, []);
});

test("logs keep the schema 2 fields; WODs are keyed by date; ticks by training week", () => {
  const r = repairData({
    logs: [{ id: "x", date: D, exercise: 5, planDate: "2026-12-01", cal: "12", isTest: 1 }],
    dayWods: { "2026-12-01": { savedAt: D }, Monday: { savedAt: D } },
    setTicks: { weekStart: D, ticks: {} },
  }, { now: NOW });
  assert.equal(r.data.logs[0].exercise, "5");
  assert.equal(r.data.logs[0].cal, 12);
  assert.equal(r.data.logs[0].isTest, true);
  assert.deepEqual(Object.keys(r.data.dayWods), ["2026-12-01"]);
  assert.deepEqual(r.data.setTicks, {}, "old-style ticks are reset");
});

test("day notes: only weekdays, text only, at most 1000 characters", () => {
  const long = "x".repeat(DAY_NOTE_MAX + 50);
  const r = repairData({ dayNotes: { Monday: "warm up", Funday: "x", Tuesday: 42, Wednesday: null, Thursday: { a: 1 }, Friday: long, Saturday: "" } }, { now: NOW });
  assert.deepEqual(r.data.dayNotes, { Monday: "warm up", Tuesday: "42", Friday: "x".repeat(DAY_NOTE_MAX), Saturday: "" });
  assert.equal(r.repairs.length, 5);
  const lines = "line 1\nline 2\n\nline 4";
  assert.equal(repairData({ dayNotes: { Sunday: lines } }, { now: NOW }).data.dayNotes.Sunday, lines, "line breaks are kept");
});

// ---------- Schema 1 repair (runs before the upgrade) ----------

test("old data: valid values pass through repairV1 unchanged", () => {
  const r = repairV1(v1Data());
  assert.deepEqual(r.repairs, []);
  assert.deepEqual(r.data, { ...v1Data(), profile: {}, dayNotes: {} });
  assert.deepEqual(Object.keys(r.data).sort(), [...V1_KEYS].sort());
});

test("old data: profile values are cleared, numeric strings converted, unknown fields kept", () => {
  const r = repairV1({ profile: { bodyweightKg: "80.5", bodyweightAt: "nope", sex: "other", trainingHistory: 3,
    equipment: ["barbell", 5, "", "barbell", "rack"], gymPreset: "castle", runGoal: { distanceM: "5000", timeSec: "1500" }, futureField: { a: 1 } } });
  assert.deepEqual(r.data.profile, { bodyweightKg: 80.5, bodyweightAt: null, sex: null, trainingHistory: null,
    equipment: ["barbell", "rack"], gymPreset: null, runGoal: { distanceM: 5000, timeSec: 1500 }, futureField: { a: 1 } });
  assert.equal(r.repairs.length, 7);
  for(const goal of [{ distanceM: 42195, timeSec: 10800 }, { distanceM: 10000, timeSec: 0 }, "45:00", []])
    assert.equal(repairV1({ profile: { runGoal: goal } }).data.profile.runGoal, null, JSON.stringify(goal));
  assert.deepEqual(repairV1({ profile: { equipment: [] } }).data.profile.equipment, [], "an empty gym is kept");
});

test("old data: bad log entries are dropped or fixed", () => {
  const r = repairV1({ logs: [
    null, {}, { id: "x", date: "not a date" }, [1],
    { id: 7, date: D, type: "strength", exerciseName: 12, sets: "3", reps: "abc", weight: NaN,
      setDetails: [{ reps: 5, weight: 60 }, null, { reps: "x" }, { reps: "4", weight: "50" }], isTest: 1 },
    { id: "w", date: D, type: "customWod", movements: "pull-ups" },
    { id: "w", date: D, type: "skill", result: "dup id" },
  ]});
  assert.equal(r.data.logs.length, 3);
  const [s, w, dup] = r.data.logs;
  assert.equal(s.id, "7"); assert.equal(s.exerciseName, "12"); assert.equal(s.sets, 3);
  assert.equal(s.reps, null); assert.equal(s.weight, null);
  assert.deepEqual(s.setDetails, [{ reps: 5, weight: 60 }, { reps: 4, weight: 50 }]);
  assert.equal(s.isTest, true);
  assert.deepEqual(w.movements, []);
  assert.notEqual(dup.id, "w");
});

test("old data: settings, maxes, cycles, PRs, WODs and ticks", () => {
  assert.deepEqual(repairV1({ settings: { programKey: "gone", blockWeeks: "abc", run10k: "abc" } }).data.settings, { programKey: "crossfit", blockWeeks: 6, run10k: null });
  assert.equal(repairV1({ settings: { blockWeeks: 40 } }).data.settings.blockWeeks, 10);
  assert.deepEqual(repairV1({ oneRMs: { squat: "abc", frontSquat: "100", bench: null, deadlift: 99999999999, ohp: -5, clean: 80 } }).data.oneRMs, { frontSquat: 100, clean: 80 });
  const ss = repairV1({ slotState: { crossfit: { bench: { startDate: "garbage" }, deadlift: { startDate: D, testedWeek: "nope", lastTestLogId: 5 } },
    powerlifting: null, Monday: { startDate: "2026-11-08T00:00:00.000Z" } } }).data.slotState;
  assert.deepEqual(Object.keys(ss.crossfit), ["deadlift"]);
  assert.equal(ss.crossfit.deadlift.testedWeek, null);
  assert.ok(ss.Monday, "the oldest day-keyed layout is kept for the upgrade");
  const r = repairV1({ prs: [{ lift: "squat" }, { lift: "squat", estOneRM: "130", date: D }], dayWods: { Monday: { savedAt: D }, Funday: { savedAt: D } },
    setTicks: { weekStart: null, ticks: null } });
  assert.equal(r.data.prs.length, 1); assert.equal(r.data.prs[0].estOneRM, 130);
  assert.deepEqual(Object.keys(r.data.dayWods), ["Monday"]);
  assert.deepEqual(r.data.setTicks, {});
});

// ---------- Store ----------

test("store.load repairs schema 2, writes back only changed keys, and backs up first", async () => {
  const good = validData();
  const backend = memoryBackend({ ...v2Storage(good), [STORAGE_KEYS.logs]: "[null]", [STORAGE_KEYS.journal]: "not json" });
  const backups = createBackups(memoryBackupAdapter());
  const store = createStore({ backend, backups, logger: quiet });
  const { data, repairs, schemaVersion } = await store.load({ now: NOW });
  assert.equal(schemaVersion, 2);
  assert.deepEqual(data.logs, []); assert.deepEqual(data.journal, []);
  assert.ok(repairs.length >= 2);
  assert.equal(backend.map[STORAGE_KEYS.logs], "[]");
  assert.equal(backend.map[STORAGE_KEYS.journal], "[]");
  assert.equal(backend.map[STORAGE_KEYS.profile], JSON.stringify(good.profile), "unchanged keys are not rewritten");
  const list = await backups.list();
  assert.deepEqual(list.map(b => b.reason), ["before-repair"]);
  assert.deepEqual((await backups.get(list[0].id)).data.logs, [null], "the raw values are kept in the pre-repair backup");
});

test("a new phone starts with the default program and writes the version last", async () => {
  const order = [];
  const backend = memoryBackend();
  const write = backend.write.bind(backend);
  backend.write = (k, t) => { order.push(k); write(k, t); };
  const store = createStore({ backend, logger: quiet });
  const { data, fresh } = await store.load({ now: NOW });
  assert.equal(fresh, true);
  assert.ok(data.programStates[data.profile.activeProgram]);
  assert.equal(data.meta.setupPending, true, "onboarding still to run");
  assert.equal(order.at(-1), VERSION_KEY);
  assert.deepEqual(order.slice(0, -1), DATA_KEYS.map(k => STORAGE_KEYS[k]));
  assert.ok(Object.keys(backend.map).every(k => k.startsWith("v2:") || k === "archive:v1"));
});

test("store.set reports failed writes until a later write succeeds", async () => {
  const backend = memoryBackend();
  const store = createStore({ backend, logger: quiet });
  await store.load({ now: NOW });
  const events = [];
  store.subscribe(e => events.push(e.type));
  backend.failWrites = true;
  assert.equal(await store.set("logs", [1]), false);
  assert.equal(store.saveFailing, true);
  assert.deepEqual(await store.get("logs"), [1], "the in-memory copy still has the value");
  assert.ok(events.includes("saveError"));
  backend.failWrites = false;
  assert.equal(await store.set("logs", [2]), true);
  assert.equal(store.saveFailing, false);
  assert.ok(events.includes("recovered"));
  await assert.rejects(store.set("oneRMs", {}), /unknown key/, "old keys can't be written");
});

test("store.retry writes the failed keys again", async () => {
  const backend = memoryBackend();
  const store = createStore({ backend, logger: quiet });
  await store.load({ now: NOW });
  assert.ok(store.lastSavedAt instanceof Date, "freshly loaded data counts as saved");
  backend.failWrites = true;
  await store.set("dayNotes", { Monday: "bike" });
  assert.equal(store.saveFailing, true);
  assert.equal(store.lastSavedAt, null);
  assert.equal(store.retry(), false, "still failing");
  backend.failWrites = false;
  assert.equal(store.retry(), true);
  assert.equal(backend.map[STORAGE_KEYS.dayNotes], JSON.stringify({ Monday: "bike" }));
});

test("export -> clear -> import round-trips exactly", async () => {
  const backend = memoryBackend(v2Storage(validData()));
  const store = createStore({ backend, logger: quiet });
  await store.load({ now: NOW });
  const { filename, json } = store.exportData(NOW);
  assert.equal(filename, "ironlog-backup-2026-12-02.json");
  const file = JSON.parse(json);
  assert.equal(file.schemaVersion, SCHEMA_VERSION);
  assert.deepEqual(Object.keys(file.data).sort(), [...DATA_KEYS].sort());

  const fresh = memoryBackend();
  const store2 = createStore({ backend: fresh, logger: quiet });
  await store2.load({ now: NOW });
  const parsed = parseImport(json, { now: NOW });
  assert.ok(parsed.ok);
  assert.equal(parsed.upgraded, false);
  assert.deepEqual(parsed.repairs, []);
  assert.deepEqual(parsed.summary, { logs: 2, prs: 0, journal: 1, from: "2026-12-01", to: "2026-12-01" });
  await store2.replaceAll(parsed.data, { now: NOW });
  assert.equal(store2.exportData(NOW).json, json);
  for(const k of DATA_KEYS) assert.equal(fresh.map[STORAGE_KEYS[k]], backend.map[STORAGE_KEYS[k]], k);
  assert.equal(parsed.exportedAt, NOW.toISOString());
});

test("an old (schema 1) backup is upgraded on import, the same way as old data on the phone", async () => {
  const store = createStore({ backend: memoryBackend(v2Storage(validData())), logger: quiet });
  await store.load({ now: NOW });
  const parsed = parseImport(JSON.stringify({ app: "iron-log", schemaVersion: 1, exportedAt: D, data: v1Data() }), { now: NOW });
  assert.ok(parsed.ok, parsed.error);
  assert.equal(parsed.upgraded, true);
  assert.deepEqual(parsed.repairs, []);
  assert.equal(parsed.data.profile.activeProgram, "crossfitClass");
  assert.equal(parsed.data.meta.origin, "import");
  assert.deepEqual(parsed.data.archive.value, v1Data(), "the old file is archived as it was");
  assert.ok(parsed.data.logs.every(l => l.schema === 2));
  await store.replaceAll(parsed.data, { now: NOW });
  assert.equal((await store.get("logs")).length, 2);
  assert.equal((await store.get("profile")).activeProgram, "crossfitClass");
  // A bare object of old keys (no wrapper) is accepted too.
  assert.ok(parseImport(JSON.stringify({ logs: [], oneRMs: { squat: 100 } }), { now: NOW }).ok);
});

test("parseImport rejects bad files with friendly messages", () => {
  assert.match(parseImport("{nope").error, /valid JSON/);
  assert.match(parseImport("null").error, /isn't an Iron Log backup/);
  assert.match(parseImport(JSON.stringify({ app: "other", data: { logs: [] } })).error, /different app/);
  assert.match(parseImport(JSON.stringify({ hello: 1 })).error, /no Iron Log data/);
  assert.match(parseImport(JSON.stringify({ app: "iron-log", schemaVersion: 2, data: { hello: 1 } })).error, /no Iron Log data/);
  const newer = parseImport(JSON.stringify({ app: "iron-log", schemaVersion: SCHEMA_VERSION + 1, data: { logs: [] } }));
  assert.match(newer.error, /newer version/);
  assert.equal(newer.code, "newer");
  for(const bad of ["{nope", "null", JSON.stringify({ hello: 1 }), JSON.stringify({ app: "other", data: { logs: [] } })])
    assert.equal(parseImport(bad).code, "invalid", bad);
});

test("summarize gives counts and the logged date range, for old and new data", () => {
  const s = summarize({ logs: [{ date: "2026-01-05T10:00:00" }, { date: "2026-03-01T10:00:00" }], prs: [{}], journal: [] });
  assert.deepEqual(s, { logs: 2, prs: 1, journal: 0, from: "2026-01-05", to: "2026-03-01" });
  assert.deepEqual(summarize({}), { logs: 0, prs: 0, journal: 0, from: null, to: null });
  const two = summarize({ logs: [
    { id: "1", date: "2026-01-05T10:00:00", exercise: "deadlift", setDetails: [{ reps: 5, weight: 100 }] },
    { id: "2", date: "2026-01-12T10:00:00", exercise: "deadlift", setDetails: [{ reps: 5, weight: 105 }] }] });
  assert.equal(two.prs, 1, "schema 2 counts records from the logs");
  assert.equal(exportFilename(new Date(2026, 0, 9, 23, 30)), "ironlog-backup-2026-01-09.json");
  assert.deepEqual(buildExport({ logs: [] }).data.legacyPrs, []);
});

// ---------- Backups ----------

test("automatic backups: at most one a day, last 7 kept", async () => {
  const b = createBackups(memoryBackupAdapter());
  const snap = n => ({ schemaVersion: 2, data: { logs: Array.from({ length: n }, (_, i) => ({ date: D, i })) } });
  assert.ok(await b.autoDaily(snap(1), new Date(2026, 11, 1, 8)));
  assert.equal(await b.autoDaily(snap(2), new Date(2026, 11, 1, 20)), null, "second backup the same day is skipped");
  for(let d = 2; d <= 10; d++) await b.autoDaily(snap(d), new Date(2026, 11, d, 8));
  const list = await b.list();
  assert.equal(list.length, BACKUPS_KEPT);
  assert.equal(list[0].day, "2026-12-10");
  assert.equal(list[6].day, "2026-12-04");
  assert.equal(list[0].summary.logs, 10);
  assert.ok(!("data" in list[0]), "list() returns metadata only");
  assert.equal((await b.get(list[0].id)).data.logs.length, 10);
});

test("safety backups are a separate pool, and the pre-upgrade backup is never pruned", async () => {
  const b = createBackups(memoryBackupAdapter());
  const snap = { schemaVersion: 2, data: { logs: [] } };
  await b.add({ schemaVersion: 1, data: { logs: [] } }, "before-upgrade", new Date(2026, 10, 30, 7));
  for(let d = 1; d <= 7; d++) await b.autoDaily(snap, new Date(2026, 11, d, 8));
  for(let i = 0; i < 5; i++) await b.add(snap, i % 2 ? "before-restore" : "before-import", new Date(2026, 11, 7, 10 + i));
  const list = await b.list();
  assert.equal(list.filter(x => x.reason === "auto").length, BACKUPS_KEPT, "all 7 daily backups survive 5 imports/restores");
  const safety = list.filter(x => x.reason === "before-import" || x.reason === "before-restore");
  assert.equal(safety.length, SAFETY_BACKUPS_KEPT);
  assert.deepEqual(safety.map(x => new Date(x.createdAt).getHours()), [14, 13, 12], "the last 3 safety backups are kept");
  assert.equal(list.filter(x => x.reason === "before-upgrade").length, 1, "the old data's backup is kept");
  await b.autoDaily(snap, new Date(2026, 11, 8, 8));
  const after = await b.list();
  assert.equal(after.filter(x => x.reason === "auto").length, BACKUPS_KEPT);
  assert.equal(after.filter(x => x.reason === "before-upgrade").length, 1);
});

test("backups fail silently when storage is unavailable", async () => {
  const broken = { all: async () => { throw new Error("no idb"); }, get: async () => { throw new Error("x"); },
                   put: async () => { throw new Error("x"); }, remove: async () => {} };
  const b = createBackups(broken);
  assert.deepEqual(await b.list(), []);
  assert.equal(await b.add({ data: {} }), null);
  assert.equal(await b.autoDaily({ data: {} }), null);
  assert.equal(await b.get("x"), null);
});

test("reread: a second tab takes the first tab's saves before writing its own (release QA)", async () => {
  const backend = memoryBackend(v2Storage(validData()));
  const a = createStore({ backend, logger: quiet }), b = createStore({ backend, logger: quiet });
  await a.load({ now: NOW }); await b.load({ now: NOW });
  const logA = { ...validData().logs[0], id: "from-a" };
  await a.set("logs", [logA, ...a.snapshot().data.logs]);
  // Tab B hears the "storage" event and re-reads; its next save keeps A's log.
  const fresh = b.reread({ now: NOW });
  assert.ok(fresh.logs.some(l => l.id === "from-a"));
  await b.set("logs", [{ ...validData().logs[0], id: "from-b" }, ...fresh.logs]);
  const stored = JSON.parse(backend.read(STORAGE_KEYS.logs));
  assert.deepEqual(stored.map(l => l.id).slice(0, 2), ["from-b", "from-a"]);
  // Re-reading never writes.
  const before = JSON.stringify(backend.map);
  backend.failWrites = true;
  b.reread({ now: NOW });
  assert.equal(JSON.stringify(backend.map), before);
  assert.equal(b.saveFailing, false);
});
