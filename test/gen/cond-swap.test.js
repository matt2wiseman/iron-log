// Swapping a movement inside a conditioning or run part (ux §4.3; the
// owner: "substitute exercises for similar ones ... for ALL exercises").
import test from "node:test";
import assert from "node:assert/strict";

const G = await import("../../js/gen/index.js");
const D = G.defaultData();
const LIB = D.library;
const HYROX = ["run", "ski-erg", "sled-push", "sled-pull", "burpee-broad-jump", "row-erg", "farmers-carry", "sandbag-lunge", "wall-ball"];

test("amounts convert so the work stays about the same", () => {
  const c = (a, b, n, unit) => G.convertAmount(a, b, { n, unit });
  assert.deepEqual(c("ski-erg", "row-erg", 500, "m"), { n: 500, unit: "m" });
  assert.deepEqual(c("run", "row-erg", 1000, "m"), { n: 1250, unit: "m" });
  assert.deepEqual(c("run", "bike-erg", 1000, "m"), { n: 2500, unit: "m" });
  assert.deepEqual(c("row-erg", "run", 500, "m"), { n: 400, unit: "m" });
  assert.deepEqual(c("ski-erg", "air-bike", 500, "m"), { n: 20, unit: "cal" });
  assert.deepEqual(c("row-erg", "air-bike", 15, "cal"), { n: 12, unit: "cal" });
  assert.deepEqual(c("burpee-broad-jump", "burpee", 20, "m"), { n: 10, unit: "reps" });
  assert.deepEqual(c("sled-pull", "seated-cable-row", 50, "m"), { n: 15, unit: "reps" });
  assert.deepEqual(c("wall-ball", "thruster", 25, "reps"), { n: 25, unit: "reps" });
  assert.deepEqual(c("sled-push", "hill-sprint", 50, "m"), { n: 50, unit: "m" });
  assert.deepEqual(c("farmers-carry", "trap-bar-carry", 200, "m"), { n: 200, unit: "m" });
  assert.deepEqual(c("row-erg", "bike-erg", 10, "min"), { n: 10, unit: "min" });
  // No fair match: the text says "same time".
  assert.equal(c("burpee", "air-bike", 10, "reps"), null);
  assert.equal(c("ski-erg", "band-ski-pull", 500, "m"), null);
});

test("a movement is rewritten in place; the rest of the text stays", () => {
  const t = "4 rounds, 90 s rest: 1 km @ 5:04/km + 500 m SkiErg + 25 Wall Balls @ 6kg";
  const mv = (id) => G.findMovements(t, HYROX, LIB).find((m) => m.id === id);
  assert.deepEqual(G.findMovements(t, HYROX, LIB).map((m) => m.id), ["run", "ski-erg", "wall-ball"]);
  assert.equal(G.rewriteMovement(t, mv("ski-erg"), "air-bike", LIB), "4 rounds, 90 s rest: 1 km @ 5:04/km + 20 cal Air Bike + 25 Wall Balls @ 6kg");
  assert.equal(G.rewriteMovement(t, mv("run"), "row-erg", LIB), "4 rounds, 90 s rest: 1250 m Rowing Erg at the same effort + 500 m SkiErg + 25 Wall Balls @ 6kg");
  assert.equal(G.rewriteMovement(t, mv("wall-ball"), "db-thruster", LIB), "4 rounds, 90 s rest: 1 km @ 5:04/km + 500 m SkiErg + 25 Dumbbell Thrusters");
  assert.equal(G.rewriteMovement(t, mv("ski-erg"), "band-ski-pull", LIB), "4 rounds, 90 s rest: 1 km @ 5:04/km + Band Ski Pull (same time) + 25 Wall Balls @ 6kg");
  const b = "4 rounds, 60 s rest: 1 km @ 5:04/km + 50 m Sled Push @ 152kg + 20 m Burpee Broad Jumps";
  const bbj = G.findMovements(b, HYROX, LIB).find((m) => m.id === "burpee-broad-jump");
  assert.match(G.rewriteMovement(b, bbj, "burpee", LIB), /\+ 10 Burpees \+ 10 Broad Jumps$/);
  // A lower-case run and a quantity after the name are found too.
  assert.ok(G.findMovements("500 m run @ 5:04/km + 250 m Row", HYROX, LIB).some((m) => m.id === "run" && m.qty.n === 500));
  assert.equal(G.findMovements("(Row 1000 m, Farmers 200 m)", HYROX, LIB).find((m) => m.id === "row-erg").qty.n, 1000);
});

