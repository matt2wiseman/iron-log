# Programming audit: the program engine (`js/gen`)

Read-only audit of the numbers the app prescribes: percentages, RIR, rounding, progression, block shape (4 to 12 weeks), level and day-count scaling. No app code was changed.

## How this was tested

- Engine at commit `ba2d259`. The prescription code (`prescribe.js`, `position.js`, `tm.js`, `loadtable.js`, program data) has not changed since `36f7f78`; later commits only touch swaps.
- Everything was generated through the public API in `js/gen/index.js` (`defaultProgramSettings`, `newProgramState`, `sessionsForDate`, `planText`, `trainingMaxes`, `applyPlanChange`, `startingMax`).
- Coverage: all 6 programs x every level x every allowed day count (77 combinations) x block lengths 4, 5, 6, 8, 10 and 12 = 462 blocks. Each block was walked to the first week of the next block, with tests logged as prescribed. Some runs also logged every set as prescribed.
- Lifters: male 85 kg (squat 160, bench 115, deadlift 200, press 70), female 65 kg (100 / 60 / 125 / 42), and a lifter with no maxes.
- Hyrox with a race 6 and 10 weeks out. Hybrid with 5k, 10k and half-marathon goals and a 45:00 10k time trial.
- Sample blocks (intermediate, 4 days, 8 weeks, plus week 1 of the next block): `docs/qa/samples/<program>.txt`.
- Sources: `docs/spec/engine.md` (D1-D40), `docs/research/strength-hypertrophy.md`, `crossfit-hyrox.md`, `hybrid-running.md`.

## Summary verdict

The skeleton is right. Week layouts (where W, D, T and X weeks fall) match the research tables for every program, level and length. Race layouts for Hyrox are right. VDOT paces are right. No NaN, `undefined` or empty text appears anywhere in 462 blocks.

The numbers inside the skeleton have real bugs. In order of harm:

