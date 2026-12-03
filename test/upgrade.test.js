// The first load after the upgrade: the old app's data (test/fixtures/old-data.js)
// becomes schema 2. The person must see the same program, the same week in
// each block and the same maxes; the old keys must stay exactly as they were.
process.env.TZ = "Europe/London";

import test from "node:test";
import assert from "node:assert/strict";

const S = await import("../js/store.js");
const G = await import("../js/gen/index.js");
const { NOW, NOW_WEEK_ID, oldStorage, oldData, OLD_BASELINE } = await import("./fixtures/old-data.js");

const quiet = { warn(){}, error(){}, log(){} };
const now = new Date(NOW);
// The fixture's "ironlog:<key>" map, as the backend sees it (no prefix).
const oldBackend = (opts) => S.memoryBackend(Object.fromEntries(Object.entries(oldStorage(opts)).map(([k, v]) => [k.slice(S.PREFIX.length), v])));
async function upgraded(opts){
  const backend = oldBackend(opts);
  const before = { ...backend.map };
  const writes = [];
  const write = backend.write.bind(backend);
  backend.write = (k, t) => { writes.push(k); write(k, t); };
  const adapter = S.memoryBackupAdapter();
  const put = adapter.put.bind(adapter);
  let keysAtBackup = null;
  adapter.put = async (rec) => { if(rec.reason === "before-upgrade") keysAtBackup = Object.keys(backend.map); return put(rec); };
  const backups = S.createBackups(adapter);
  const store = S.createStore({ backend, backups, logger: quiet });
  const result = await store.load({ now });
  return { backend, before, writes, backups, store, result, keysAtBackup };
}

// Old oneRMs key -> exercise id in the new library.
const NEW_ID = { frontSquat: "front-squat", deadlift: "deadlift", bench: "bench-press", ohp: "strict-press", clean: "clean",
  hipThrust: "hip-thrust", weightedPullup: "weighted-pull-up", "straight-leg-deadlift": "romanian-deadlift", "incline-db-press": "incline-db-press" };
// Old program -> new program, old lift -> crossfitClass lift.
const posOf = (data, key) => G.positionAt(data.programStates[key], data.logs, NOW_WEEK_ID, { settings: data.profile.programs[key] });

test("the old data is upgraded once: schema 2 written, old keys untouched, backup first", async () => {
  const { backend, before, writes, backups, result, keysAtBackup, store } = await upgraded();
  assert.equal(result.upgraded, true);
  assert.deepEqual(result.repairs, [], "the fixture needs no repairs");
  for(const [k, v] of Object.entries(before)) assert.equal(backend.map[k], v, `old key ${k} unchanged`);
  assert.ok(writes.every(k => k.startsWith("v2:") || k === "archive:v1"), `only new keys written: ${writes}`);
  assert.equal(writes.at(-1), S.VERSION_KEY, "the version marker is written last");
  assert.deepEqual(new Set(writes), new Set([...S.DATA_KEYS.map(k => S.STORAGE_KEYS[k]), S.VERSION_KEY]));
  assert.ok(keysAtBackup && keysAtBackup.every(k => k in before), "the safety backup is taken before anything is written");
  const list = await backups.list();
  assert.deepEqual(list.map(b => b.reason), ["before-upgrade"]);
  const rec = await backups.get(list[0].id);
  assert.deepEqual(rec.data, oldData(), "the backup holds the old values");
  assert.equal(store.upgrade.backupId, list[0].id);
  const archive = JSON.parse(backend.map["archive:v1"]);
  assert.equal(archive.key, "ironlog:archive:v1");
  assert.deepEqual(archive.value, oldData(), "the archive holds the old values as stored");
  assert.equal(JSON.parse(backend.map[S.VERSION_KEY]), 2);
  assert.equal(result.data.meta.setupPending, true, "part B's upgrade screen still to show");
});

test("the upgrade keeps the active program and the week in every block", async () => {
  const { result: { data } } = await upgraded();
  assert.equal(OLD_BASELINE.activeProgram, "athlete");
  assert.equal(data.profile.activeProgram, "hybrid");
  for(const k of ["hybrid", "powerlifting", "crossfitClass"]) assert.equal(data.profile.programs[k].blockWeeks, OLD_BASELINE.blockWeeks, k);
  const hy = posOf(data, "hybrid");
  assert.equal(hy.weekIndex + 1, OLD_BASELINE.weekInBlock.athlete);
  assert.equal(hy.weekId, NOW_WEEK_ID);
  const pl = posOf(data, "powerlifting");
  assert.equal(pl.weekIndex + 1, OLD_BASELINE.weekInBlock.powerlifting);
  const cf = posOf(data, "crossfitClass");
  assert.equal(cf.staggered, true);
  for(const [lift, week] of Object.entries(OLD_BASELINE.weekInBlock.crossfit))
    assert.equal(cf.perLift[lift].weekIndex + 1, week, `crossfit ${lift}`);
  assert.equal(cf.perLift.ohp.overdue, true, "the overdue lift is still overdue");
  assert.deepEqual(cf.testLifts.sort(), ["deadlift", "ohp"]);
});

