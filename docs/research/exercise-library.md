# Exercise substitution library: rationale and rules

Data file: [`exercise-library.json`](./exercise-library.json). It is generated and validated; see "Validation" at the end.

Every claim below carries a tag:

- **[Certain]**: read directly from `index.html` or the JSON, or a definitional fact.
- **[Likely]**: supported by the cited study or a broad coaching consensus.
- **[Guessing]**: my judgement or a heuristic with no direct evidence found.

---

## 1. What the library is for

- A user must be able to swap any exercise for a similar one by experience tier, available equipment and training focus. Each of the 261 exercises has an ordered substitute list, 1,304 entries in all. [Certain]
- The library also covers Hyrox stations, gymnastics scaling ladders, load-conversion ratios, and the cases where no ratio is valid. [Certain]
- It does not change `index.html`. It defines the data and the rules the app should follow when it adopts swaps. [Certain]

### What the app does today, and why that shapes the rules

- **Main lifts.** They are keyed by 20 lift keys in `LIFT_LABELS` (`squat`, `frontSquat`, `ohp`, `weightedPullup`, …), each with an increment in `LIFT_INCREMENT`. Maxes live in `STATE.oneRMs[liftKey]`. [Certain]
- **Block loading.** Blocks with a `rir` curve set load as `pct = repPct(reps + rir) × loadFactor`, where `repPct(r) = 1/(1 + r/30)` is inverse Epley. "Percent of 1RM" in this app is therefore already derived from reps in reserve. [Certain]
- **`recommendedWeight`.**
  - For a lift with `loadMode:"progression"` (weighted pull-up), it adds one increment after a fully completed session; otherwise it repeats the load.
  - For every other lift, it computes `pct × oneRMs[lift]` and adjusts it only by the last log at the same prescription.
  [Certain]
- **Accessories.**
  - Accessories are defined with `acc(name, …)`. Their `movement` key is `slugify(name)`, which strips parenthesised text, so "Straight Leg Deadlift (RDL)" becomes `straight-leg-deadlift`. [Certain]
  - Accessory e1RMs are stored in `oneRMs[movement]`, but never for `noEstimate` or `repUnit` movements. [Certain]
  - `correctInflatedSingles` deletes any such maxes it finds. [Certain]
- **`exerciseId` is taken.**
  - It already means a programme-day-slot instance, for example `crossfit:Monday:frontSquat` or `athlete:Monday:acc:bulgarian-split-squat`. [Certain]
  - The library id must therefore not be stored in `exerciseId`. Store it in `movement`, which is already the accessory PR key. [Likely]
- **Weight field.** `needsWeight()` guesses whether a movement takes load from substrings of its name. The library's `addedLoad` flag replaces that guess. [Certain]
- **No body mass.** The app does not store body mass; its settings are only `programKey`, `blockWeeks` and `run10k`. Any conversion between bodyweight and weighted calisthenics needs it. [Certain]

---

## 2. Data model (`exercise-library.json`)

