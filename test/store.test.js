import test from "node:test";
import assert from "node:assert/strict";
import { repairData, createStore, memoryBackend, parseImport, buildExport, summarize, exportFilename,
         createBackups, memoryBackupAdapter, DATA_KEYS, BACKUPS_KEPT, SAFETY_BACKUPS_KEPT, DAY_NOTE_MAX } from "../js/store.js";
import { SCHEMA_VERSION } from "../js/engine/migrations.js";

const D = "2026-12-01T09:00:00.000Z";
const quiet = { warn(){}, error(){}, log(){} };

const validData = () => ({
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
  settings: { programKey: "athlete", blockWeeks: 6, run10k: 2850 },
  profile: { bodyweightKg: 82.5, bodyweightAt: D, sex: "male", trainingHistory: "1to3",
             equipment: ["barbell", "rack", "dumbbell"], gymPreset: "home", runGoal: { distanceM: 10000, timeSec: 2700 } },
  dayNotes: { Monday: "5 min bike\n90/90 hips 2 x 8", Thursday: "Left knee: Spanish squat holds" },
});

// The shape every build before profile and day notes wrote.
const oldFormatData = () => {
  const { profile, dayNotes, ...old } = validData();
  return old;
};

test("valid data passes through unchanged (repair is idempotent)", () => {
  const v = validData();
  const r = repairData(v);
  assert.deepEqual(r.repairs, []);
  assert.deepEqual(r.data, v);
  assert.deepEqual(repairData(r.data).data, r.data);
});

test("missing keys get empty defaults without counting as repairs", () => {
  const r = repairData({});
  assert.deepEqual(r.repairs, []);
  assert.deepEqual(r.data.logs, []);
  assert.deepEqual(r.data.oneRMs, {});
  assert.deepEqual(Object.keys(r.data).sort(), [...DATA_KEYS].sort());
});

test("wrong top-level shapes are reset and reported", () => {
  for(const bad of [null, {}, "abc", 5]){
    const r = repairData({ logs: bad, prs: bad, journal: bad });
    assert.deepEqual(r.data.logs, []); assert.deepEqual(r.data.prs, []); assert.deepEqual(r.data.journal, []);
    assert.equal(r.repairs.length, 3, JSON.stringify(bad));
  }
  const r = repairData({ oneRMs: [], slotState: null, dayWods: [], settings: "x", setTicks: null, profile: 7, dayNotes: null });
  assert.deepEqual(r.data.oneRMs, {}); assert.deepEqual(r.data.slotState, {});
  assert.deepEqual(r.data.dayWods, {}); assert.deepEqual(r.data.settings, {}); assert.deepEqual(r.data.setTicks, {});
  assert.deepEqual(r.data.profile, {}); assert.deepEqual(r.data.dayNotes, {});
  assert.equal(r.changed.size, 7);
});

test("old-format data without profile or day notes loads with empty defaults", () => {
  const r = repairData(oldFormatData());
  assert.deepEqual(r.repairs, []);
  assert.deepEqual(r.data.profile, {});
  assert.deepEqual(r.data.dayNotes, {});
  assert.deepEqual(r.data.logs, validData().logs);
});

test("profile: bad values are cleared, numeric strings converted, unknown fields kept", () => {
  const r = repairData({ profile: { bodyweightKg: "80.5", bodyweightAt: "nope", sex: "other", trainingHistory: 3,
    equipment: ["barbell", 5, "", "barbell", "rack"], gymPreset: "castle", runGoal: { distanceM: "5000", timeSec: "1500" }, futureField: { a: 1 } } });
  assert.deepEqual(r.data.profile, { bodyweightKg: 80.5, bodyweightAt: null, sex: null, trainingHistory: null,
    equipment: ["barbell", "rack"], gymPreset: null, runGoal: { distanceM: 5000, timeSec: 1500 }, futureField: { a: 1 } });
  assert.equal(r.repairs.length, 7);
  assert.deepEqual(repairData(r.data).repairs, [], "repair is idempotent");
  for(const bw of [10, 300, "abc", -1]) assert.equal(repairData({ profile: { bodyweightKg: bw } }).data.profile.bodyweightKg, null, String(bw));
  for(const goal of [{ distanceM: 42195, timeSec: 10800 }, { distanceM: 10000, timeSec: 0 }, { distanceM: 10000 }, "45:00", []])
    assert.equal(repairData({ profile: { runGoal: goal } }).data.profile.runGoal, null, JSON.stringify(goal));
  assert.equal(repairData({ profile: { equipment: "barbell" } }).data.profile.equipment, null);
  assert.deepEqual(repairData({ profile: { equipment: [] } }).data.profile.equipment, [], "an empty gym is kept");
  assert.deepEqual(repairData({ profile: { sex: null, equipment: null, runGoal: null } }).repairs, [], "null means not set");
  assert.deepEqual(repairData({ profile: [] }).data.profile, {});
});