test("the upgrade keeps every max, in every program", async () => {
  const { result: { data } } = await upgraded();
  const D = G.defaultData();
  for(const key of Object.keys(data.programStates)){
    const tms = G.trainingMaxes(data.programStates[key], data.logs, NOW_WEEK_ID, { ctxFor: G.tmCtxFor(D.programs[key]) });
    for(const [old, kg] of Object.entries(OLD_BASELINE.oneRMs)){
      if(old === "squat"){ assert.ok(!tms["back-squat"], "an untouched default max is not carried over"); continue; }
      assert.equal(tms[NEW_ID[old]]?.kg, kg, `${key}: ${old} -> ${NEW_ID[old]}`);
    }
  }
});

test("old log ids no longer name a weekday; logs keep their dates and sets", async () => {
  const { result: { data } } = await upgraded();
  const old = oldData().logs;
  assert.equal(data.logs.length, old.length);
  for(const l of data.logs){
    assert.ok(!/Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|^(mon|tue|wed|thu|fri|sat)-\d$/.test(l.exerciseId || ""), l.exerciseId);
    const o = old.find(x => x.id === l.id);
    assert.equal(l.date, o.date);
    assert.deepEqual(l.setDetails, o.setDetails);
  }
  assert.ok(data.logs.find(l => l.id === "1697100000000").legacy.exerciseId.startsWith("Monday-primary-"), "the old id is kept on the log");
});

test("a second load reads schema 2 and does not upgrade again", async () => {
  const { backend, backups, result } = await upgraded();
  await assert.doesNotReject(async () => {
    const store2 = S.createStore({ backend, backups, logger: quiet });
    const again = await store2.load({ now: new Date("2026-12-04T10:00:00Z") });
    assert.equal(again.upgraded, undefined);
    assert.deepEqual(again.repairs, []);
    assert.deepEqual(again.data.programStates, result.data.programStates);
  });
  assert.equal((await backups.list()).length, 1, "no second backup");
});

test("new logs live in schema 2 only; the old keys still roll back to the old data", async () => {
  const { backend, before, store } = await upgraded();
  const logs = await store.get("logs");
  await store.set("logs", [...logs, { id: "new", schema: 2, date: "2026-12-03T18:00:00.000Z", exercise: "deadlift", setDetails: [{ reps: 3, weight: 150 }] }]);
  const store2 = S.createStore({ backend, logger: quiet });
  const { data } = await store2.load({ now });
  assert.ok(data.logs.some(l => l.id === "new"));
  for(const [k, v] of Object.entries(before)) assert.equal(backend.map[k], v, `old key ${k} unchanged`);
});

test("a failed upgrade changes nothing and keeps the old values for a download", async () => {
  const backend = oldBackend();
  const before = { ...backend.map };
  const backups = S.createBackups(S.memoryBackupAdapter());
  const store = S.createStore({ backend, backups, logger: quiet, upgradeOld: () => { throw new Error("boom"); } });
  await assert.rejects(store.load({ now }), e => e.code === "upgrade-failed");
  assert.deepEqual(backend.map, before);
  assert.equal((await backups.list())[0].reason, "before-upgrade");
  const dl = store.exportOld(now);
  const parsed = S.parseImport(dl.json, { now });
  assert.ok(parsed.ok && parsed.upgraded, "the download is an old backup the app can import later");
});

test("an unreadable old key is left out of the upgrade but kept in the archive", async () => {
  const backend = oldBackend();
  backend.map.journal = "{not json";
  const store = S.createStore({ backend, logger: quiet });
  const { data, repairs } = await store.load({ now });
  assert.ok(repairs.some(m => /journal/.test(m)));
  assert.deepEqual(data.journal, []);
  assert.deepEqual(data.archive.value.journal, { __unparseable: "{not json" });
  assert.equal(backend.map.journal, "{not json", "the old key is still not rewritten");
});

test("the old data with a profile and day notes keeps them", async () => {
  const { result: { data } } = await upgraded({ withProfile: true });
  const old = oldData({ withProfile: true });
  assert.equal(data.profile.bodyweightKg, old.profile.bodyweightKg);
  assert.equal(data.profile.sex, old.profile.sex);
  assert.deepEqual(data.dayNotes, old.dayNotes);
});

test("an exported old backup and the phone's own upgrade agree; export -> clear -> import round-trips", async () => {
  const { store, result } = await upgraded();
  const file = JSON.stringify({ app: "iron-log", schemaVersion: 1, exportedAt: NOW, data: oldData() });
  const imp = S.parseImport(file, { now });
  assert.ok(imp.ok);
  assert.deepEqual(imp.data.programStates, result.data.programStates);
  assert.deepEqual(imp.data.logs, result.data.logs);
  const { json } = store.exportData(now);
  const fresh = S.memoryBackend();
  const store2 = S.createStore({ backend: fresh, logger: quiet });
  await store2.load({ now });
  const parsed = S.parseImport(json, { now });
  assert.ok(parsed.ok && !parsed.upgraded);
  assert.deepEqual(parsed.repairs, []);
  await store2.replaceAll(parsed.data, { now });
  assert.equal(store2.exportData(now).json, json);
  assert.deepEqual(JSON.parse(json).data.archive.value, oldData(), "the export carries the archived old data");
});