test("a one-station part loses the station's load, lane split and cue", () => {
  const st = (id) => ({ id, whole: true, station: true });
  assert.equal(G.rewriteMovement("4 x 50 m Sled Push (4 x 12.5 m) @ 120kg, rest 90 s - low hips, short fast steps", st("sled-push"), "plate-push", LIB),
    "4 x 50 m Plate / Towel Push, rest 90 s");
  assert.equal(G.rewriteMovement("4 x 50 m Sled Pull (4 x 12.5 m) @ 80kg, rest 90 s - sit back", st("sled-pull"), "seated-cable-row", LIB),
    "4 x 15 Seated Cable Rows, rest 90 s");
  // Not named in the text: the first distance is the station's.
  assert.equal(G.rewriteMovement("4 x 50 m, 60 s rest with 2 x 32kg", st("farmers-carry"), "trap-bar-carry", LIB), "4 x 50 m Trap-Bar Carry, 60 s rest");
  // The same implement keeps its load.
  assert.equal(G.rewriteMovement("4 x 50 m, 60 s rest with 2 x 32kg", st("farmers-carry"), "kb-farmers-carry", LIB),
    "4 x 50 m Kettlebell Farmers Carry, 60 s rest with 2 x 32kg");
  assert.equal(G.rewriteMovement("4 x 25 Wall Balls, 45 s rest @ 6kg to 3 m", st("wall-ball"), "medicine-ball-thruster", LIB),
    "4 x 25 Medicine Ball Thrusters, 45 s rest @ 6kg");
  // A whole run: times stay, paces become efforts, no "easy easy".
  const run = { id: "run", whole: true };
  assert.equal(G.rewriteMovement("12 min easy, then 5 x 5 min @ 4:37/km with 90 s easy jog, then 8 min easy", run, "bike-erg", LIB),
    "BikeErg: 12 min easy, then 5 x 5 min at the same effort with 90 s easy recovery, then 8 min easy");
});

// A Hyrox intermediate, 5 days, started on Monday 30 Nov 2026.
function hyrox(swaps = []) {
  const s = { ...G.defaultProgramSettings("hyrox", "intermediate"), daysPerWeek: 5 };
  s.preferredWeekdays = G.defaultLayout("hyrox", "intermediate", 5, null).layout.map((x, i) => (x.length ? i : -1)).filter((i) => i >= 0);
  const profile = { ...G.defaultProfile(), bodyweightKg: 80, sex: "male", activeProgram: "hyrox", programs: { hyrox: s } };
  const state = { program: "hyrox", events: [{ type: "start", at: "2026-11-30T09:00:00.000Z", weekId: "2026-11-30" }], swaps, layoutOverrides: {} };
  return { state, profile };
}
const raw = (key, sessionKey, partId) => D.programs[key].sessions[sessionKey].parts.find((p) => p.id === partId);
function findPart({ state, profile }, pred, days = 14) {
  for (let d = 0; d < days; d++) {
    const date = G.addDays("2026-11-30", d);
    for (const x of G.sessionsForDate(state, profile, null, [], date).sessions)
      for (const p of x.parts) if (pred(p, raw(state.program, x.sessionKey, p.partId) || {})) return { date, x, p };
  }
  return null;
}

test("swaps in force rewrite the part; its slot (and so its logs) stay", () => {
  const base = hyrox();
  const wb = findPart(base, (p, r) => r.template === "hyxWallBalls");
  assert.ok(wb, "a wall-ball station part in the first two weeks");
  assert.ok(!wb.p.swapped);
  assert.deepEqual(wb.p.prescription.movements.map((m) => m.id), ["wall-ball"]);
  const rec = (scope, extra = {}) => ({ id: `sw-${scope}`, scope, from: "wall-ball", exercise: "db-thruster", origin: "user", at: "2026-11-30T08:00:00.000Z",
    key: scope === "program" ? G.condSwapKey("wall-ball") : G.condSwapKey("wall-ball", scope, wb.x.sessionKey, wb.p.partId), ...extra });
  const at = (swaps, date = wb.date) =>
    G.sessionsForDate({ ...base.state, swaps }, base.profile, null, [], date).sessions.flatMap((x) => x.parts).find((p) => p.slotId === wb.p.slotId);

  const everywhere = at([rec("program")]);
  assert.equal(everywhere.slotId, wb.p.slotId, "same slot: logs still match the card");
  assert.equal(everywhere.exercise, "db-thruster");
  assert.equal(everywhere.name, "Dumbbell Thruster");
  assert.match(everywhere.prescription.text, /Dumbbell Thrusters/);
  assert.doesNotMatch(everywhere.prescription.text, /Wall Ball|6kg/);
  assert.deepEqual({ from: everywhere.swapped.from, scope: everywhere.swapped.scope }, { from: "wall-ball", scope: "program" });
  assert.equal(everywhere.prescription.movements[0].to, "db-thruster");

  // Today only: that date, not a week later.
  const today = [rec("today", { sessionKey: wb.x.sessionKey, date: wb.date })];
  assert.equal(at(today).exercise, "db-thruster");
  assert.equal(at(today, G.addDays(wb.date, 7)).exercise, "wall-ball");
  // One weekday's session only: the same session a week later too.
  const session = [rec("session", { sessionKey: wb.x.sessionKey })];
  assert.equal(at(session, G.addDays(wb.date, 7)).exercise, "db-thruster");
  // Today beats Everywhere.
  assert.equal(at([rec("program"), { ...rec("today", { sessionKey: wb.x.sessionKey, date: wb.date }), id: "sw-t2", exercise: "air-squat" }]).exercise, "air-squat");
});