test("day notes: only weekdays, text only, at most 1000 characters", () => {
  const long = "x".repeat(DAY_NOTE_MAX + 50);
  const r = repairData({ dayNotes: { Monday: "warm up", Funday: "x", Tuesday: 42, Wednesday: null, Thursday: { a: 1 }, Friday: long, Saturday: "" } });
  assert.deepEqual(r.data.dayNotes, { Monday: "warm up", Tuesday: "42", Friday: "x".repeat(DAY_NOTE_MAX), Saturday: "" });
  assert.equal(r.repairs.length, 5);
  assert.deepEqual(repairData(r.data).repairs, []);
  assert.deepEqual(repairData({ dayNotes: "notes" }).data.dayNotes, {});
  assert.deepEqual(repairData({ dayNotes: ["a"] }).data.dayNotes, {});
  const lines = "line 1\nline 2\n\nline 4";
  assert.equal(repairData({ dayNotes: { Sunday: lines } }).data.dayNotes.Sunday, lines, "line breaks are kept");
});

test("bad log entries are dropped or fixed", () => {
  const r = repairData({ logs: [
    null, {}, { id: "x", date: "not a date" }, [1],
    { id: 7, date: D, type: "strength", exerciseName: 12, sets: "3", reps: "abc", weight: NaN,
      setDetails: [{ reps: 5, weight: 60 }, null, { reps: "x" }, { reps: "4", weight: "50" }], isTest: 1 },
    { id: "w", date: D, type: "customWod", movements: "pull-ups" },
    { id: "w", date: D, type: "skill", result: "dup id" },
  ]});
  assert.equal(r.data.logs.length, 3);
  const [s, w, dup] = r.data.logs;
  assert.equal(s.id, "7");
  assert.equal(s.exerciseName, "12");
  assert.equal(s.sets, 3);
  assert.equal(s.reps, null);
  assert.equal(s.weight, null);
  assert.deepEqual(s.setDetails, [{ reps: 5, weight: 60 }, { reps: 4, weight: 50 }]);
  assert.equal(s.isTest, true);
  assert.deepEqual(w.movements, []);
  assert.notEqual(dup.id, "w");
  assert.ok(r.repairs.length >= 8);
});

test("settings: blockWeeks 'abc', run10k 'abc', unknown program", () => {
  const r = repairData({ settings: { programKey: "gone", blockWeeks: "abc", run10k: "abc" } });
  assert.deepEqual(r.data.settings, { programKey: "crossfit", blockWeeks: 6, run10k: null });
  assert.equal(r.repairs.length, 3);
  assert.deepEqual(repairData({ settings: { blockWeeks: "7", run10k: "2700" } }).data.settings, { blockWeeks: 7, run10k: 2700 });
  assert.equal(repairData({ settings: { blockWeeks: 40 } }).data.settings.blockWeeks, 10);
});

test("oneRMs: numeric strings converted, junk and out-of-range values dropped", () => {
  const r = repairData({ oneRMs: { squat: "abc", frontSquat: "100", bench: null, deadlift: 99999999999, ohp: -5, clean: 80 } });
  assert.deepEqual(r.data.oneRMs, { frontSquat: 100, clean: 80 });
  assert.equal(r.repairs.length, 5);
});

test("slotState: entries with NaN dates are dropped, optional dates cleared", () => {
  const r = repairData({ slotState: {
    crossfit: { frontSquat: { blockKey: "frontSquatPause" }, bench: { startDate: "garbage" },
                deadlift: { startDate: D, testedWeek: "nope", lastTestLogId: 5 } },
    powerlifting: null,
    Monday: { startDate: "2026-11-08T00:00:00.000Z" },
  }});
  assert.deepEqual(Object.keys(r.data.slotState.crossfit), ["deadlift"]);
  assert.equal(r.data.slotState.crossfit.deadlift.testedWeek, null);
  assert.equal(r.data.slotState.crossfit.deadlift.lastTestLogId, "5");
  assert.ok(!("powerlifting" in r.data.slotState));
  assert.ok(r.data.slotState.Monday);
});