| Field | Meaning | Tag |
|---|---|---|
| `id` | Kebab-case slug. Where the app's slug was already unambiguous, the id equals it (`bulgarian-split-squat`, `pallof-press`, `db-curl`), so those accessory maxes migrate unchanged. | [Certain] |
| `pattern`, `secondaryPatterns` | One primary movement pattern (40 in total; see §3). A secondary pattern marks a real overlap, e.g. `thruster` → squat + vertical-push. | [Certain] |
| `muscles` | Primary movers only, from a small vocabulary (quads, glutes, hamstrings, lats, …). | [Likely] |
| `equipment` | Categories from `barbell, dumbbell, kettlebell, machine, cable, bodyweight, band, sled, erg`, plus `medicine-ball` and `sandbag`. Wall balls, Hyrox lunges and sandbag cleans fit none of the nine. | [Certain] |
| `gear` | The specific items an equipment profile can match: rack, bench, box, pull-up bar, rings, trap bar, GHD, treadmill, and so on. | [Certain] |
| `tierMin`, `tierMax` | Range of beginner, intermediate, advanced, elite. `tierMin` is the lowest tier at which a typical lifter can do the prescribed work with acceptable form. `tierMax` is the highest tier for which it still gives an adequate stimulus. For example, a goblet squat tops out at intermediate because holding the bell limits the load. | [Guessing] |
| `focus` | `strength, hypertrophy, power, stability, joint-friendly, home-gym`, plus `conditioning` and `skill`. Ergs, gymnastics and Olympic lifts could not be described without the last two. | [Certain] |
| `loadMode` | `percent1RM`: load is a percentage of this exercise's own stored max. Used for competition-style barbell lifts and for the barbell lifts the app already tests (front squat, strict press, push press, thruster, hip thrust, Olympic lifts), plus safety-bar squat and trap-bar deadlift, which are testable barbell main-lift replacements with measured ratios (25 lifts). `rir`: load comes from this exercise's own logged-set e1RM and a reps-in-reserve target, with no 1RM test. Used for everything else. | [Certain] |
| `bodyweight` | True when body mass is part of the resistance: calisthenics, runs, jumps. | [Certain] |
| `addedLoad` | True when the user enters kg. **The weight field shows if and only if `addedLoad` is true.** When both flags are true, kg is load added to the body (belt, vest, held plate) and `massBasis:"system"` is set. Banded and erg work has both flags false: no kg is tracked. | [Certain] |
| `perSide` | Reps, metres or seconds are counted per side. This matches the app's `acc({perSide})`. | [Certain] |
| `repUnit` | `reps`, `m` or `s`, matching the app's `repUnit`. The air bike uses `s` because the unit list has no `cal` (see open questions). | [Certain] |
| `increment` | Smallest sensible step in kg. Main lifts copy `LIFT_INCREMENT`: 5 for squat, deadlift and hip thrust; 1 for snatches; 2.5 for the rest. Dumbbells step by 2, kettlebells by 4, sleds by 10. Dumbbell and kettlebell increments are per implement. | [Certain] for main lifts; [Likely] for the rest |
| `estimateMax` | False means never derive an e1RM from this exercise: carries, throws, holds, swings, conditioning, banded work, and added-load calisthenics. This replaces the app's `noEstimate`/`repUnit` checks. | [Certain] |
| `fatigueTags` | `heavyLower, axialLoad, lowBackFatigue, hamstringEccentric, gripHeavy, overheadShoulder, highImpact, technical, metabolic`. Each has an adjacency rule in `fatigueTags` (see §8). | [Likely] |
| `intensity` | Conditioning only. `pace` means distance with a pace target (run, ergs); `effort` means RPE or heart rate (air bike, sled, hills). | [Certain] |
| `hyroxStation`, `testType`, `note` | Hyrox station number 1-8. `testType` is `1rm` or `repMax` (hip thrust, as in the app). `note` holds caveats such as "kg per dumbbell". | [Certain] |

Each substitution entry is `{ id, reason, tierFit, focus, estimate }`:

- `tierFit` is the substitute's tier range. [Certain]
- `focus` is the substitute's focus tags. [Certain]
- `estimate` is `"ratio"` when a ratio links the two exercises (70 entries) and `"rir-discovery"` otherwise. [Certain]
- Lists are ordered closest first: same pattern and implement family, then same pattern with a different implement, then joint-friendly or home options, then cross-pattern options. [Certain]
- About a quarter of the reasons (342 of 1,304) are hand-written, mostly for the app's current lifts and accessories. The rest are generated from attribute differences: implement, spinal load, unilateral, skill demand, joint-friendly, home gym. [Certain]

Other top-level keys:

- `patterns`, `progressions` (gymnastics ladders), `hyroxStations`, `ratios`, `noRatio`, `programRules`. [Certain]
- `legacyNames` (141 keys) maps every current name and key to a library id. `legacyKinds` records which kind of legacy key each one is. [Certain]

---

## 3. Movement-pattern taxonomy

| Category | Patterns (exercise count) | Tag |
|---|---|---|
| Strength | squat (18), squat-to-overhead (4), knee-dominant-unilateral (11), hinge (14), hip-extension (10), horizontal-push (17), vertical-push (12), horizontal-pull (11), vertical-pull (10), carry (8) | [Certain] |
| Olympic | olympic-snatch (9), olympic-clean (11), olympic-jerk (2). The push press sits in vertical-push with olympic-jerk as its secondary pattern. | [Certain] |
| Core | anti-extension (7), anti-rotation (4), anti-lateral-flexion (3), trunk-flexion (7), rotational-power (4) | [Certain] |
| Isolation | calves (4), biceps (7), triceps (6), lateral-delts (5), rear-delts (4), chest-fly (3), knee-flexion (5), knee-extension (3) | [Certain] |
| Power | plyometric (12), including med-ball slams and chest passes | [Certain] |
| Conditioning | run (5), row (1), ski (2), bike (3), sled-push (3), sled-pull (4), burpee (5), jump-rope (2), complex (4) | [Certain] |
| Gymnastics | gymnastics-pull-up (4), gymnastics-muscle-up (5), gymnastics-toes-to-bar (4), gymnastics-hspu (8) | [Certain] |