test("every place a swapped movement appears changes, and only that movement", () => {
  const base = hyrox();
  const cp = findPart(base, (p, r) => r.template === "hyxCompromised", 28);
  assert.ok(cp);
  const ids = cp.p.prescription.movements.map((m) => m.id);
  assert.ok(ids.includes("run"));
  const swaps = [{ id: "sw-run", scope: "program", key: G.condSwapKey("run"), from: "run", exercise: "row-erg", origin: "user", at: "2026-11-30T08:00:00.000Z" }];
  const p = G.sessionsForDate({ ...base.state, swaps }, base.profile, null, [], cp.date).sessions.flatMap((x) => x.parts).find((q) => q.slotId === cp.p.slotId);
  assert.doesNotMatch(p.prescription.text, /\d:\d\d\/km/, p.prescription.text);
  assert.match(p.prescription.text, /Rowing Erg at the same effort/);
  for (const id of ids.filter((x) => x !== "run")) {
    const name = cp.p.prescription.movements.find((m) => m.id === id).name;
    assert.ok(p.prescription.text.includes(name) || p.prescription.text.includes(name.split(" ")[0]), `${id} untouched`);
  }
});

test("a run part becomes the chosen machine at the same effort", () => {
  const base = hyrox();
  const run = findPart(base, (p, r) => r.template === "hyxLongRun");
  const swaps = [{ id: "sw-b", scope: "program", key: G.condSwapKey("run"), from: "run", exercise: "bike-erg", origin: "user", at: "2026-11-30T08:00:00.000Z" }];
  const p = G.sessionsForDate({ ...base.state, swaps }, base.profile, null, [], run.date).sessions.flatMap((x) => x.parts).find((q) => q.slotId === run.p.slotId);
  assert.equal(p.name, "BikeErg");
  // Without a run goal there are no paces, so the effort is named.
  assert.match(p.prescription.text, /^BikeErg: \d+ min at (the same|easy) effort$/);
});

test("tests are not swappable; nothing to swap gives no movements", () => {
  const part = { kind: "conditioning", template: "hyxWallBalls" };
  assert.deepEqual(G.partMovements(part, { text: "100 Wall Balls for time", isTest: true }, { program: D.programs.hyrox, library: LIB }), []);
  assert.deepEqual(G.partMovements({ kind: "run", isTest: true }, { text: "10 km time trial" }, { program: D.programs.hybrid, library: LIB }), []);
  assert.deepEqual(G.partMovements({ kind: "conditioning", template: "hyxSim" }, { text: "Half simulation at race volume and loads." }, { program: D.programs.hyrox, library: LIB }), []);
});

test("a Hyrox station lists its alternatives in order, with what each needs", () => {
  const { station, rows } = G.movementCandidates("sled-push", { program: "hyrox", gym: ["band"], qty: { n: 50, unit: "m" } });
  assert.equal(station.station, "Sled Push");
  assert.deepEqual(rows.map((r) => r.id), ["treadmill-sled-push", "plate-push", "hill-sprint", "walking-lunge", "bodyweight-lunge"]);
  assert.deepEqual(rows.find((r) => r.id === "plate-push").missing, ["plate", "turf"]);
  assert.equal(rows.find((r) => r.id === "bodyweight-lunge").noEquipment, true);
  assert.equal(rows[0].amountText, "50 m");
  // The plan's dumbbell farmers carry offers the race's kettlebell one first.
  assert.equal(G.movementCandidates("farmers-carry", { program: "hyrox" }).rows[0].id, "kb-farmers-carry");
  // Elsewhere: the library's substitutions.
  const cf = G.movementCandidates("row-erg", { program: "crossfit", qty: { n: 12, unit: "cal" } }).rows;
  assert.deepEqual(cf.map((r) => r.id), LIB.substitutions["row-erg"].map((s) => s.id));
  assert.equal(cf.find((r) => r.id === "air-bike").amountText, "10 cal");
  assert.equal(G.raceStandard("sled-push", "menOpen"), "50 m at 152 kg");
  assert.equal(G.raceStandard("farmers-carry", "womenOpen"), "200 m at 2 x 16 kg");
  assert.equal(G.raceStandard("thruster"), null);
});