test("prs, journal, dayWods and setTicks with missing fields", () => {
  const r = repairData({
    prs: [{ lift: "squat" }, { lift: "squat", estOneRM: "130", date: D, weight: "x" }, null],
    journal: [{ date: D }, {}, { date: D, text: 42 }],
    dayWods: { Monday: { savedAt: D }, Tuesday: null, Funday: { savedAt: D }, Wednesday: { savedAt: "x", title: "t" } },
    setTicks: { weekStart: null, ticks: null },
  });
  assert.equal(r.data.prs.length, 1);
  assert.equal(r.data.prs[0].estOneRM, 130);
  assert.equal(r.data.prs[0].weight, null);
  assert.ok(r.data.prs[0].id);
  assert.equal(r.data.journal.length, 1);
  assert.equal(r.data.journal[0].text, "42");
  assert.ok(r.data.journal[0].id);
  assert.deepEqual(Object.keys(r.data.dayWods), ["Monday"]);
  assert.equal(r.data.dayWods.Monday.title, "Untitled");
  assert.deepEqual(r.data.dayWods.Monday.movements, []);
  assert.deepEqual(r.data.setTicks, {});
});

test("store.load repairs, writes back only changed keys, and sets schemaVersion", async () => {
  const backend = memoryBackend({
    logs: "[null]", prs: "{}", settings: JSON.stringify({ blockWeeks: "abc" }), journal: "not json",
    oneRMs: JSON.stringify({ squat: 120 }),
  });
  const backups = createBackups(memoryBackupAdapter());
  const store = createStore({ backend, backups, logger: quiet });
  const { data, repairs } = await store.load();
  assert.deepEqual(data.logs, []); assert.deepEqual(data.prs, []); assert.deepEqual(data.journal, []);
  assert.equal(data.settings.blockWeeks, 6);
  assert.ok(repairs.length >= 4);
  assert.equal(backend.map.logs, "[]");
  assert.equal(backend.map.journal, "[]");
  assert.equal(backend.map.oneRMs, JSON.stringify({ squat: 120 }));
  assert.ok(!("slotState" in backend.map), "missing keys are not written");
  assert.equal(backend.map.schemaVersion, String(SCHEMA_VERSION));
  const list = await backups.list();
  assert.equal(list.length, 1);
  assert.equal(list[0].reason, "before-repair");
  const raw = await backups.get(list[0].id);
  assert.deepEqual(raw.data.logs, [null], "the raw values are kept in the pre-repair backup");
});

test("store.set reports failed writes until a later write succeeds", async () => {
  const backend = memoryBackend();
  const store = createStore({ backend, logger: quiet });
  await store.load();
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
});

test("store.retry writes the failed keys again", async () => {
  const backend = memoryBackend();
  const store = createStore({ backend, logger: quiet });
  await store.load();
  assert.ok(store.lastSavedAt instanceof Date, "freshly loaded data counts as saved");
  backend.failWrites = true;
  await store.set("dayNotes", { Monday: "bike" });
  await store.set("profile", { bodyweightKg: 80 });
  assert.equal(store.saveFailing, true);
  assert.equal(store.lastSavedAt, null);
  assert.equal(store.retry(), false, "still failing");
  backend.failWrites = false;
  assert.equal(store.retry(), true);
  assert.equal(store.saveFailing, false);
  assert.equal(backend.map.dayNotes, JSON.stringify({ Monday: "bike" }));
  assert.equal(backend.map.profile, JSON.stringify({ bodyweightKg: 80 }));
});

test("store.load of old-format storage leaves the new keys unwritten", async () => {
  const backend = memoryBackend(Object.fromEntries(Object.entries(oldFormatData()).map(([k, v]) => [k, JSON.stringify(v)])));
  const store = createStore({ backend, logger: quiet });
  const { data, repairs } = await store.load();
  assert.deepEqual(repairs, []);
  assert.deepEqual(data.profile, {});
  assert.deepEqual(data.dayNotes, {});
  assert.ok(!("profile" in backend.map) && !("dayNotes" in backend.map));
});

test("export -> clear -> import round-trips exactly", async () => {
  const backend = memoryBackend(Object.fromEntries(Object.entries(validData()).map(([k, v]) => [k, JSON.stringify(v)])));
  const store = createStore({ backend, logger: quiet });
  await store.load();
  const now = new Date("2026-12-02T12:00:00");
  const { filename, json } = store.exportData(now);
  assert.equal(filename, "ironlog-backup-2026-12-02.json");
  const file = JSON.parse(json);
  assert.equal(file.schemaVersion, SCHEMA_VERSION);
  assert.deepEqual(Object.keys(file.data).sort(), [...DATA_KEYS].sort());

  const fresh = memoryBackend();
  const store2 = createStore({ backend: fresh, logger: quiet });
  await store2.load();
  const parsed = parseImport(json);
  assert.ok(parsed.ok);
  assert.deepEqual(parsed.repairs, []);
  assert.deepEqual(parsed.summary, { logs: 2, prs: 1, journal: 1, from: parsed.summary.from, to: parsed.summary.to });
  await store2.replaceAll(parsed.data);
  assert.equal(store2.exportData(now).json, json);
  for(const k of DATA_KEYS) assert.equal(fresh.map[k], backend.map[k], k);
  assert.deepEqual(JSON.parse(fresh.map.profile), validData().profile);
  assert.deepEqual(JSON.parse(fresh.map.dayNotes), validData().dayNotes);
  assert.equal(parsed.exportedAt, now.toISOString());
});

