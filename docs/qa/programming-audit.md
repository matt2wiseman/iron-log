# Programming audit of the program engine (js/gen) - DRAFT, in progress

Status: partial. Findings below are confirmed by running the engine through its public API. More sections follow (hybrid running, Hyrox race dates, edge cases, layouts).

## Confirmed so far (short list)

1. **Beginner volume (T2) track reads the heavy (T1) logs.** `prescribe.js linearProgression` filters logs by `role === "heavy" || role == null`, so once a beginner logs Monday's 3x5 @ 125 kg squat, Friday's 3x10 "volume" squat is prescribed at 125 kg (78% of 1RM for 10 reps, above a 10RM) and then marches to 3x8 @ 135 and 3x6 @ 160 (100% of 1RM for 6). Unsafe. Same for bench. OHP volume never progresses (it has no heavy logs).
2. **Beginner LP stalls for good after the first miss on squat and deadlift.** The later increment is 2.5 kg but the load is rounded down to the 5 kg library increment, so `weight + 2.5` rounds back to `weight`. Squat stuck at 130 kg for the rest of the block after one missed session.
3. **5 kg rounding on back squat, deadlift and hip thrust** (LIB `increment` 5) loses up to 3-5% of the target load and hides week-to-week steps (e.g. 160 kg TM: 4x4 @ RIR 3 should be 129.8 kg, prescribed 125 kg). Research (strength-hypertrophy.md E, `round25`) rounds to 2.5 kg.
4. **Taper weeks do nothing for top-set + back-off blocks** (powerlifting and strength, advanced and elite): the T week is identical to the last build week. `dropWeek` changes `sets` but `liftText` prints `top` and `backoff`.
5. **Test targets are rounded down, then read back as e1RM**, so a lifter who does exactly the prescribed single at RPE 9 loses TM every block (back squat 160 -> 157.1, bench 115 -> 112.6).
6. **Powerlifting intermediate intensification phase** prescribes 1x1 then 3x1 @ -10% instead of a single at RPE 8 then 4x2 @ RIR 2 (89%). The phase has no `backoff` object so the code falls back to 3 sets of the top-set reps.
7. **Deloads heavier than the build week** when the build week used a phase `loadFactor` (hybrid bench, CrossFit front squat) or 10-rep volume work (`rir = min(rir + 3, 12 - reps)` caps a 10-rep deload at RIR 2, below the build week's 2.5).
8. **Beginner LP ignores D and X weeks** (no deload in 9-12 week beginner blocks; non-test LP sessions in the test week are full sessions).
9. **Hyrox: squat never tested** in elite 5/6/7-day and advanced 6-day blocks (3 blocks in a row); hinge never tested at intermediate/advanced 5 days.
10. **Research features listed as "in" (D29) but not implemented**: `accessoryRamp`, `specialization`, `block.taper`, `liftOverrides.setsDelta` (deadlift one set fewer), `lp.liftOverrides` (deadlift LP stages), CF `secondTaperWeekSetsFactor`, hybrid `emphasisScale`.

Samples: `docs/qa/samples/<program>.txt` (intermediate, 4 days, 8 weeks plus the first week of the next block).