1. **Beginners are given volume-day loads they cannot lift.** The beginner volume day copies the heavy day's weight. A 65 kg woman with a 100 kg squat is given 3 x 6 @ 95 kg in week 4.
2. **A typo in a test sets the max with no check.** Logging 1500 instead of 150 gives "4 x 6 @ 1215kg" next block.
3. **Hyrox wall balls use the wrong ball** (10 kg for men's Open instead of 6, 6 kg for women instead of 4), and **the day before the race has deadlifts**.
4. **Beginner linear progression stops for good on squat and deadlift** after the first missed session, because +2.5 kg is rounded back down to the 5 kg step.
5. **The taper does nothing** for advanced and elite powerlifting and strength. The taper week is a copy of the hardest week.
6. **Hybrid running ignores the goal.** 5k, 10k and half-marathon plans are identical, and the beginner long run stays at 30 minutes for the whole block.

| Program | Verdict | Worst problems |
|---|---|---|
| Powerlifting | Block shape good. Beginner: not safe as is. Intermediate: usable. Advanced/elite: no real peak. | S1, P2, P3, P4, P5, P1, M5 |
| Strength (SH) | Same as powerlifting. Variation lifts never get a number. | S1, P2, P4, M2, M5 |
| CrossFit | Layout good. Strength work ends too close to failure and starts with junk sets. Test weeks keep full metcons. | S6, P8, M6, C1-C3 |
| CrossFit Class | Per-lift clocks behave. It inherits the CrossFit block problems. | S6, C2 |
| Hyrox | Race layouts good. Race week, wall balls and taper are wrong. | S3, S4, P7, M3 |
| Hybrid | Paces and weekly ramp good. Goal ignored, beginner long run stuck, lift deloads heavier than the build week. | P6, S7, S6 |

## Findings, ranked by severity

Severity 1 = wrong number or unsafe. Severity 2 = wrong progression (stalls or goes backwards). Severity 3 = missing piece. Severity 4 = cosmetic.

---

### Severity 1: wrong number or unsafe

#### S1. Beginner volume day (T2) uses the heavy day's (T1) weight

- **Example:** powerlifting, beginner, 3 days, 6 weeks, every set logged as prescribed.
  - Male (squat max 160): Monday 3 x 5 @ 125 kg. Friday "volume" squat 3 x 10 @ 125 kg (78% of max for 10 reps; a 10-rep max is about 75%). Then 3 x 8 @ 135 and 3 x 6 @ 145. Bench volume 3 x 10 @ 90 kg (78%).
  - Female (squat max 100): week 4 Monday 3 x 5 @ 90 kg, Friday volume 3 x 6 @ 95 kg. Six reps at 95% of her max is not possible.
  - Overhead press has no heavy day, so its volume track never moves (3 x 10 @ 47.5 kg all block). For a lifter with no maxes it stays "find your weight" forever.
- **Expected:** the T2 track starts at TM x pct(10 + 3), about 3 x 10 @ 105 kg for the male, and progresses from its own logs.
- **Breaks:** engine.md §d.2: "State per `(exercise, role)`; it is a fold over that slot's logs (D31)".
- **Fix:** `js/gen/prescribe.js`, `linearProgression`. Filter logs by the part's own role: `(l.role ?? "heavy") === (part.role ?? "heavy")`, not `l.role === "heavy" || l.role == null`. When the volume track has no logs and no TM, seed it from the T1 weight x `pct(t2Reps + startRir) / pct(t1Reps + startRir)` (about 0.8).

#### S2. A test result sets the max with no sanity check

- **Example:** powerlifting, intermediate, squat TM 160, one test log.
  - Typo `1500 x 1 @ RIR 1`: TM becomes 1570.7. Next block week 1: "Back Squat 4 x 6 @ 1215kg".
  - A bad day `130 x 1 @ RIR 0`: TM 160 becomes 130 (-19%). Next block starts 4 x 6 @ 100 kg instead of 120.
  - The prescribed single `150 x 1` logged without an RIR is read as RIR 0: TM 150 (-6%), not 157.1.
- **Expected:** a large jump or drop is confirmed before it is used. A single with no RIR uses the prescribed RPE.
- **Breaks:** engine.md §h (TM table, "Test" row) gives defaults only for AMRAP and rep max. Nothing limits how far one log can move the TM, and I found no weight limit in the log form.
- **Fix:** `js/gen/tm.js`, `updateTrainingMax`, test branch. If `best > 1.15 x TM` or `best < 0.85 x TM`, return the change with `needsConfirm: true` and keep the old TM until the user confirms ("Did you mean 150 kg?"). For `e1rmTopSingle` and `topTriple` with no RIR, use the prescribed RIR (1), not 0.

#### S3. Hyrox wall balls: wrong ball and garbled target

- **Example:** Hyrox, intermediate, men's Open: "20 Wall Balls @ 10kg". Elite 7 days: "2 x 50 Wall Balls ... @ 10kg to 4kg m". Women get 6 kg.
- **Expected:** Men's Open 6 kg to 3.00 m. Women 4 kg to 2.70 m. Men's Pro 9 kg.
- **Breaks:** crossfit-hyrox.md line 133 (station table, [Certain]).
- **Why:** `loadToken` checks the CrossFit load table first (intermediate wall ball `[9, 6]`), then rounds 9 to 10 with the 2 kg conditioning step. The target height `wallBallTargetM` (3) goes through the same kg rounding and prints "4kg".
- **Fix:** `js/gen/prescribe.js`, `loadToken`. For the Hyrox program, look up `hyrox.loadSets` before `crossfitLoads`. Do not round station loads (they are fixed implements). Return keys ending in `M` (metres) as plain numbers without "kg".

#### S4. Hyrox race week: heavy work the day before the race, text everywhere

- **Example:** Hyrox, intermediate, 4 days, race Saturday 2027-02-13 (6 weeks out). Friday 02-12: Deadlift 2 x 3 @ 150 kg, Weighted Pull-up 2 x 3 @ +7.5 kg, then the race-week paragraph. Sunday 02-14, the day after the race: "Long Run: Race week: day 1 - 30 min easy...". Every R-week part (sled push, sled pull, threshold run, long run) prints the same paragraph. There is no race-day entry.
- **Expected:** day before the race: rest or 15 min easy. Nothing hard in the last 48 h. Race day shown. Recovery after the race.
- **Breaks:** crossfit-hyrox.md line 265 ("R: ... nothing hard in the last 48 h"), line 426 ("Day before: rest"), rule R08.
- **Fix:** `js/gen/sessions.js` and `prescribeConditioning` / `prescribeLift` for R weeks. Count days back from `hyrox.raceDate`: put "day 1" and "day 3" touches on those dates, drop lift parts within 2 days of the race, make the day before rest, add a race-day session, and show rest or easy recovery after the race. Print the race-week text once, split by day, not on every part.

#### S5. Beginner AMRAP test is a near-max single

- **Example:** powerlifting, beginner, 3 days, 6 weeks, female squat max 100. LP work is 3 x 5 @ 75-95 kg. Test week: "1 set of as many good reps as possible @ 95kg" (95% of max: one rep, maybe two). With few logs, the jump is from 75 to 95 kg (+27%).
- **Expected:** one set at the current LP weight plus one increment (for example 80 kg after 3 x 5 @ 75), as many good reps as possible.
- **Breaks:** engine.md §d.10 (line 526): "beginner `amrap` | heavy session: 1 set at current LP weight + one increment".
- **Fix:** `js/gen/prescribe.js`, `prescribeLift`, test branch. For `proto === "amrap"`, take the LP fold (`linearProgression(part, block, ctx).kg`) and add `inc[0]`. Do not use `TM x loadPct(1, 1)`.

#### S6. CrossFit and hybrid strength blocks end too close to failure and start with junk sets

- **Example:** CrossFit, intermediate, 4 days, 8 weeks: front squat week 7 is 3 x 2 @ 125 kg at RIR 0.5 (93% of 135). Hybrid beginner bench ends 3 x 2 at RIR 0.5. CrossFit strict press week 1 is 5 x 8 @ 45 kg at RIR 6.5 (64%), which is not a hard set.
- **Expected:** finish strength blocks at RIR 1-1.5. Start volume blocks at RIR 3 or less.
- **Breaks:** strength-hypertrophy.md lines 677 and 679 ("`strictPressVolume` starts at RIR 6.5 ... start at RIR 3 or less"; "end at RIR 1-1.5, because strength does not improve closer to failure"). The research flagged this curve; the data kept it.
- **Fix:** program data (`docs/spec/program-data/crossfit.json`, `hybrid.json` and the matching `js/gen/data/*.js`). Change block `rir` to `{start: 3, end: 1}` for the CF strength blocks and `strictPressVolume`, and the matching hybrid blocks. No code change.

#### S7. Deload weeks heavier than the week before

- **Example:** hybrid, intermediate, 4 days, 8 weeks. Week 3 bench 5 x 4 @ 85 kg (RIR 3); week 4 deload 4 x 4 @ 90 kg (RIR 4). Volume bench 3 x 9 @ 77.5 becomes 2 x 9 @ 80 in the deload. The deload also cuts only one set.
- **Expected:** deload at the build-week load or lower, about 40-60% fewer sets.
- **Breaks:** engine.md weekTypes D; strength-hypertrophy.md line 103 ("Deload volume by about 40-60%").
- **Why:** `dropWeek` recomputes the D-week load as `tm x loadPct(reps, rir + 3)` and drops the phase `loadFactor` (0.93-0.95 on the hybrid `benchPaused` block). It also caps RIR at `12 - reps`, so a 10-rep deload sits at RIR 2, which is harder than the build week.
- **Fix:** `js/gen/prescribe.js`, `dropWeek`, D branch. Multiply by the phase `loadFactor` (pass it in `rx`), then take `Math.min(newKg, rx.kg)`. Remove the `12 - reps` cap or raise it to `15 - reps`.

---

### Severity 2: wrong progression

#### P1. Test targets are rounded down and read back, so the max drifts down

- **Example:** powerlifting, intermediate, 4 days, 8 weeks. Squat TM 160. Test: "Work up to a single at RPE 8.5-9 - about 150kg" (160 x 95.5% = 152.8, rounded down to 150). Logged as prescribed, the e1RM is 157.1. Bench 115 becomes 112.6. The next block starts lower (squat 4 x 6 @ 115 kg, not 120). This happens in every program (CrossFit beginner: squat 160 to 157, deadlift 200 to 196.2, press 70 to 68.7). Logging every training set at the prescribed RIR does not change this.
- **Expected:** a lifter who does exactly what the app says keeps their max. Progress comes from beating the targets.
- **Breaks:** engine.md D8 / §d.1 intent ("prescriptions round down so the target RIR is never undershot") is right for training sets but wrong for a test target that is then read back as the stated RPE.
- **Fix:** `js/gen/prescribe.js`, `prescribeLift` test branch: round the test target to the nearest increment, not down. Add a cue: "go up if it moves fast". In `js/gen/tm.js`, `updateTrainingMax`: a top-single test that hit the shown target at the shown RPE cannot lower the TM by more than one increment.

#### P2. Beginner linear progression stalls for good on squat and deadlift

- **Example:** powerlifting, beginner, 3 days, male. After one missed squat session, the increment drops from 5 to 2.5 kg. `prescribeKg(130 + 2.5)` rounds down to the 5 kg step, so the squat is 130 kg for the rest of the block, however many sessions are hit. Deadlift and hip thrust behave the same.
- Also missing: after two misses on the final stage, the spec asks for an AMRAP retest and a reset to 90%. The code just repeats the weight forever. The "fly" rule (+2 increments for easy early sessions) is also missing.
- **Breaks:** engine.md §d.2 ("Increment ... `first` until the first miss, then `later`"; "Miss 2 on the final stage ... AMRAP retest ... `resetFactor` 0.9").
- **Fix:** `js/gen/prescribe.js`, `linearProgression`. Round LP weights to 1.25 kg (or the smallest plate step), not the LIB increment. Add the final-stage reset and the fly rule.

#### P3. 5 kg rounding on back squat, deadlift and hip thrust

- **Example:** female squat TM 100, LP start target `100 x pct(5 + 3)` = 81 kg, prescribed 75 kg (-7%). Male squat 4 x 4 at RIR 3 should be 129.8 kg, prescribed 125 kg. Planned steps disappear: the powerlifting advanced top set is 1 x 5 @ 125 kg in week 1 (RIR 3) and again in week 2 (RIR 2); the targets are 125.8 and 129.8 kg.
- **Breaks:** strength-hypertrophy.md line 754: loads are "rounded with the existing `round25`".
- **Fix:** library data (`js/gen/data/library.js` and the spec copy): set `increment: 2.5` for `back-squat`, `deadlift`, `hip-thrust` (and other barbell lifts that use 5). `prescribeKg` stays as it is.

#### P4. The taper does nothing for top-set blocks (powerlifting and strength, advanced and elite)

- **Example:** powerlifting, advanced, 4 days, 8 weeks. Week 6 (W) and week 7 (T) are the same: squat 1 x 1 @ 150 kg then 3 x 2 @ 135; deadlift 1 x 1 @ 185 then 2 x 2 @ 165. The last heavy deadlift single is 7 days before the test.
- **Expected:** taper = sets x 0.5, a top single at RPE 8 and back-offs at RIR 3. Elite `TT`: first taper week x 0.7 with a single at RPE 8.5, then an opener at RPE 7.5. Last heavy deadlift at least 10 days before a true max.
- **Breaks:** strength-hypertrophy.md line 199 and line 71 (Travis 2020: cut volume 30-70%, keep intensity).
- **Why:** `dropWeek` T branch halves `rx.sets`, but `liftText` prints `top` and `backoff`, which are unchanged. `block.taper` is never read.
- **Fix:** `js/gen/prescribe.js`, `dropWeek`, T branch. Scale `backoff.sets` by `setsFactor` (minimum 1), set the top-set RIR to 2 and the back-off RIR to 3 from `block.taper`, and add the elite TT rules.

#### P5. Powerlifting intermediate peak phase prescribes singles instead of doubles

- **Example:** powerlifting, intermediate, 4 days, 8 weeks, weeks 6 and 7: squat "1 x 1 @ 145kg (RIR 2), then 3 x 1 @ 130kg". Both weeks are identical. The medium day also turns into singles.
- **Expected:** a single at RPE 8, then 4 x 2 at RIR 2.5 falling to 1.5 (about 89%), different in each week.
- **Breaks:** strength-hypertrophy.md line 281 and the B3 table (line 369: `top1x1@RIR2(92.2) + 4x2@RIR2(89.2)`).
- **Why:** the `intensification` phase has `sets: 4, reps: 2, rir: {2.5 -> 1.5}` but no `backoff` object. The top-set branch uses `backoff?.sets ?? 3` and `backoff?.reps ?? topSet.reps` (1) at -10%.
- **Fix:** `js/gen/prescribe.js`, `prescribeLift`, top-set branch. With no `backoff`, use `ph.sets` and `ph.reps`, and load = `kgFor(loadPct(ph.reps, ramp(ph.rir)))`.

#### P6. Hybrid running: the goal does nothing, the beginner long run never grows, every block restarts

- **Example:** every level, 8 and 12 weeks. 5k, 10k and half-marathon goals give identical minutes (intermediate 4 days: 119 to 169 min a week, long run 50 to 75 min, for all three goals). Beginner long run: 30 min in every build week of an 8 or 12-week block. Next block drops back to week-1 doses (intermediate 169 to 119 min, -30%).
- **Expected:** weekly volume x 0.85 (5k) / 1.0 (10k) / 1.2 (half); long-run ceiling -10 / 0 / +30 min; a new block starts at 85% of the last build dose.
- **Breaks:** hybrid-running.md lines 792-794 (`weeklyVolumeFactor`, `longRunCeilingDeltaMin`), line 990 (`carryOver`), line 997 (`goalScaling`); engine.md §d.8 line 511.
- **Why:** the long-run step is `floor5(min(m x 1.1, m + 10))`, and floor5(33) = 30. Goal fields are never read, except the time-trial distance.
- **Fix:** `js/gen/prescribe.js`, `prescribeRun`. Long run: `m = Math.min(ceil, Math.max(m + 5, floor5(...)))`. Apply `goalScaling` to easy and long minutes, and add `longRunCeilingDeltaMin` to the ceiling. Add `carryOver` at block start (it needs the last block's peak dose from logs or position).

#### P7. Hyrox taper week leaves the sleds at full volume

- **Example:** Hyrox, intermediate, 4 days, race 6 weeks out. Week 4 (W) and week 5 (T) both have Sled Push 3 x 50 m @ 175 kg and Sled Pull 3 x 50 m @ 115 kg, while the lifts are halved.
- **Breaks:** crossfit-hyrox.md line 263 (taper: sets x 0.6, then x 0.45).
- **Fix:** `js/gen/prescribe.js`, `prescribeConditioning` (sled templates). In T weeks, multiply the rounds by the T `setsFactor`.

#### P8. CrossFit test week keeps full metcons, including the day before a test

- **Example:** CrossFit, intermediate, 4 days, 8 weeks, week 8 (X). Monday has the full week-1 metcon (21-15-9 Thruster @ 36 kg and kipping pull-ups, plus 4 x 8 kipping pull-ups) the day before Tuesday's front squat and deadlift tests.
- **Breaks:** crossfit-hyrox.md rule R10 ("Day before a test contains heavy work for the tested region": block). Spec D38: "Test week = light week plus tests".
- **Fix:** `js/gen/prescribe.js`, `prescribeConditioning`. In X weeks, non-test templates without their own test text get the D cut (x 0.6) and lose glycolytic or heavy-leg work the day before a lower test.

#### P9. Beginner linear progression ignores deload and test weeks

- **Example:** powerlifting, beginner, 3 days, 12 weeks: the week-7 deload is a full LP week (squat 3 x 5 @ 155 kg, up from 150). In the 6-week test week, Friday still has full LP bench 3 x 5 @ 115 kg and squat volume 3 x 6 @ 145 kg after Monday's AMRAP tests.
- **Breaks:** engine.md D38 (test week = light week plus tests) and the D-week rules.
- **Why:** `if (model === "lp") return finish(linearProgression(...))` returns before `dropWeek`.
- **Fix:** `js/gen/prescribe.js`, `prescribeLift`: `return dropWeek(finish(linearProgression(...)), ctx)`. In `linearProgression`, skip logs from D and X weeks so a light week is not read as a new top weight.

---

### Severity 3: missing pieces

#### M1. No maxes means no numbers for intermediate and above

- **Example:** strength, intermediate, 4 days, no maxes entered. Every lift says "find your weight" for the whole block. Three weeks of logged 4 x 6 @ 100 kg at RIR 2 never create a TM, because `updateTrainingMax` needs an existing TM before qualifying sets count (`reason: "noTM"`). `startingMax()` exists but onboarding never calls it.
- Beginners are fine: LP starts from the first logged weight and adds 5 / 2.5 kg after that (apart from S1).
- **Breaks:** engine.md D27 and §d.11 (starting TM = bodyweight x guess, flagged estimate); §h.2 step 4 ("the max is provisional until two sessions agree within 5%").
- **Fix:** `js/gen/tm.js`, `updateTrainingMax`: when `state.kg == null`, two qualifying sessions within 5% seed the TM as an estimate. Onboarding: on "I don't know", seed `estimateEvent(startingMax(...))`.

#### M2. Variation lifts never get a number

- **Example:** powerlifting advanced and strength intermediate with a back-squat TM of 160: Pause Back Squat, Close-Grip Bench and RDL say "find your weight" every week, even after they are logged. LIB marks them `loadMode: "rir"`, so onboarding never asks for them, and logs never create a TM (see M1).
- **Breaks:** engine.md D20: "first value from LIB ratio, else parent TM x `loadFactor`, flagged estimate".
- **Fix:** `js/gen/sessions.js`, `tmCtxFor`: when a variation has no TM, use `resolveSwapEstimate` (LIB ratio from the parent lift) and mark it estimated. Otherwise fall back to double progression from the last log.

#### M3. Some Hyrox layouts never test the squat or hinge

- **Example:** Hyrox elite at 5, 6 and 7 days and advanced at 6 days never test the squat in 3 blocks in a row. Intermediate and advanced at 5 days never test the hinge.
- **Breaks:** D38 accepts a skipped test with "that lift's TM carries on from training logs", but decision 2 gives a skipped lift priority next block. That priority does not help when the clash is built into the template.
- **Fix:** `js/gen/sessions.js`, `testWeekPlan`: when a lift was skipped last block, test it first and move or lighten the clashing session.

#### M4. Features the spec lists as "in" but the code does not use

`accessoryRamp`, `specialization`, `block.taper` (see P4), powerlifting deadlift `setsDelta` (one set fewer), `lp.liftOverrides` (deadlift LP 2 x 5 to 3 x 3 to 5 x 2; beginners get 3 x 5), CrossFit `secondTaperWeekSetsFactor`, hybrid `emphasisScale`, `spikeGuard`, `weeklyGuard`, `qualityCap`, `finishPace`, `goalBias`, plus the LP fly rule and final-stage reset (P2). Breaks engine.md D29 and §d.2 / §d.8. Fix: implement them in `prescribe.js`, or mark them "not in v1" in the spec.

#### M5. Weekly volume below the research targets

- Powerlifting advanced/elite, 4 days: squat about 7-8 hard sets a week (target 10-18 advanced, 12-24 elite), bench 9-11 (12-22 / 15-30), hinge 3 (5-10 / 6-12).
- Strength: chest about 7 sets (target 10-16 intermediate), side delts 4; beginner 2 days about 5 per muscle (target 8-12).
- **Breaks:** strength-hypertrophy.md lines 1093-1105 (`volumeTargets`); D29 says templates are "pre-fitted" to these targets.
- **Fix:** program data templates: add sets to the volume and medium slots, or implement `accessoryRamp`.

#### M6. CrossFit: no Olympic lifting at some day counts; Hyrox 3 days has one barbell lift

- CrossFit beginner 3 and 4 days, intermediate 3 and 4 days and advanced 4 days have no `oly1` strength slot (only power cleans inside metcons). Beginner 2 days does have it. The research gives intermediates `oly1` rotating clean and snatch technique (crossfit-hyrox.md line 336).
- Hyrox beginner and intermediate at 3 days: the only barbell lift is the squat.
- **Fix:** program data templates. Add an `oly1` part (medium role) to the intermediate 3/4-day Olympic or full-body day.

#### M7. Never logging the test repeats the test week three times

- **Example:** powerlifting, intermediate, 6 weeks, test never logged. Week 6 is X, then weeks 7 and 8 repeat X (`overdue: true`), then a new block starts in week 9 (an implied `testSkipped`). Nothing gets stuck, but the lifter spends 3 weeks on test-week volume.
- **Fix:** `js/gen/position.js`, `foldClock`. After one overdue week, offer "skip the test" (a `testSkipped` event) on Today. On the second overdue week, run a normal W week with the test still available.

---

### Severity 4: cosmetic

- **C1.** "8 10 cal Bike" (CrossFit EMOM): the template fills a rep count and a calorie count next to each other. Fix the template text in `crossfit.json` (`{reps} cal Bike` or drop the leading count).
- **C2.** Reps printed backwards: "Strict Press 5 x 6-5". `liftText` should print `lo-hi`, and the ramp should not produce a falling range.
- **C3.** CrossFit metcon loads rounded to 2 kg: 52 kg and 86 kg instead of standard 50/52.5 and 85 kg barbell loads; wall ball 10 kg instead of Rx 9 kg. `loadToken`: round barbell loads to 2.5 kg and leave fixed implements alone.
- **C4.** Light and deload text like "RIR 8", "RIR 9", "RIR 9.5" reads as a typo. Show "easy, technique sets" when RIR is 6 or more.
- **C5.** Labels that do not match the session: powerlifting intermediate Friday "Bench variation / light Squat" has no squat; CrossFit "Test: lower lifts + lower benchmark" has no benchmark part. Build the label from the parts that are actually there.
- **C6.** "find your weight: stop with 2.5 reps in reserve" on the first session. The spec (§h.2 step 4) says RIR 3, and half reps read oddly.

---

## Edge cases

| Case | What happens | Verdict |
|---|---|---|
| Test never logged | X week repeats twice (`overdue`), then a new block starts. No stuck state. A "postpone" swap makes a test part normal training for that date. | Works; too slow (M7) |
| Block length changed mid-block (12 to 6 in week 3) | Takes effect next Monday. Week 4 jumps to week 5 of the 6-week layout (4 x 6 to singles), then the test. Changed in week 8 (past the new test week): the next week becomes the test week. 6 to 12 in week 3 continues at week 5 of 12. | Sound; the jump is big but safe |
| 2 days a week | Powerlifting beginner: Full A (squat, bench, row, core) and Full B (deadlift, bench volume, squat volume, pulldown). Every main lift appears. | Sound (apart from S1) |
| 7 days a week | Hyrox elite: easy days, a recovery note, race sim, long run, threshold plus strength. Sensible. | Sound (apart from S3) |
| Beginner with no maxes | First session "find your weight", then LP from the logged weight (+5 squat/deadlift, +2.5 bench). AMRAP test without a load. | Works for beginners; broken for intermediate+ (M1) |
| Variation with no max | "find your weight" forever | M2 |
| Bad or failed test | Sets the TM directly, no floor or ceiling. A test with 0 reps is ignored (TM unchanged). | S2 |

## What is sound

- **Week layouts:** W/D/T/X placement for every program, level and length (4 to 12) matches the research tables, including the 4-week `WWWX`, mid-block deloads from 7 weeks, and the 12-week double deloads.
- **Hyrox race blocks:** 6 and 10 weeks out give the research race layouts (`WWWWTR` and so on); the next block starts after the race.
- **Load table:** `loadPct` matches the RTS table; e1RM from a test is computed correctly (150 x 1 at RIR 1 = 157.1).
- **Training max updates:** qualifying sets, the weekly raise cap and the fall rule work as specified; an invalid test is ignored.
- **Advanced powerlifting (`plBlock`):** rows match research table B3 apart from the taper (P4).
- **Intermediate powerlifting week 1 volume:** within the research targets.
- **VDOT:** a 45:00 10k gives VDOT 45.3; paces are within 1-2% of Daniels, slightly conservative.
- **Hybrid weekly run ramp:** about 8-10% a week, deloads at 0.8.
- **Default layouts:** no "block" rule fires for any default layout. Only warnings: Hyrox T05, A12 at advanced 6 days, hybrid A21 at 6 days.
- **Text:** no NaN, `undefined` or empty prescriptions in 462 blocks.
- **Next block:** starts the Monday after a logged test, with tiers and maxes carried over.

## Suggested fix order

1. S1, S2, S3, S4 (safety). Small, local changes in `prescribe.js`, `tm.js` and `sessions.js`.
2. P2 and P3 together (rounding), then P1.
3. P4, P5 and S7 (`dropWeek` and the top-set branch).
4. S5, S6 and P9 (beginner test and CF/hybrid RIR data).
5. P6 (hybrid goal and long run), P7, P8.
6. M1, M2 (estimates), then the rest.

---

## Fixes applied

All findings were worked on branch `claude/practical-lovelace-aj74tz`, in the order above. Each finding has a regression test in `test/gen/audit-fixes.test.js`, named by its id (233 tests pass). Data changes were made in `docs/spec/program-data/*.json` and rebuilt with `scripts/build-runtime-data.mjs`. `--check` is clean and `validate-program-data.mjs` reports 0 errors.

### Per finding

| Id | Result | What changed, and why where it differs from the audit | Commits |
|---|---|---|---|
| S1 | Fixed | The LP fold reads the part's own role. With no max and no logs of its own, the volume track starts at the heavy weight x pct(t2 reps + 3) / pct(t1 reps + 3), times the variant's loadFactor. | 54e9d2a |
| S2 | Fixed | A test more than 15% above or below the max is held until the user taps **Use it** on Today; the log still ends the block. Editing the numbers asks again. Weights over 500 kg were already rejected by the set form (now tested). A single or triple with no RPE reads as RIR 1, an AMRAP as RIR 0. | 97e6be6 |
| S3 | Fixed | Hyrox reads the division's load set first (6 kg to 3 m men's Open, 4 kg to 2.7 m women, 9 kg Pro). Station loads are not rounded, and heights print in metres. | 9c29ddc |
| S4 | Fixed | Race week is placed by days to the race (`hyxRaceWeek.days`): a short touch 5 and 3 days out, rest or 15 min easy the day before, a race-day entry, and recovery after. No lifts, nothing hard in the last 48 h, and the paragraph prints once. | 891f56b, part in WIP 630a4f7 |
| S5 | Fixed | The beginner AMRAP test is the current LP weight plus one increment (engine §d.10). | WIP 13812a4 (code), WIP 19ec214 (test) |
| S6 | Fixed | CF, CF Class, hybrid and Hyrox strength blocks now run from RIR 3 to RIR 1 (strength-hypertrophy.md lines 677-679). The blockPlans vectors were regenerated because they encoded the old curve. | WIP 13812a4, WIP 19ec214 |
| S7 | Fixed, changed approach for hybrid | Deloads keep the phase loadFactor, are never heavier than the build week, drop the top set, and cap RIR at 15 - reps. Hybrid keeps its own research cutback (-1 set, +1 RIR, hybrid-running.md) rather than a 40-60% set cut. | b93f26a |
| P1 | Fixed, changed approach | No max is inflated, per the lead. Test targets round to the nearest plate step through one helper (`testTargetKg`) that the max fold also uses. A test logged at exactly the shown weight, with no RPE, keeps the max as it was. The audit's "lower by at most one increment" floor was not needed. | 8d31617 |
| P2 | Fixed | LP rounds to the smallest of the library step and its own increments. Two misses on the final stage give an AMRAP retest, then a reset to 0.9 x e1RM. The fly rule is in, and so are the `lp.liftOverrides` stages. Follow-up: the fly rule crashed Today on logs saved by the app (full timestamps), found in the browser smoke and fixed. | b4ad012, 6a16637 |
| P3 | Fixed | Back squat, deadlift, hip thrust and the other 5 kg barbell lifts use 2.5 kg steps (the research's round25), per the lead. | WIP 4abdad5 (library), b4ad012 |
| P4 | Fixed | T weeks read `block.taper`: a top single at RPE 8 (elite TT: 8.5, then a 7.5 opener) and back-offs x setsFactor at RIR 3. | b93f26a |
| P5 | Fixed | A top-set phase with no back-off uses its own sets, reps and RIR ramp: a single at RPE 8, then 4 x 2 at RIR 2.5 falling to 1.5. | b93f26a |
| P6 | Fixed | Goal scaling (volume factor ^0.5 on easy and long minutes, long-run ceiling -10 / 0 / +30). The long run grows at least 5 min a build week. Blocks carry over at 85% of the last peak, and the long-run finish uses the goal's finishPace. | f5fd442 |
| P7 | Fixed | Taper weeks scale counts by the week factor (0.6, then 0.45 in a second T week); sleds drop from 3 to 2 x 50 m. | aa81fc0 |
| P8 | Fixed | Non-test parts in X weeks get the 0.6 cut. The day before a lower-body test turns glycolytic or heavy-leg work into an easy flush (R10). | aa81fc0 |
| P9 | Fixed | LP runs lighter in D/T/X/R weeks, and logs from those weeks are not read as the track's weight. | WIP 13812a4 (code), WIP 19ec214 (test) |
| M1 | Fixed, changed approach | Engine §h.2 step 4: a "find your weight" log records the RIR it asked for. Two such sessions within 21 days that agree within 5% set an estimated max. Onboarding does not seed a bodyweight-ratio guess, because D27 and REVIEW warn that invented maxes drove real prescriptions, and the two find sessions give a measured number within a week. | c880268 |
| M2 | Fixed | A variation with no max uses the library ratio from a lift that has one, else the parent max x loadFactor (D20), flagged as an estimate. | c880268 |
| M3 | Fixed | In the block after a skipped test, when the clash is built into the layout, the session holding that test moves to another day of the test week. Today says "Moved here from {weekday}". Squat and hinge now each test at least every other block. | 252d984 |
| M4 | Partly fixed, rest marked not in v1 | Implemented: deadlift `setsDelta`, hybrid `emphasisScale`, `qualityCap` (intermediate 4-5 days were at 35-43% quality time against a 30% cap). Already done under P2/P4/P6/P7: `block.taper`, `lp.liftOverrides`, fly rule and reset, `finishPace`, `secondTaperWeekSetsFactor`. Not in v1, with reasons in engine.md D29 and §d.8: `accessoryRamp` (its x0.8 start would undo M5), `specialization` (the app cannot choose priority muscles), `spikeGuard` (unlogged runs would cut long runs), `weeklyGuard` (planned growth passes the x1.30 clamp only at beginner 10 km week 3), and `goalBias`. | bbef5a8 |
| M5 | Fixed | The default week meets the bottom of each tier's range (tables below). Changes: more sets in the volume and medium slots (new `mediumSetsDelta`), a leg press for squat, an RDL for beginner hinge, and 2-set accessories in the strength templates. Accessories add no fatigue tags, so adjacency is unchanged. | b2b0ddb |
| M6 | Fixed, beginner Hyrox kept | CrossFit 3/4 days now have an Olympic + Press + Gymnastics day with `oly1` first. Hyrox intermediate 3 days gets its own template with two barbell lifts. Hyrox beginner 3 days keeps one strength day, as the research's beginner week (Lousa) prescribes. | fdfa1ae |
| M7 | Fixed | After one overdue week, Today offers **Skip the test** (beginners: **Skip the check-in**), which writes a `testSkipped` event. From the second overdue week the plan is a normal build week, with the test still loggable under "Still to do". Follow-up from the smoke: once Skip is pressed, the banner says "Test skipped" / "Check-in skipped" with no button. | b555647, d1906c3 |
| C1 | Fixed | The EMOM's even minute is one token per rotation, so "8 10 cal Bike" is gone. | 3cbc14a |
| C2 | Fixed | Ranges print low-high, and a falling range is a per-week ladder. | 3cbc14a |
| C3 | Fixed | Barbell metcon loads step by 2.5 kg, and wall balls are the real 9 kg ball. | 9c29ddc |
| C4 | Fixed | RIR 6 or more reads "easy, technique sets". | 3cbc14a |
| C5 | Fixed | Labels are built from the parts the tier gets (`labelParts`, `sessionLabel`). CF reads "Test: lower lifts". | 3cbc14a |
| C6 | Fixed | Find sessions ask for RIR 3. | c880268 |

Related commits: 3abbc44 (beginner check-in words in the copied plan and on test buttons), db1b887 (regenerated `docs/qa/samples/*.txt`). WIP commits 630a4f7, 4abdad5, 13812a4 and 19ec214 also hold conditioning-swap work that is not part of this audit.

Existing tests and vectors changed because they encoded an audit bug:
- S2: `integration-seams`, `sessions` and `logbook` tests. A 150 x 1 test used to read as RIR 0, and an unconfirmed +20% jump used to set the max.
- S6: the `engine-vectors.json` blockPlans, which held the old RIR curves.
- M7: `program-model.test.js`, for the overdue status line.

### Weekly hard sets, week 1, before and after (M5)

Powerlifting, per pattern: squat / bench / hinge / upper-back pull. Bold was below the research minimum.

| Tier, days | Before | After |
|---|---|---|
| Beginner, all | 6 / 6-9 / **2** / 6-9 | 6 / 6-9 / 4 / 6-9 |
| Intermediate, 3 | **7** / 11 / 6 / 11 | 10 / 11 / 6 / 12 |
| Intermediate, 4-5 | 8 / 11-14 / 6 / 14-17 | unchanged |
| Advanced, 3 | **7 / 9** / 6 / **11** | 12 / 13 / 6 / 12 |
| Advanced, 4 | **7 / 9** / 6 / 14 | 12 / 13 / 6 / 14 |
| Advanced, 5-6 | **6 / 11** / 6-9 / 17 | 11 / 17 / 7 / 17 |
| Elite, 4 | **8 / 11** / 6 / 14 | 13 / 15 / 6 / 14 |
| Elite, 5-7 | **8 / 14** / 6-9 / 17 | 13 / 20 / 8 / 17 |

Strength, per muscle: chest / back / quads / hamstrings / side delts / biceps / triceps. The first muscle listed counts 1 and the others 0.5.

| Tier, days | Before | After |
|---|---|---|
| Beginner, 2 | 6.5 / 6 / 5 / 3 / 3.5 / 3.5 / 5 | 8.5 / 8 / 9 / 8 / 8.5 / 9 / 9 |
| Beginner, 3 | 7.5 / 9 / 8 / 4 / 4.5 / 3.5 / 6.5 | 9.5 / 9 / 8 / 8 / 8.5 / 8.5 / 8.5 |
| Beginner, 4 | 9 / 13 / 9 / 7 / 6 / 5 / 8 | 9 / 12 / 9 / 8 / 9 / 9 / 8 |
| Intermediate, 3 | 8.5 / 11 / 10 / 4.5 / 4.5 / 5 / 8 | 12.5 / 12 / 13 / 12.5 / 12.5 / 12 / 13 |
| Intermediate, 4 | 8.5 / 14.5 / 10 / 9.5 / 7 / 8 / 11 | 12.5 / 14.5 / 13 / 11.5 / 13 / 13 / 14 |
| Intermediate, 5 | 11.5 / 13.5 / 13 / 11 / 7 / 6 / 14 | 12.5 / 13.5 / 13 / 11 / 13 / 13 / 14 |
| Advanced, 3 | 8 / 11 / 10 / 4.5 / 4 / 5 / 7.5 | 12 / 12 / 13 / 12.5 / 12 / 12 / 12.5 |
| Advanced, 4 | 8 / 14.5 / 10 / 10.5 / 6.5 / 8 / 10.5 | 12 / 14.5 / 13 / 12.5 / 12.5 / 13 / 13.5 |
| Advanced, 5 | 11 / 13.5 / 13 / 12 / 6.5 / 6 / 13.5 | 12 / 13.5 / 13 / 12 / 12.5 / 13 / 13.5 |
| Advanced, 6 | 13 / 17 / 10 / 9 / 9.5 / 9.5 / 13.5 | 13 / 17 / 13 / 12 / 12.5 / 13.5 / 13.5 |

### Left as is

- Glutes, rear delts and calves are still under their ranges. They are not fitted, and the research does not enforce them.
- Strength sessions at 2-3 days now run 26-33 sets.
- Two powerlifting values were already over the top before this work and are unchanged: intermediate 5-day upper-back pull is 17 (top 15), and bench is 17 in week 5 (top 16).
- Peak and taper weeks dip under the ranges by design.
- ~~CrossFit and hybrid strength blocks repeat week 1 in week 2 when there are six or more build weeks.~~ Fixed in release QA (`docs/qa/release-qa.md`): block-level RIR ladders (CrossFit, CF Class, Hyrox, hybrid) are now linear at the nearest half RIR, with week 2 always half a RIR under week 1.

### Re-run of the 462-block sweep

Flags went from 4,875 to 3,944. No throws, overMax or bad-text flags before or after.

Cleared:
- rirLow: 510 to 0.
- deloadHeavier: 191 to 0.

Reduced:
- noVolCut: 548 to 232. The rest are lifts already at their floor of one back-off set or 2 sets, where the taper or deload lowers the load instead. Example, strength advanced deadlift T week: 1 x 2 @ 180 then 1 x 4 @ 160 becomes 1 x 2 @ 177.5 then 1 x 4 @ 155; before the fix it was identical. Also text-only complexes that print "(half the sets)".
- rirHighW: 320 to 76. All 76 are CF Class lifts on their own deload clock.

Unchanged, sweep artifacts:
- CF Class layout and nextBlock (132 each). The sweep reads the program clock, but CF Class runs per-lift clocks.
- lpNoDeload (184). The check flags any LP part in a D week. LP now deloads, for example 3 x 8 @ 115 becomes 2 x 8 @ 105.

Increased:
- flat: 2,644 to 2,933, mostly the week 1 = week 2 repeat noted above.
- loadDrop: 214 to 255, from CF Class per-lift LP deloads.

### Browser smoke

Today (all seven days) and Program were checked on port 8714 at 390 px, with 76 views. Cases:
- Powerlifting: build week, test week, one week overdue (pressed Skip the test), two weeks overdue (test still open).
- Hyrox with a race date: 3 weeks out, and race week.
- Hybrid: build week, and the deload week.
- Strength beginner, one week overdue (pressed Skip the check-in).

Result: zero console errors, no NaN/undefined text and no horizontal scroll. The two problems the smoke found, the P2 crash and the M7 button staying after a skip, were fixed (6a16637, d1906c3) and the smoke re-run clean.