test("an old-format backup imports, and replaces this phone's profile and notes", async () => {
  const backend = memoryBackend(Object.fromEntries(Object.entries(validData()).map(([k, v]) => [k, JSON.stringify(v)])));
  const store = createStore({ backend, logger: quiet });
  await store.load();
  const parsed = parseImport(JSON.stringify({ app: "iron-log", schemaVersion: 1, exportedAt: D, data: oldFormatData() }));
  assert.ok(parsed.ok);
  assert.deepEqual(parsed.repairs, []);
  await store.replaceAll(parsed.data);
  assert.deepEqual(await store.get("profile"), {});
  assert.deepEqual(await store.get("dayNotes"), {});
  assert.equal((await store.get("logs")).length, 2);
});

test("parseImport rejects bad files with friendly messages", () => {
  assert.match(parseImport("{nope").error, /valid JSON/);
  assert.match(parseImport("null").error, /isn't an Iron Log backup/);
  assert.match(parseImport(JSON.stringify({ app: "other", data: { logs: [] } })).error, /different app/);
  assert.match(parseImport(JSON.stringify({ hello: 1 })).error, /no Iron Log data/);
  assert.match(parseImport(JSON.stringify({ app: "iron-log", schemaVersion: SCHEMA_VERSION + 1, data: { logs: [] } })).error, /newer version/);
  assert.equal(parseImport(JSON.stringify({ app: "iron-log", schemaVersion: SCHEMA_VERSION + 1, data: { logs: [] } })).code, "newer");
  for(const bad of ["{nope", "null", JSON.stringify({ hello: 1 }), JSON.stringify({ app: "other", data: { logs: [] } })])
    assert.equal(parseImport(bad).code, "invalid", bad);
  // A bare object of keys (no wrapper) is accepted.
  assert.ok(parseImport(JSON.stringify({ logs: [], oneRMs: { squat: 100 } })).ok);
});

test("summarize gives counts and the logged date range", () => {
  const s = summarize({ logs: [{ date: "2026-01-05T10:00:00" }, { date: "2026-03-01T10:00:00" }], prs: [{}], journal: [] });
  assert.deepEqual(s, { logs: 2, prs: 1, journal: 0, from: "2026-01-05", to: "2026-03-01" });
  assert.deepEqual(summarize({}), { logs: 0, prs: 0, journal: 0, from: null, to: null });
  assert.equal(exportFilename(new Date(2026, 0, 9, 23, 30)), "ironlog-backup-2026-01-09.json");
  assert.equal(buildExport({ logs: [] }).data.prs.length, 0);
});

test("automatic backups: at most one a day, last 7 kept", async () => {
  const b = createBackups(memoryBackupAdapter());
  const snap = n => ({ schemaVersion: 1, data: { logs: Array.from({ length: n }, (_, i) => ({ date: D, i })) } });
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

test("safety backups are a separate pool: imports never push out daily backups", async () => {
  const b = createBackups(memoryBackupAdapter());
  const snap = { schemaVersion: 1, data: { logs: [] } };
  for(let d = 1; d <= 7; d++) await b.autoDaily(snap, new Date(2026, 11, d, 8));
  for(let i = 0; i < 5; i++) await b.add(snap, i % 2 ? "before-restore" : "before-import", new Date(2026, 11, 7, 10 + i));
  const list = await b.list();
  assert.equal(list.filter(x => x.reason === "auto").length, BACKUPS_KEPT, "all 7 daily backups survive 5 imports/restores");
  const safety = list.filter(x => x.reason !== "auto");
  assert.equal(safety.length, SAFETY_BACKUPS_KEPT);
  assert.deepEqual(safety.map(x => new Date(x.createdAt).getHours()), [14, 13, 12], "the last 3 safety backups are kept");
  await b.autoDaily(snap, new Date(2026, 11, 8, 8));
  const after = await b.list();
  assert.equal(after.filter(x => x.reason === "auto").length, BACKUPS_KEPT);
  assert.equal(after.filter(x => x.reason !== "auto").length, SAFETY_BACKUPS_KEPT, "a new daily backup doesn't prune safety ones");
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