Three design choices:

- Hip extension is split from hinge because the two load the spine and grip very differently. A hip thrust can replace an RDL for glute work but not a deadlift for testing. Contreras et al. 2015 found much higher gluteus maximus EMG in the hip thrust than in the back squat at 10RM loads ([doi:10.1123/jab.2014-0301](https://doi.org/10.1123/jab.2014-0301)). [Likely]
- Knee flexion and knee extension are separate patterns. The Strength + Hypertrophy and Hybrid programmes need leg curls, Nordics and leg extensions. [Certain]
- Programmes that include the Nordic hamstring exercise roughly halve hamstring injury rates: risk ratio 0.49 across 8,459 athletes (van Dyk et al. 2019, [doi:10.1136/bjsports-2018-100045](https://doi.org/10.1136/bjsports-2018-100045)). That is why the Nordic is the first hamstring substitute offered to runners. [Likely]

### Gymnastics scaling ladders (`progressions`)

Every step has a `gate`, the standard to meet before moving on. The gates are coaching heuristics. [Guessing]

| Ladder | Steps (easy → hard) | Tag |
|---|---|---|
| pull-up-strict | ring row → band-assisted → negative → strict pull-up → weighted pull-up | [Likely] |
| pull-up-kipping | kip swing → 3-5 strict reps (gate) → kipping → chest-to-bar → butterfly | [Likely] |
| muscle-up | ring support → ring dip → C2B → low-ring transition → banded bar MU → bar MU → ring MU | [Likely] |
| toes-to-bar | hollow hold → hanging knee raise → kip swing → kipping knee raise → knees-to-elbows → T2B → strict T2B | [Likely] |
| hspu | pike → box pike → wall walk → wall-facing hold → deficit pike → kick-up → negative → strict → kipping → deficit → handstand walk | [Likely] |
| double-under, push-up, dip, pistol | Short ladders | [Likely] |

- The HSPU ladder contains every stage of the app's `hspuSkill` block, so a user on that block is always somewhere on it. [Certain]
- `hspuSkill` is defined in `BLOCKS` but no programme uses it yet. [Certain]

---

## 4. Load conversion ratios

**Semantics:** `e1RM(to) ≈ ratio × e1RM(from)`. [Certain]

- The inverse direction uses `1/ratio` with the same confidence. [Certain]
- The app may chain at most two ratios and should drop one confidence level per hop. [Guessing]
- `useAs:"cap"` marks technique-limited targets. The ratio gives a ceiling, not a starting load. [Likely]
- `massBasis:"system"` means the ratio applies to body mass plus added load. [Certain]

Confidence scale:

- `high` would need several consistent direct measurements. **No ratio qualified**, so none is rated high. [Certain]
- `medium` means one direct study in trained lifters, or a long-standing coaching consensus. [Certain]
- `low` means a heuristic. [Certain]

### Ratios I trust (medium)

| From → To | Ratio (range) | Basis | Tag |
|---|---|---|---|
| deadlift → trap-bar deadlift | 1.08 (1.03-1.12) | Swinton et al. 2011: 265 ± 41 vs 245 ± 39 kg in 19 male powerlifters ([doi:10.1519/JSC.0b013e3181e73f87](https://doi.org/10.1519/JSC.0b013e3181e73f87)). Lockie et al. 2018 (JSCR 32(1):150-161) also found a higher high-handle 1RM. Low handles are probably closer to 1.00-1.05. | [Likely] |
| back squat → safety-bar squat | 0.89 (0.85-0.93) | Hecker et al. 2019: 3RM 11.3% lower with the SSB in 12 powerlifters ([doi:10.1519/JSC.0000000000002912](https://doi.org/10.1519/JSC.0000000000002912)). Measured on a 3RM, and bar camber varies by make. | [Likely] |
| bench → close-grip bench | 0.95 (0.92-0.97) | Larsen et al. 2021: 103.7 vs 108.9 kg, narrow vs medium grip, in 14 trained men ([doi:10.3389/fspor.2020.637066](https://doi.org/10.3389/fspor.2020.637066)) | [Likely] |
| bench → dumbbell bench (per dumbbell) | 0.42 (0.38-0.45) | Saeterbakken et al. 2011: dumbbell 1RM 17% below the barbell ([doi:10.1080/02640414.2010.543916](https://doi.org/10.1080/02640414.2010.543916)) | [Likely] |
| push press → push jerk / split jerk | 1.10 / 1.15 | Soriano et al. 2022: push press 1.0, push jerk 1.1, split jerk 1.2 × body mass in men; 0.8 / 0.9 / 0.9 in women ([doi:10.1519/JSC.0000000000003746](https://doi.org/10.1519/JSC.0000000000003746)) | [Likely] |
| triceps pushdown → cable overhead extension | 0.63 (0.61-0.66) | Maeo et al. 2023: overhead 1RM 34-39% lower on the same cable ([doi:10.1080/17461391.2022.2100279](https://doi.org/10.1080/17461391.2022.2100279)). Valid on the same cable station only. | [Likely] |
| back squat → front squat | 0.85 (0.80-0.90) | Coaching consensus of 80-90%. I found **no** study that reports the ratio directly. Kasovic et al. 2019 found front- and back-squat velocities weakly correlated near max ([doi:10.1519/JSC.0000000000003377](https://doi.org/10.1519/JSC.0000000000003377)). | [Likely] |
| clean → power clean, snatch → power snatch | 0.85 (0.80-0.90) | Weightlifting coaching consensus. Everett's example of a 115 lb power clean implying a 128-144 lb clean. | [Likely] |
| clean & jerk → snatch | 0.80 (0.78-0.83) | Everett (Catalyst Athletics): 78-83% | [Likely] |
| front squat → clean (cap) | 0.87 (0.80-0.90) | Everett, as reported by BarBend: proficient lifters clean 85-90% of their front squat | [Likely] for proficient lifters; a ceiling for everyone else |
| clean → clean pull, snatch → snatch pull | 1.10 (1.00-1.20) | Programming convention of 100-120% | [Likely] |

### Ratios I don't trust (low; first guesses only)

| Pair | Ratio | Why weak | Tag |
|---|---|---|---|
| deadlift → sumo | 1.00 (0.90-1.10) | Most lifters are clearly better at one style. The mechanics differ (Escamilla et al. 2000, [doi:10.1097/00005768-200007000-00013](https://doi.org/10.1097/00005768-200007000-00013)). | [Likely] that it is individual |
| strict press → push press | 1.25 (1.15-1.35) | Sources span +10% to +35%, depending on leg-drive skill | [Guessing] |
| push press → thruster; front squat → thruster | 1.00 / 0.70 | No data found | [Guessing] |
| snatch → overhead squat | 1.15 | Only for weightlifters; others are limited by mobility | [Guessing] |
| bench → incline, floor, Spoto, Larsen, Smith | 0.80 / 0.92 / 0.90 / 0.92 / 0.97 | Depend on angle, range of motion or the machine | [Guessing] |
| deadlift → RDL, SLDL, deficit, block, snatch-grip | 0.70 / 0.65 / 0.92 / 1.07 / 0.85 | Heuristics | [Guessing] |
| back squat → low-bar, pause, box, Zercher, good morning | 1.05 / 0.88 / 0.95 / 0.80 / 0.50 | Heuristics | [Guessing] |
| clean → hang clean (and the other hang variants) | 0.95 | Heuristic | [Guessing] |
| strict press → seated DB press (per DB), Z press | 0.40 / 0.85 | By analogy with the bench data | [Guessing] |
| weighted pull-up → weighted chin-up | 1.03 on system mass | Heuristic | [Guessing] |
| back squat → clean (cap) | 0.77 | Everett's back squat ≈ 125-135% of clean | [Likely] as a ceiling for proficient lifters only |

### Where no valid ratio exists (`noRatio`)

These pairs must **not** be converted. [Likely] for each reason below.

- **Squat → leg press, hack, belt, pendulum or Smith squat.**
  - Loads are machine-specific: sled angle, sled weight, counterbalance and friction all differ.
  - Leg-press loads run far above squat loads, with poor rank-order agreement.
  - Even predicting a leg-press 1RM from the leg press's own 5RM carried a 16 kg standard error (Reynolds et al. 2006, [doi:10.1519/R-15304.1](https://doi.org/10.1519/R-15304.1)).
- **Squat → any unilateral exercise.** Unilateral work is limited by balance and the rear-leg setup.
- **Deadlift → hip thrust, swing, or kettlebell/dumbbell pulls.** The limiting factor is different.
- **Bench → machine press, push-up or dip.**
  - A push-up moves only about 64% of body mass (Ebben et al. 2011, [doi:10.1519/JSC.0b013e31820c8587](https://doi.org/10.1519/JSC.0b013e31820c8587)).
  - The figure itself is [Likely], recalled rather than read from the abstract.
- **Pull-up → lat pulldown.** Pull-ups correlated only r = 0.34 with 1RM lat-pull, and the authors advise against substituting one for the other (Halet et al. 2009, [doi:10.1519/JSC.0b013e3181b338ec](https://doi.org/10.1519/JSC.0b013e3181b338ec)).
- **Olympic lift → dumbbell/kettlebell version, jump shrug or trap bar.** The skill component does not transfer.
- **Free weight ↔ cable or machine isolation.** The resistance curve changes.
- **Run ↔ any erg or elliptical.** Match duration and effort instead of pace.
- **Sled ↔ anything.** Surface friction dominates the effort.
- **Carries.** The app already refuses to estimate maxes from carries.

### What the app does when there is no ratio: RIR discovery

This uses the app's own `repPct` maths, so nothing new is introduced. [Certain]

1. **First session.** Prescribe the block's sets and reps with a target RIR one higher than the block calls for that week, and ask the user to pick a load. [Guessing]
2. **Each logged set.** Compute `e1RM = weight × (1 + (reps + RIR)/30)`, which is the inverse of `repPct`. Use only sets where reps + RIR ≤ 10-12. [Likely]
   - Reynolds et al. 2006 found prediction accuracy fell off past about 10 reps, and that no more than 10 should be used. [Likely]
   - Where RIR isn't logged, assume the block's target RIR. [Guessing]
3. **Next session.** Load = rolling e1RM (best of the last two sessions) × `repPct(reps + targetRIR)` × `loadFactor`, rounded to the exercise's `increment`. [Guessing]
4. **When the max becomes trusted.** Mark the e1RM `provisional` until two sessions agree within 5%. After that it is the exercise's max. [Guessing]

RIR self-ratings are workable for regulating load, but less accurate in novices and far from failure (Zourdos et al. 2016, [doi:10.1519/JSC.0000000000001049](https://doi.org/10.1519/JSC.0000000000001049)). So beginners should start with one extra rep in reserve. [Likely]

### Bodyweight and weighted calisthenics (`massBasis: "system"`)

- Convert on system mass: `e1RM_sys = (BM + added) × (1 + reps/30)`. [Likely]
- Bodyweight reps then follow as `reps ≈ 30 × (e1RM_sys / BM − 1)`. This is Epley on system mass, unreliable beyond about 10 reps. [Likely]
- The conversion **requires body mass, which the app does not store**. Until it does, keep the current behaviour: weighted pull-up progression from the last session, and a max only from a test single. [Certain]

---

## 5. Rule: substitution scope

**Recommendation: two scopes, with "this block" as the default for main lifts.**

**Block scope (default for main-lift slots).** [Likely]

- The swap applies to the slot, for example `powerlifting.frontSquat`, in every session and role (heavy, medium, light, volume) until the block ends.
- Block maths is a progression across weeks: the RIR curve tightens week to week and ends in a test. Swapping the lift on some days and not others would split the history across two exercises and make the test meaningless.
- High-frequency programmes such as `powerlifting` deliberately spread one lift over four sessions with heavy, medium and light roles. A swap has to move all of them together to keep that intent. [Certain] that the programme does this.

**Session scope ("today only").** [Likely]

- Use it when equipment is busy or a joint is unhappy that day.
- The logged sets belong to the substitute's own history.
- The slot's progression does not advance and is not altered.
- The day's `percent1RM` prescription is converted to a RIR target for the substitute.

**Accessory swaps default to every occurrence of that movement in the active programme.** [Guessing]

- The usual reason is equipment ("no calf machine"), and `Standing Calf Raise` appears on Monday, Wednesday and Friday. [Certain] that it does.
- Offer "this day only" as the alternative. [Guessing]

**At block end, ask "keep the swap for the next block?" rather than silently reverting.** [Guessing]

**Storage suggestion.** [Guessing]

- `STATE.swaps[programKey][slotOrAccId] = { movement, scope: "block" | "session", since, cycleStart }`.
- The slot and accessory ids (`exId`, `accId`) stay the same, so set ticks and week alignment keep working. Only `movement`, `loadMode` and the prescription source change.

---

## 6. Rule: swaps and the test week

| Situation | What the app should do | Tag |
|---|---|---|
| Block-scope swap to a `percent1RM` lift with `testType:"1rm"` (back squat, SSB, trap bar, Olympic variants) | Test the substitute as normal. The result sets **the substitute's** max only. | [Likely] |
| Block-scope swap to a `rir` lift (leg press, hack squat, dumbbell press) | Do not test a 1RM; machine and dumbbell 1RMs are unsafe or meaningless. Replace the test with a rep-max set: the heaviest clean set of 5-8 at RIR 0-1, mirroring the app's `repMax` test for hip thrust. Record it as an e1RM flagged `estimated`. | [Likely] |
| Block-scope swap to a bodyweight movement | Max-reps test, like `hspuSkill`'s "max unbroken" test. Weighted calisthenics test a heavy single as now. | [Likely] |
| Swap to a carry, throw or conditioning movement | No max test. Use a time or distance benchmark, or skip it. | [Likely] |
| Session-scope swap on the test day | The test is **postponed**, not completed. The app already lets a missed day be done later in the same Sunday-to-Sunday training week. If it can't happen, offer "skip test, keep current max": the next block starts from the unchanged max, and no PR or `testedWeek` is written. | [Certain] that the week rule exists; [Likely] for the policy |
| Synced-testing programmes (`powerlifting`, `athlete`) | A swapped slot tests its substitute on the programme's `testDays`; the other lifts test normally. | [Likely] |
| 10k time trial (`longRun` test) | Never swap it to another modality. It resets `run10k`, which drives every pace; a bike "10k" would corrupt the paces. Only postpone it. | [Certain] that paces derive from `run10k`; [Likely] for the rule |

**Never write a substitute's test into the original lift's `oneRMs` entry, and never use an e1RM derived from a ratio as a PR.** [Certain] that doing either would corrupt the history.

---

## 7. Rule: history and PR keying

1. **Key everything by library id.** [Likely]
   - `oneRMs[id]`, `prs[].lift = id`, and `log.movement = id`.
   - Keep `exerciseId` as the slot-instance id it already is.
   - `log.lift` can stay for back-compatibility, but the library id becomes the canonical key.
2. **Every exercise owns its max.** [Likely]
   - A swapped-in exercise never inherits the original lift's max.
   - Lifts that look alike have different load-velocity profiles at the individual level (Kasovic et al. 2019).
3. **Seeding is not a max.**
   - When a ratio exists, store `seedMaxes[id] = { value, fromId, ratio, confidence, date }`. [Guessing]
   - `recommendedWeight` may use the seed until the first qualifying logged set (≤10 reps) produces a real e1RM, which then replaces it. [Likely]
   - Show a label such as "estimated from your front squat". The seed never creates a PR row. [Guessing]
   - For `useAs:"cap"` ratios, start at about 80% of the capped value. [Guessing]
4. **Migration.** `legacyNames` maps all of the following to library ids: [Certain]
   - the 20 `LIFT_LABELS` keys and their labels
   - the slot keys `pullup`, `intervalRun`, `tempoRun`, `longRun`
   - the `BLOCKS` keys and block names
   - every `acc()` name and its slug (`straight-leg-deadlift` → `romanian-deadlift`, `heavy-farmers-carry` → `farmers-carry`, `db-row` → `db-row`)
   - "Barbell Complex Cycling", the HSPU skill stages, and "10k Time Trial"
   Run the migration once, rewriting `oneRMs`, `prs[].lift` and `logs[].movement`.
5. **Merge conflicts.** Two legacy keys can map to one id, for example the `weightedPullup` lift max and the Tuesday "Weighted Pull-up" accessory. In that case keep the tested max, never the higher estimate. [Likely]
6. **Implement ambiguity.** Four legacy accessories don't name their implement. [Guessing] for each mapping below.
   - "Overhead Triceps Extension" → dumbbell version
   - "Lateral Raise" → dumbbell
   - "Chest-supported Row" → dumbbell on an incline bench
   - "Standing Calf Raise" → machine
   Ask the user once during migration (see open questions).

---

## 8. Rule: swaps that break a programme's intent

Machine-readable in `programRules`. **Warn, don't block**: users know their bodies, and a blocked swap gets worked around by logging a lie. [Guessing]

- **Powerlifting.**
  - Swapping a competition lift (`back-squat`, `bench-press`/`pause-bench-press`, `deadlift`/`sumo-deadlift`) warns: "This block peaks your meet lift; the test will measure the substitute instead." [Likely]
  - Swaps within the lift's family (SSB, pause or box squat; close-grip, Spoto or Larsen bench; deficit or block pulls) carry a softer note. [Likely]
  - Accessories swap freely. [Likely]
  - The app's powerlifting programme squats with the **front squat**, while a meet uses the back squat. [Certain]
- **Hyrox.**
  - Each station maps to an ordered chain of equipment-light alternatives (`hyroxStations[].alternatives`, each with the gear it `needs`). [Certain]
  - In the last 4 weeks before a race, warn when a station is replaced by a non-station alternative, because race pacing and transitions are specific. [Guessing]
  - Station loads (Open/Pro, men/women) come from secondary sources: Red Bull's "HYROX weights overview" and PUMA's division guide. The official 2025/26 rulebook could not be fetched from this environment. [Likely]
  - Women's Open wall balls may have dropped from 100 to 75 reps for 2025/26; one source only, not verified. [Guessing]

| Station | Standard | No-equipment or low-equipment chain | Tag |
|---|---|---|---|
| 1 SkiErg | 1000 m | rower → band ski pull → air bike → burpees | [Likely] |
| 2 Sled push | 50 m; 102/152/152/202 kg | unpowered treadmill push → plate or towel push on turf → hill sprints → heavy DB walking lunges → bodyweight lunges | [Likely] |
| 3 Sled pull | 50 m; 78/103/103/153 kg | rope pull of a loaded bag → band-resisted walk-back → cable row → inverted row | [Likely] |
| 4 Burpee broad jump | 80 m | none needed; step-back burpee for low impact | [Certain] that no equipment is needed |
| 5 Row | 1000 m | SkiErg → BikeErg → air bike → duration-matched run | [Likely] |
| 6 Farmers carry | 200 m; 2×16 / 2×24 / 2×24 / 2×32 kg | dumbbells → trap bar → water jugs or loaded bags | [Likely] |
| 7 Sandbag lunges | 100 m; 10/20/20/30 kg | DB walking lunge → front-rack lunge → backpack or bodyweight lunge | [Likely] |
| 8 Wall balls | 100 reps; 4/6/6/9 kg | med-ball thruster (no target) → DB thruster → air squat | [Likely] |

The sled alternatives are approximations. Gym and brand guides offer band sprints, hill sprints, rope drags and rows, and no controlled comparison exists. [Likely]

- **Hybrid (`athlete`).**
  - Warn if more than one of the three key runs in a week is swapped to another modality. Concurrent-training benefits depend on actually running. [Guessing]
  - The 10k test is never swappable (§6). [Certain]
  - The clean warns if it leaves the olympic-clean pattern, because the programme deliberately places explosive work away from runs. [Certain] that the programme comments say so.
- **CrossFit.**
  - Scaling is expected: gymnastics follow the progressions without warnings. [Likely]
  - Olympic lifts may drop to power, hang or dumbbell versions freely below advanced. Warn only when an advanced or elite athlete leaves the lift family. [Guessing]
- **Strength + Hypertrophy.**
  - Free swaps within a pattern. [Likely]
  - Warn when a swap crosses patterns, for example replacing the only hinge with a leg curl. [Guessing]
- **All programmes.**
  - A swap that creates a `fatigueTags` adjacency conflict gets a warning. The rule text is in `fatigueTags`; for example, two `heavyLower`+`axialLoad` days in a row are flagged unless one is a programmed light role. [Guessing] for the thresholds
  - Leave 48 h between `hamstringEccentric` work and interval runs. [Guessing]
  - The powerlifting programme's own Monday-Wednesday-Friday squat and deadlift layout must not trigger warnings, so role-aware exemptions are needed. [Certain]

---

## 9. Choosing and ranking substitutes in the UI

1. **Filter.** [Likely]
   - Keep entries where the user's tier is in `tierFit`.
   - Keep entries whose `equipment` and `gear` are covered by the user's equipment profile. Bodyweight entries with no gear always pass.
   - Add an optional focus filter. With no focus chosen, keep the library's order.
2. **Show.** For each candidate, show the reason, a "keeps your max" or "new max: we'll find it" badge from `estimate`, and a "different pattern" badge when the substitute's pattern differs from the source's. [Guessing]
3. **Fallback.** If filtering empties the list, offer the next ladder step from `progressions`, or for Hyrox the first alternative whose `needs` are met. [Guessing]
4. **Tier definitions.** Use rough experience bands: beginner < 1 year of consistent training, intermediate 1-3 years, advanced 3+ years and near a plateau, elite competing. Self-reported tier should be overridable. [Guessing]

---

## 10. Validation

Validated with Node (v22):

- the JSON parses;
- ids are unique slugs;
- every enumerated field uses its vocabulary;
- every exercise has a non-empty substitution list;
- **every substitution id exists**, with no self-references or duplicates;
- every ratio, `noRatio`, progression, Hyrox and `programRules` id exists;
- no pair is both in `ratios` and in `noRatio`;
- every `index.html` name and key is in `legacyNames`: 90 names and keys scraped from `LIFT_LABELS`, `LIFT_INCREMENT`, `BLOCKS`, `PROGRAMS`, every `acc()` name and `testDays`, plus the display names' slugs.

All checks pass. [Certain]

---

## 11. Sources

PubMed records were retrieved through the PubMed connector; DOIs are linked inline above.

- Contreras et al. 2015, *J Appl Biomech*: hip thrust vs back squat EMG.
- Ebben et al. 2011, *JSCR*: push-up kinetics.
- Escamilla et al. 2000, *MSSE*: sumo vs conventional deadlift.
- Gullett et al. 2009, *JSCR*, [doi:10.1519/JSC.0b013e31818546bb](https://doi.org/10.1519/JSC.0b013e31818546bb): front vs back squat, with similar muscle recruitment and lower knee compressive forces in the front squat.
- Halet et al. 2009, *JSCR*: lat-pull vs pull-up.
- Hecker et al. 2019, *JSCR*: safety squat bar.
- Kasovic et al. 2019, *JSCR*: front/back squat and sumo/conventional kinematics.
- Larsen et al. 2021, *Front Sports Act Living*: bench grip width.
- Lockie et al. 2018, *JSCR* 32(1):150-161: hex vs conventional deadlift.
- Maeo et al. 2023, *Eur J Sport Sci*: overhead vs neutral triceps.
- Reynolds et al. 2006, *JSCR*: 1RM prediction from multiple-rep maxes.
- Saeterbakken et al. 2011, *J Sports Sci*: chest-press stability.
- Soriano et al. 2022, *JSCR*: push press, push jerk and split jerk 1RMs.
- Suchomel & Sole 2017, *J Sports Sci Med* 16(3):407-413: jump shrug and high pull vs hang power clean.
- Swinton et al. 2011, *JSCR*: hexagonal vs straight bar deadlift.
- van Dyk et al. 2019, *BJSM*: Nordic hamstring exercise meta-analysis.
- Yavuz et al. 2015, *J Sports Sci*, [doi:10.1080/02640414.2014.984240](https://doi.org/10.1080/02640414.2014.984240): front vs back squat EMG at max loads.
- Zourdos et al. 2016, *JSCR*: RIR-based RPE scale.

Coaching sources:

- Greg Everett, Catalyst Athletics: "The Olympic Lifts: Relationships & Ratios" and the "Ask Greg" column.
- BarBend: "How much should you clean in relationship to your front squat".
- Catalyst Athletics (Bondarenko): "Do We Need the Magic Front Squat to Back Squat Ratio".
- Red Bull: "HYROX weights overview".
- PUMA: "HYROX weights, repetitions and distance by division".
- Gym Group, Sports Direct, Gymshark and PureGym sled-training guides.

The Catalyst and Hyrox rulebook pages could not be opened from this environment; their figures come from search-result summaries. [Certain]

---

## 12. Open questions

1. **Powerlifting squat slot.** Should the powerlifting programme's squat be the back squat? It currently peaks the front squat, so a "competition lift" warning is ambiguous.
2. **Implements for four legacy accessories.** Which implement did users log for "Overhead Triceps Extension", "Lateral Raise", "Chest-supported Row" and "Standing Calf Raise"? Ask once at migration, or accept the dumbbell and machine defaults?
3. **Body mass.** Should the app store body mass? It is needed for system-mass conversions (weighted pull-up ↔ pull-ups ↔ chin-ups, dips) and for Hyrox wall-ball and lunge scaling.
4. **Hyrox standards.** The Hyrox loads, the 75-rep Women's Open wall-ball change and the target heights need checking against the official 2025/26 rulebook.
5. **Calorie unit.** Should `repUnit` gain `cal`? CrossFit scores air bike and rower in calories.
6. **Swap persistence.** Should a block-scope swap carry into the next block automatically, or always ask?
7. **Assigning tiers.** Self-reported, or derived from logged strength relative to body mass (which again needs body mass)?
8. **`hspuSkill`.** It is defined but unused. Which programme should run it, presumably CrossFit?
