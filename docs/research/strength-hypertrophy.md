# Powerlifting and Strength + Hypertrophy: research and programming spec

Scope: the `powerlifting` program (rebuilt) and a new `strengthHypertrophy` ("powerbuilding") program for Iron Log. Covers four experience tiers, block lengths of 4-12 weeks, and 2-7 training days a week. The swap library is out of scope: this spec only names main lifts and accessory **movement-pattern slots**.

Evidence tags on every claim:
- **[Certain]**: well established, or directly verified in a primary source or the code.
- **[Likely]**: supported by good secondary sources, consistent coach practice, or a single study.
- **[Guessing]**: my engineering judgement where the evidence runs out. These are the parameters to tune first.

Section E (the JSON) is the source of truth. The prose explains it. The JSON was checked by script: every template passes every adjacency rule at every allowed day count, and every layout is the right length.

## Key decisions

1. **Replace inverse Epley with an RTS-based table (the "RTS hybrid")** for every RIR-to-load conversion and every e1RM. Use RTS values up to 10 reps-to-failure, and an Epley-shaped tail scaled to join it above that. Inverse Epley under-loads singles to triples by 1.3-3.2 points and over-states e1RM from doubles and triples. [Likely]
2. **Week types W/D/T/X, laid out per tier and per length.** Deloads are planned at 3:1 or 4:1 from 7 weeks up for intermediates and above. Advanced and elite get a 1-2 week taper before any true max. [Likely]
3. **Tier changes the model, not only the volume.** Beginner: session-to-session linear progression and AMRAP tests. Intermediate: weekly undulating heavy/medium/light and e1RM tests. Advanced: block periodization with RPE top sets and back-offs. Elite: high-frequency blocks, daily RPE auto-regulation, two-week taper, true maxes only 2-4 times a year. [Likely]
4. **Powerlifting defaults to back squat, paused bench and deadlift.** Front squat, hip thrust and weighted pull-up become variation or accessory slots and are never maxed. [Certain for the competition rules; Likely for the training effect]
5. **Stop auto-raising the max from Epley on any working set.** Keep a smoothed training max fed only by qualifying RPE-logged sets (1-6 reps, RIR 3 or less), with weekly caps and a way down. Keep PRs as a separate record of real lifts. [Likely]

---

## A. Elite practice summary

### A1. Powerlifting

**Norwegian frequency approach (Raastad / NSF).**
- The Norwegian Frequency Project split national-level lifters into the same weekly volume spread over 3 or 6 sessions, for about 12-15 weeks. The 6-session group gained roughly 11% on squat and bench versus 5-6%, with no clear deadlift difference. [Likely] It was a conference abstract, figures were later withdrawn from the public write-up, and its duration is reported inconsistently (Nuckols, SBS; Henselmans).
- Two volume-equated 6-week replications in trained men found 3 and 6 sessions a week gave the same gains. Colquhoun 2018 measured squat, bench and deadlift 1RMs and found no group differences. Saric 2019 found the same for strength and muscle thickness. [Certain]
- Meta-analyses say most of the frequency effect on strength is a volume effect. Grgic 2018: effect size rises from 0.74 at 1×/week to 1.08 at 4+×/week, but the effect disappears in volume-equated studies. Ralston 2018: same conclusion. [Certain]
- The 2026 Pelland meta-regression finds frequency still has an identifiable effect on **strength**, but not on hypertrophy, at a given volume. [Likely]
- Norwegian team programs (coach-education material by Dietmar Wolf) squat and bench in most sessions and deadlift 2-3×/week. Average intensity is about 72-74% of 1RM, mostly RPE 6-8. [Likely]
- Takeaway: high frequency is a way to spread volume at good bar speed, not magic. It suits advanced and elite lifters with high volume needs.

**Sheiko.**
- Typical frequency: squat 2×, bench 3×, deadlift 1-2× a week. [Likely]
- Volume is counted as lifts at 50% or more of 1RM. Bench gets about 50% of lifts, squat and deadlift about 25% each. [Likely]
- Average intensity runs about 66-71% per week, with most working sets in the 70-85% zones. [Likely]
- Seminar accounts say athletes touch 100% on only about two training days in a ~14-week cycle and do not find a true 1RM in training. The competition is the test. [Likely] (secondary: Cann; JTS seminar notes; Sheiko-based programs that use ~97% of the max for calculations)

**RTS / Mike Tuchscherer.**
- Popularised the RIR-anchored RPE scale and the RPE-to-%1RM chart. [Certain] Zourdos 2016 and Helms 2016 formalised the RIR-based scale. [Certain]
- Training is built from a top set at a target RPE plus back-off work set by a load drop or "fatigue percent". Typical drops are 2-7%, or repeat sets until the top set's RPE comes back. [Likely]
- Progress is tracked by daily e1RM rather than max tests. [Likely]
- Powerlifters rate a true 1RM at about RPE 9.6-9.7 and choose loads for a target RPE accurately (Helms 2017). [Certain]
- RPE-based loading matched or slightly beat %1RM loading over 8 weeks (Helms 2018; small sample). [Likely]

**Juggernaut / Chad Wesley Smith.**
- 16 weeks of 4 waves (10s, 8s, 5s, 3s). Each wave is accumulation, intensification, realization (an AMRAP), then deload: a 3:1 structure. [Likely]
- Loads come off a training max of about 90% of the 1RM. The training max is raised from AMRAP reps above the wave's standard. [Likely]
- Takeaway: block progression plus AMRAP-driven training-max updates, with no true max testing.

**Greg Nuckols / Stronger by Science.**
- SBS's 21-week program bundle comes in "reps to failure" and "last-set RIR" versions. Each session's final set (AMRAP, or rated by RIR) adjusts the training max for the following weeks. [Likely] I could not open the official spreadsheet text.
- That is e1RM-style auto-regulation inside a fixed template.

**What competitive lifters actually do.**
- A 2025 survey of 548 powerlifters (Amdi, Spence, Helms, McGuigan): 4.25 sessions/week. Competition squat 1.64×, bench 2.48×, deadlift 1.37× per week. Most work is 1-7 reps at RPE 6-10; variations are 4-7 reps at RPE 6-8.5. 88% change their programming as a meet approaches. [Certain]
- Minimum effective dose for 1RM: 3-6 sets of 1-5 reps per lift per week, at more than 80% and RPE 7.5-9.5, over 6-12 weeks (Androulakis-Korakakis 2021). [Likely]

**How often top lifters test true 1RMs versus e1RM.**
- Most powerlifters compete only 1-3 times a year (Travis 2020). Elite coaches mostly reserve true maxes for meets. [Likely]
- In training they rely on submaximal top singles at RPE 8-9 and e1RM trends (RTS, Sheiko, SBS, Juggernaut). [Likely]
- Coach consensus in the secondary literature is "a true max no more than 2-4 times a year". [Likely]
- The current app's true max every 5-6 weeks is about 9 test weeks a year. That is 2-4 times elite practice.

**Deload placement.**
- Coaches deload every 4-6 weeks for 5-7 days, mainly by cutting sets and reps per set and keeping some intensity. Placement varies widely (Bell 2022 interviews; Bell 2023 Delphi consensus). [Likely]
- A full week off at the midpoint of a 9-week program slightly reduced lower-body strength gains and did not change hypertrophy (Coleman 2024). So a deload should cut volume, not stop training. [Likely]

**Peaking and taper length.**
- Travis 2020 systematic review: cut volume by about 30-70% (30-50% did best over two weeks), keep intensity at 85% or more or trim it slightly, use a step or exponential taper of 1-2 weeks, then 2-7 days of no or very light training. [Certain]
- NZ elite raw lifters: about a 17-day taper with ~59% less volume, intensity about 5% lower, training stopped ~3.7 days before the meet (Pritchard 2016). Croatian national lifters: about 18 days and ~50% less volume (Grgic & Mikulic 2017). [Likely]
- Deadlift is often cut 1-2 weeks out. [Likely]

**Competition lifts.** IPF events are back squat, paused bench press and deadlift. Strength gains are partly specific to the trained movement: each variation transfers, but the trained lift improves most (NSCA transfer review; Hammond 2019). [Certain for the rules; Likely for the transfer]

### A2. Hypertrophy

**Volume.**
- More weekly sets gave more growth in a graded way: at least 10 sets per muscle per week beat fewer (Schoenfeld, Ogborn & Krieger 2017). [Certain]
- About 12-20 weekly sets is a reasonable default for trained men (Baz-Valle 2022; tentative). [Likely]
- Pelland 2026, 67 studies: volume has diminishing returns, sharper for strength than for hypertrophy. Indirect sets count as 0.5 (the "fractional" method). [Likely]
- Per-session volume also shows diminishing returns (Remmert/Pelland preprint). [Likely] That supports a cap of about 10 hard sets per muscle per session. [Guessing on the exact number]

**Frequency.**
- Twice a week beat once a week when volume was not equated (Schoenfeld 2016). Volume-equated, frequency barely matters for growth (Schoenfeld, Grgic & Krieger 2019; Pelland 2026). [Certain]
- Helms's Pyramid: 2-3 sessions per muscle per week as an adherence and distribution tool. [Likely]

**Volume landmarks (Israetel / RP).**
- MV, MEV, MAV and MRV are individual. RP's model starts each mesocycle near MEV, adds sets week to week toward MRV, then deloads. [Likely]
- Per-muscle numbers (2019 guides, e.g. chest MEV 8 / MAV 12-20 / MRV 22, triceps 6 / 10-14 / 18) are in the JSON. They are starting points and some may be dated. [Likely]

**Proximity to failure.**
- Refalo 2023 meta-analysis: growth is similar with or without training to failure, with a possible non-linear link to proximity. [Likely]
- Robinson 2024 meta-regressions: hypertrophy rises as sets end closer to failure, while strength gains are similar across a wide RIR range. [Likely]
- Refalo 2024 (trained lifters): 1-2 RIR gave similar quad growth to failure, with less acute fatigue. [Likely]
- So: hypertrophy work at RIR 0-3 (isolations may reach 0), strength work at RIR 1-3. Failure on heavy compounds buys nothing extra for strength and costs 24-48 h more recovery (Moran-Navarro 2017). [Likely]

**Rep ranges.** Hypertrophy is similar across roughly 6-30 reps when sets are hard enough. Heavy loads (1-5 reps) have an edge for 1RM strength (Schoenfeld 2021, repetition-continuum review). [Likely]

**Progression.** Double progression (add reps inside a range, then add load) is viable: rep progression and load progression produced similar growth and strength over 8 weeks (Plotkin 2022). [Likely]

**Deloads.** Physique athletes deload rather than taper (Bell 2023). Deload volume by about 40-60%, and do not take a week off (Coleman 2024). [Likely]

### A3. Novice vs intermediate vs advanced progression

**The adaptation-rate model (Rippetoe & Baker, Practical Programming).** [Likely]
- Novices progress session to session.
- Intermediates progress week to week.
- Advanced lifters progress month to month or block to block.

The tier field should switch the progression engine along these lines.

**Session-to-session LP.**
- Starting Strength: 3×5, adding about 5 lb (2.5 kg) to the squat every session. [Certain]
- GZCLP: T1 runs 5×3+ → 6×2+ → 10×1+, and the rep scheme changes after a failure. T2 runs 3×10 → 3×8 → 3×6. [Likely]

**Weekly progression.**
- Texas Method: a volume day, a recovery day, and a new rep-max intensity day each week. [Likely]
- 5/3/1: a 90% training max, a 3-week wave plus deload, AMRAP top sets, and +2.5 kg upper / +5 kg lower per cycle. [Likely]

**Block periodization.** Accumulation → transmutation (intensification) → realization is standard in elite strength coaching (Issurin; Juggernaut; RTS blocks). [Likely]

**Should beginners do 1RM tests?**
- 1RM testing is safe across populations, and its test-retest reliability is high on average (Grgic 2020 review). [Certain]
- But untrained people's squat 1RM can take 3-4 familiarisation sessions to stabilise. [Likely]
- Novices rate a true max at a lower RPE than experienced lifters (bench: 9.35 vs 9.86; Ormsbee 2019), so their RPE is less reliable near maximum. [Likely]
- LP needs no 1RM at all. [Certain]
- Recommendation: beginners do an AMRAP or rep-max test and get an e1RM, not a true 1RM. [Likely]

**RIR accuracy.**
- People under-predict reps to failure by about 1 rep on average, with huge spread. Predictions are better close to failure and at low reps (Halperin 2022). Training status was not a clear moderator. [Likely]
- In a squat set to failure at 70% (about 16 reps), trained men's RIR calls were off by 5.2 reps at a called RPE 5, 3.7 at RPE 7, and 2.1 at RPE 9 (Zourdos 2021). [Certain]
- That is why e1RM uses only sets of 6 reps or fewer at RIR 3 or less.
- So RPE drives load selection only from intermediate up, and beginners log RPE for learning. [Guessing]

### A4. RPE/RIR to %1RM: RTS chart vs inverse Epley

The app uses `repPct(n) = 1 / (1 + n/30)` with n = reps + RIR (index.html:207). That is inverse Epley. The RTS chart is a single sequence indexed by the same n: RPE 10 at 3 reps equals RPE 8 at 1 rep, 92.2%. [Certain]

| n = reps + RIR | RTS | Inverse Epley | Epley minus RTS | Recommended (RTS hybrid) |
|---|---|---|---|---|
| 1 | 100.0 | 96.8 | -3.2 | 100.0 |
| 1.5 | 97.8 | 95.2 | -2.6 | 97.8 |
| 2 | 95.5 | 93.8 | -1.8 | 95.5 |
| 2.5 | 93.9 | 92.3 | -1.6 | 93.9 |
| 3 | 92.2 | 90.9 | -1.3 | 92.2 |
| 3.5 | 90.7 | 89.6 | -1.1 | 90.7 |
| 4 | 89.2 | 88.2 | -1.0 | 89.2 |
| 5 | 86.3 | 85.7 | -0.6 | 86.3 |
| 6 | 83.7 | 83.3 | -0.4 | 83.7 |
| 7 | 81.1 | 81.1 | 0.0 | 81.1 |
| 8 | 78.6 | 78.9 | +0.3 | 78.6 |
| 9 | 76.2 | 76.9 | +0.7 | 76.2 |
| 10 | 73.9 | 75.0 | +1.1 | 73.9 |
| 11 | 70.7 | 73.2 | +2.5 | 72.1 |
| 12 | 68.0 | 71.4 | +3.4 | 70.4 |
| 13 | 65.3 | 69.8 | +4.5 | 68.7 |
| 14 | 62.6 | 68.2 | +5.6 | 67.2 |
| 15 | 59.9 | 66.7 | +6.8 | 65.7 |
| 16 | - | 65.2 | - | 64.3 |
| 18 | - | 62.5 | - | 61.6 |
| 20 | - | 60.0 | - | 59.1 |

**What the data says.**
- At n = 1, inverse Epley says a true single is 96.8% of the max. That is wrong by definition. [Certain]
- From 1 to 3 reps, inverse Epley sits 1.3-3.2 points under RTS. It under-loads heavy singles, doubles and triples, so a set prescribed at RIR 1 actually lands at about RIR 1.5-2. [Certain arithmetic; Likely on the effect]
- Used the other way, Epley over-states the e1RM from a 2-rep max by about 1.9% and from a 3-rep max by about 1.4%. [Certain arithmetic]
- Above about 10 reps, RTS falls much faster than Epley. Nuzzo 2024 meta-regression (269 studies, ~7,000 people): about 5 reps at 90% and about 15 at 70% (bench: ~4, ~8.8 at 80%, ~14 at 70%). Between-person SD is about 2.5 reps at 80% and 4.4 at 60%. [Certain]
- At high reps, then, real people do more reps at a given % than either chart predicts, and Epley's tail is closer than RTS's. [Likely]

**Recommendation: the "RTS hybrid".** [Likely]
- n ≤ 1: 100%.
- 1 < n ≤ 10: RTS values, interpolated linearly between half-steps.
- n > 10: `0.9853 / (1 + min(n,20)/30)`, which is Epley scaled to meet RTS exactly at n = 10 (73.9%).
- The same function inverts to e1RM: `load / (pct(reps + RIR) × loadFactor)`.
- Because of the person-to-person spread, take e1RMs only from sets of 1-6 reps, where every method agrees within about 1-2%.

The full RTS grid, by RPE row and reps column, is in the JSON as `rpeTable.rtsGrid` for the UI.

### A5. Effective training days

| Tier | Strength floor | Hypertrophy floor | Useful ceiling |
|---|---|---|---|
| Beginner | 2 full-body sessions progress novices (ACSM 2009: 2-3 d/wk) [Certain] | 2 [Likely] | 4: LP needs 48 h between lower sessions, and beginners gain little from more [Likely] |
| Intermediate | 3: each lift 2×/week is needed to fit 8-16 hard sets under the per-session cap [Likely] | 3 [Likely] | 5 [Likely] |
| Advanced | 3 (lifters can maintain on less; METD) [Likely] | 3 [Likely] | 6: Norwegian-style splitting [Likely] |
| Elite | 4: volume needs exceed what fits in 3 sessions [Likely] | 4 [Likely] | 7 only with one recovery-only day [Guessing] |

---

## B. Per tier, per program

### B0. Shared machinery

**Week types** [Likely; parameters Guessing]
- **W, loading week.** Phases are distributed across W weeks only, using the existing `distributeWeeks()`. Each phase carries its own RIR ramp, so RIR resets a little at each phase change. That avoids the old curve's habit of front-loading easy weeks and back-loading near-failure weeks.
- **D, deload.** Sets × 0.5 (minimum 2), same reps, RIR = top-set or phase RIR + 3, no top set, accessories × 0.5 at RIR 3 or more. It cuts volume, not frequency (Bell 2023; Coleman 2024).
- **T, taper.** Sets × 0.5. Intensity is held: a top single at RPE 8, back-offs at RIR 3. Elite TT means the first T is at × 0.7 with a single at RPE 8.5, and the second is an opener single at RPE 7.5 (~91%) 5-7 days out. In a true-max block, the last heavy deadlift is at least 10 days before the test (Travis 2020).
- **X, test week.** Non-test sessions are light. The test day follows `testProtocols`.

**Layouts and phase allocation for every length.** Phase columns are the W-weeks given to phases 1/2/3 in order (accumulation / strength / intensification, or the program's equivalents). Beginners have no phases; they run LP until a stall.

| Tier | L | Layout | W weeks per phase | Deload weeks | Taper weeks | Test |
|---|---|---|---|---|---|---|
| beginner | 4 | `WWWX` | LP (session to session) | - | - | 4 |
| beginner | 5 | `WWWWX` | LP (session to session) | - | - | 5 |
| beginner | 6 | `WWWWWX` | LP (session to session) | - | - | 6 |
| beginner | 7 | `WWWWWWX` | LP (session to session) | - | - | 7 |
| beginner | 8 | `WWWWWWWX` | LP (session to session) | - | - | 8 |
| beginner | 9 | `WWWWWDWWX` | LP (session to session) | 6 | - | 9 |
| beginner | 10 | `WWWWWDWWWX` | LP (session to session) | 6 | - | 10 |
| beginner | 11 | `WWWWWWDWWWX` | LP (session to session) | 7 | - | 11 |
| beginner | 12 | `WWWWWWDWWWWX` | LP (session to session) | 7 | - | 12 |
| intermediate | 4 | `WWWX` | 1 / 1 / 1 | - | - | 4 |
| intermediate | 5 | `WWWWX` | 2 / 1 / 1 | - | - | 5 |
| intermediate | 6 | `WWWWWX` | 2 / 2 / 1 | - | - | 6 |
| intermediate | 7 | `WWWDWWX` | 2 / 2 / 1 | 4 | - | 7 |
| intermediate | 8 | `WWWDWWWX` | 3 / 2 / 1 | 4 | - | 8 |
| intermediate | 9 | `WWWWDWWWX` | 3 / 3 / 1 | 5 | - | 9 |
| intermediate | 10 | `WWWWDWWWWX` | 4 / 3 / 1 | 5 | - | 10 |
| intermediate | 11 | `WWWDWWWDWWX` | 4 / 3 / 1 | 4, 8 | - | 11 |
| intermediate | 12 | `WWWDWWWDWWWX` | 4 / 4 / 1 | 4, 8 | - | 12 |
| advanced | 4 | `WWWX` | 1 / 1 / 1 | - | - | 4 |
| advanced | 5 | `WWWWX` | 2 / 1 / 1 | - | - | 5 |
| advanced | 6 | `WWWWTX` | 2 / 1 / 1 | - | 5 | 6 |
| advanced | 7 | `WWWDWWX` | 2 / 2 / 1 | 4 | - | 7 |
| advanced | 8 | `WWWDWWTX` | 2 / 2 / 1 | 4 | 7 | 8 |
| advanced | 9 | `WWWWDWWTX` | 3 / 2 / 1 | 5 | 8 | 9 |
| advanced | 10 | `WWWWDWWWTX` | 3 / 3 / 1 | 5 | 9 | 10 |
| advanced | 11 | `WWWWDWWWWTX` | 4 / 3 / 1 | 5 | 10 | 11 |
| advanced | 12 | `WWWDWWWDWWTX` | 4 / 3 / 1 | 4, 8 | 11 | 12 |
| elite | 4 | `WWWX` | 1 / 1 / 1 | - | - | 4 |
| elite | 5 | `WWWTX` | 1 / 1 / 1 | - | 4 | 5 |
| elite | 6 | `WWWWTX` | 2 / 1 / 1 | - | 5 | 6 |
| elite | 7 | `WWWDWTX` | 2 / 1 / 1 | 4 | 6 | 7 |
| elite | 8 | `WWWDWWTX` | 2 / 2 / 1 | 4 | 7 | 8 |
| elite | 9 | `WWWDWWWTX` | 3 / 2 / 1 | 4 | 8 | 9 |
| elite | 10 | `WWWDWWWTTX` | 3 / 2 / 1 | 4 | 8, 9 | 10 |
| elite | 11 | `WWWDWWWWTTX` | 3 / 3 / 1 | 4 | 9, 10 | 11 |
| elite | 12 | `WWWWDWWWWTTX` | 4 / 3 / 1 | 5 | 10, 11 | 12 |

Deload rhythm: intermediates run 3:1 or 4:1. Advanced lifters run 3:1 or 4:1 plus a T before X from 6 weeks. Elite lifters run 3:1 (4:1 at 12 weeks), with a two-week TT from 10 weeks. Beginners get no planned deload up to 8 weeks and one light week in 9-12 week blocks. Their real "deload" is the LP reset on a stall. [Likely for the rhythms; Guessing for exact positions]

**True-max option.** If a true 1RM is chosen and the week before X is a W, that W becomes a T. This is allowed only for intermediate (opt-in) and advanced lifters on blocks of 8+ weeks, for elite always, and never more than once per 12 weeks. [Likely]

**Roles** (replace `roleRir`, index.html:787) [Likely; numbers Guessing]
- heavy: the phase prescription, either straight sets or a top set plus back-offs.
- medium: max(2, heavy sets − 1) straight sets at the back-off reps, RIR = clamp(heavy RIR + 2, 3, 4), so always RPE 6-7.
- light: 3 sets of min(reps, 3) at RIR = clamp(heavy RIR + 4, 5, 7), capped at 75% of the training max. Technique and speed only.
- volume: the block's `volume` scheme × the variant's loadFactor.

**Training max (TM) and e1RM** (replaces `applyPrIfBeaten` on main lifts)
- A qualifying set is heavy, test or top-set role, 1-6 reps, RPE logged (or an AMRAP), and RIR 3 or less. Its e1RM is `load / (pct(reps+RIR) × loadFactor)`.
- TM moves toward the median of the last 3 qualifying sessions within 21 days.
- Raises are capped at +2.5%/week (lower body) and +2%/week (upper body). TM falls only when the median sits more than 3% below TM, by at most 5% per update.
- Tests set TM directly. The PR list records real lifts only. [Likely for the approach; Guessing for constants. Daily e1RM noise of 3-7% is commonly reported, which is why it uses a median.]

### B1. Powerlifting

Main lifts: back squat, paused bench press, deadlift (competition stance), plus overhead press as a secondary lift that is never true-maxed. Variation slots are `squatVariation` (default paused squat, loadFactor 0.90; front squat 0.82), `benchVariation` (close-grip paused 0.93) and `hingeVariation` (RDL 0.70; deficit 0.90). These are filled by the swap library. [Likely for the factors]

Accessories run on double progression, 8-12 (or 10-20) reps at RIR 1-2, with no e1RM. Hip thrust and weighted pull-up become the `hipExtension` and `verticalPull` slots.

**Beginner**

| | |
|---|---|
| Progression model | Session-to-session LP on (lift, role) tracks. T1 (heavy) stages 3×5+ → 4×3+ → 6×2+ (deadlift 2×5 → 3×3 → 5×2). T2 (volume) 3×10 → 3×8 → 3×6. Start at pct(reps + 3) × e1RM. Add 5 kg lower / 2.5 kg upper each session (2.5 / 1.25 kg after the first stall). Adapted from SS and GZCLP. [Likely] |
| Frequency | Squat 2×, bench 2-3×, deadlift 1×, OHP 0-2× (2-4 days). [Likely] |
| Weekly hard sets | Squat 6-10, bench 6-10, hinge 3-5, upper-back pulls 6-10. [Guessing within Likely ranges] |
| Intensity / RIR | RIR is not used to set load. Loads come from the last session. Sets start about RIR 3 and drift toward RIR 0-1 as LP runs out. The last-set AMRAP stops at technical failure. RPE is logged to train the skill. [Likely] |
| Block by length | Layout row "beginner". No planned deload up to 8 weeks. One light week (week 6 or 7) in 9-12 week blocks. [Guessing] |
| Test | AMRAP at the current T1 load plus one increment, giving an e1RM (valid for 3-10 reps). No true 1RM. [Likely] |
| Auto-regulation | Hit all reps: add the increment. First miss: repeat the load. Second miss: move to the next stage at the same load. Miss on the final stage: AMRAP retest, then restart stage 1 at 0.9 × the last good stage-1 load. In the first 3 weeks, an AMRAP 5+ reps over target doubles the increment once. After two full resets on a lift, suggest moving to intermediate. [Likely: GZCLP/SS rules; Guessing on the fast start] |

**Intermediate (`plWeekly`)**

| | |
|---|---|
| Progression model | Weekly undulating heavy / medium / light, off a TM. Phases: accumulation 4×6 at RIR 3→2 (share 2) → strength 4-5×4 at RIR 3→1.5 (share 2) → intensification: a single at RPE 8, then 4×2 at RIR 2.5→1.5 (share 1). Deadlift does one set fewer. [Likely: Texas, 5/3/1, Juggernaut, Sheiko intensities] |
| Frequency | Squat 2-3×, bench 3-4×, deadlift 1× plus hip extension, OHP 1×. Matches the survey means: squat 1.6, bench 2.5, deadlift 1.4. [Likely] |
| Weekly hard sets | Squat 8-14, bench 10-16, hinge 4-8, pulls 10-15. [Guessing] |
| Intensity / RIR | Heavy 76-92% at RIR 1.5-3. Medium RIR 3-4. Light RIR 5-7 at 75% or less. Variations at RIR 3→2. Never RIR 0 on competition lifts. [Likely: Robinson 2024; Amdi 2025] |
| Block by length | Layout row "intermediate". Full week-by-week in B3. |
| Test | Top single at RPE 8.5-9 in X week, giving an e1RM that sets the TM. True 1RM is opt-in for blocks of 8+ weeks, at least 12 weeks apart, and turns the last W into a T. [Likely] |
| Auto-regulation | First work set's RPE vs target: each RPE point off changes the remaining sets by 3% (lower) or 2.5% (upper). Missed reps on heavy: finish at −5% and hold next week's load. Two bad heavy sessions in a row, or a session e1RM 5%+ under TM: bring the deload forward. A set that flies raises the TM through the e1RM rule. [Likely: RTS; constants Guessing] |

**Advanced (`plBlock`)**

| | |
|---|---|
| Progression model | Block periodization with RTS-style top sets. Accumulation: top 1×5 at RIR 3→2, back-offs 3-4×5 at −5% (share 2). Transmutation: top 1×3 at RIR 2.5→1.5, back-offs 3-4×3 at −5% (share 2). Realization: top single at RPE 8→9, back-offs 3×2 at −10% (share 1). Load is chosen by RPE on the day; the planned % is a guide. [Likely] |
| Frequency | Squat 2-4×, bench 3-5×, deadlift 1-2× (a hinge variation at 5-6 days), OHP 1×. [Likely] |
| Weekly hard sets | Squat 10-18, bench 12-22, hinge 5-10, pulls 12-18. [Guessing] |
| Intensity / RIR | Top sets 79-95% at RIR 1-3. Back-offs fresh at about RIR 3.5-5, ending about RIR 2-3 by the last set. Medium RIR 3-4. Light RIR 5-7. [Likely] |
| Block by length | Layout row "advanced". A T comes before X from 6 weeks. |
| Test | e1RM top single by default. A true 1RM in meet order is allowed when L ≥ 8 and at least 12 weeks have passed since the last one: about 3-4 a year. [Likely] |
| Auto-regulation | Missed top set: −5-7%, then back-offs. Top set ≥ 1.5 RPE under target: one more top set at +2.5% (upper) or +5% (lower). Two misses in a row, or 5% under TM: reactive deload. [Likely] |

**Elite (`plElite`)**

| | |
|---|---|
| Progression model | High-frequency blocks, daily RPE. Accumulation: top 1×4 at RIR 3→2, back-offs 4-5×4 at −6%. Strength: top 1×2 at RIR 2.5→1.5, back-offs 4-5×3 at −7%. Peak: top single at RPE 8→9, back-off singles at −8%. Optional "repeat to RPE" back-offs (RTS). Elite PL is individual, so the app's job is the structure plus logging. [Likely] |
| Frequency | Squat 3-4×, bench 4-6×, deadlift 1-2×, OHP 1×. Norwegian/Sheiko-style. [Likely] |
| Weekly hard sets | Squat 12-24, bench 15-30, hinge 6-12, pulls 12-20; individual MRV. [Guessing] |
| Intensity / RIR | Most volume at RPE 6-8, top sets at RPE 7-9, no training failure. [Likely: Norwegian averages ~72-74%; Sheiko 70-85% zones] |
| Block by length | Layout row "elite": 3:1, with a T from 5 weeks and TT from 10. |
| Test | e1RM by default. A true 1RM only on a meet date or at the end of a peaking block (TT X), 2-4 a year, in meet order: opener 90-92%, second 95-97%, third by the second's RPE. [Likely] |
| Auto-regulation | As advanced, plus repeat-to-RPE back-offs and readiness-driven deloads. [Likely] |

### B2. Strength + Hypertrophy

Main lifts: back squat, bench press (touch-and-go allowed), deadlift, overhead press. A hinge variation (RDL) is a programmed volume slot. Everything else is a pattern accessory on double progression (`doubleProgression` in the JSON): 8-12 or 10-20 reps at RIR 1-2, with isolations' last set at RIR 0. [Likely]

**Beginner (`shLinearT1` + `linearT2`)**

| | |
|---|---|
| Progression model | LP on main lifts: T1 3×6+ → 3×5+ → 4×3+; T2 3×10 → 3×8 → 3×6. Accessories on double progression. [Likely: PHUL/5x5-style powerbuilding starters, GZCLP] |
| Frequency | Each main lift 1-2×; each muscle about 2× via accessories at 3+ days. [Likely] |
| Weekly hard sets | 8-12 per muscle. Novices respond to modest volume. [Likely] |
| Intensity / RIR | Main lifts as PL beginner. Accessories RIR 1-2. [Likely] |
| Block / test / auto-regulation | As PL beginner. AMRAP test, no true 1RM. |

**Intermediate (`shWeekly`)**

| | |
|---|---|
| Progression model | Weekly progression on the heavy lift: 4×6 at RIR 3→2 → 4×5 at RIR 2.5→1.5 → 4×4 at RIR 2.5→1.5. The volume role is 3×10→8 at RIR 3→1. Accessories on double progression with an RIR wave (2 → 1 → 0 on the last set of isolations in the wave's last week). [Likely: Helms Pyramid intermediate model] |
| Frequency | Squat 2×, bench 2×, hinge 2× (one RDL), OHP 1-2×. Every muscle 2×. [Likely] |
| Weekly hard sets | 10-16 per muscle, fitted with `fitRule`. [Likely: Schoenfeld 2017; Baz-Valle 2022] |
| Intensity / RIR | Heavy 76-85% at RIR 1.5-3. Volume and accessories RIR 0-3. [Likely: Robinson 2024; Refalo 2024] |
| Block by length | Layout row "intermediate". |
| Test | Top triple at RPE 9, giving an e1RM. [Likely] |
| Auto-regulation | As PL intermediate for main lifts; double-progression rules for accessories. |

**Advanced (`shBlock`)**

| | |
|---|---|
| Progression model | Hypertrophy block, then strength, then realization. Main lift: top 1×6 → 1×4 → 1×2 at RIR 2→1, back-offs at −5/−6/−10%. Accessory sets ramp from 0.8× to 1.3× of the template across each wave (MEV → MAV), then fall to 0.7× in realization. [Likely: RP mesocycle model] |
| Frequency | Main lifts 2×, every muscle 2-3×. [Likely] |
| Weekly hard sets | 12-20 per muscle, ramped. [Likely] |
| Intensity / RIR | Top sets RIR 1-2. Back-offs and accessories RIR 0-3. [Likely] |
| Block by length | Layout row "advanced". |
| Test | Top triple at RPE 9 (e1RM). [Likely] |
| Auto-regulation | Stop a muscle's ramp when its reps fall 2+ below last week at the same load and RIR, or when it is still sore at its next session. Repeated, take the D early. [Likely: RP] |

**Elite (`shElite`)**

| | |
|---|---|
| Progression model | `shBlock` plus specialization. 1-2 priority muscles ramp +2 sets/week from the low end of MAV toward MRV (16-24 sets). The others sit at maintenance (4-8). Rotate priorities every 2 blocks. [Likely: RP specialization; Guessing on rotation] |
| Frequency | Priority muscles 3×, others 2×. [Likely] |
| Everything else | As advanced. |

### B3. Week-by-week heavy prescriptions at every length

These are generated by the reference implementation in section E from the JSON. Format: phase, then `top1xR@RIR(%)`, then back-off sets `SxR@RIR(%)`. A `~RIR` is the implied fresh RIR of the back-off load; fatigue across the sets makes the last ones about 1-2 RIR harder. D, T and X are deload, taper and test. Percentages are of TM, using the RTS hybrid. Medium and light days derive from these rows by the role rules.

```
block plWeekly intermediate (L, layout, weeks)
 4 WWWX         accum:4x6@RIR2.5(77.4) | stren:4x4@RIR2.5(82.4) | inten:top1x1@RIR2(92.2) + 4x2@RIR2(89.2) | X:test
 5 WWWWX        accum:4x6@RIR3(76.2) | accum:4x6@RIR2(78.6) | stren:4x4@RIR2.5(82.4) | inten:top1x1@RIR2(92.2) + 4x2@RIR2(89.2) | X:test
 6 WWWWWX       accum:4x6@RIR3(76.2) | accum:4x6@RIR2(78.6) | stren:4x4@RIR3(81.1) | stren:5x4@RIR1.5(85.0) | inten:top1x1@RIR2(92.2) + 4x2@RIR2(89.2) | X:test
 7 WWWDWWX      accum:4x6@RIR3(76.2) | accum:4x6@RIR2(78.6) | stren:4x4@RIR3(81.1) | D:2x4@RIR6(74%) | stren:5x4@RIR1.5(85.0) | inten:top1x1@RIR2(92.2) + 4x2@RIR2(89.2) | X:test
 8 WWWDWWWX     accum:4x6@RIR3(76.2) | accum:4x6@RIR2.5(77.4) | accum:4x6@RIR2(78.6) | D:2x6@RIR5(72%) | stren:4x4@RIR3(81.1) | stren:5x4@RIR1.5(85.0) | inten:top1x1@RIR2(92.2) + 4x2@RIR2(89.2) | X:test
 9 WWWWDWWWX    accum:4x6@RIR3(76.2) | accum:4x6@RIR2.5(77.4) | accum:4x6@RIR2(78.6) | stren:4x4@RIR3(81.1) | D:2x4@RIR6(74%) | stren:5x4@RIR2.5(82.4) | stren:5x4@RIR1.5(85.0) | inten:top1x1@RIR2(92.2) + 4x2@RIR2(89.2) | X:test
10 WWWWDWWWWX   accum:4x6@RIR3(76.2) | accum:4x6@RIR2.5(77.4) | accum:4x6@RIR2.5(77.4) | accum:4x6@RIR2(78.6) | D:2x6@RIR5(72%) | stren:4x4@RIR3(81.1) | stren:5x4@RIR2.5(82.4) | stren:5x4@RIR1.5(85.0) | inten:top1x1@RIR2(92.2) + 4x2@RIR2(89.2) | X:test
11 WWWDWWWDWWX  accum:4x6@RIR3(76.2) | accum:4x6@RIR2.5(77.4) | accum:4x6@RIR2.5(77.4) | D:2x6@RIR5.5(71%) | accum:4x6@RIR2(78.6) | stren:4x4@RIR3(81.1) | stren:5x4@RIR2.5(82.4) | D:3x4@RIR5.5(75%) | stren:5x4@RIR1.5(85.0) | inten:top1x1@RIR2(92.2) + 4x2@RIR2(89.2) | X:test
12 WWWDWWWDWWWX accum:4x6@RIR3(76.2) | accum:4x6@RIR2.5(77.4) | accum:4x6@RIR2.5(77.4) | D:2x6@RIR5.5(71%) | accum:4x6@RIR2(78.6) | stren:4x4@RIR3(81.1) | stren:5x4@RIR2.5(82.4) | D:3x4@RIR5.5(75%) | stren:5x4@RIR2(83.7) | stren:5x4@RIR1.5(85.0) | inten:top1x1@RIR2(92.2) + 4x2@RIR2(89.2) | X:test

block plBlock advanced (L, layout, weeks)
 4 WWWX         accum:top1x5@RIR2.5(79.9) + 3x5@~RIR4.5(75.9) | trans:top1x3@RIR2(86.3) + 3x3@~RIR4(82.0) | reali:top1x1@RIR1.5(93.9) + 3x2@~RIR4(84.5) | X:test
 5 WWWWX        accum:top1x5@RIR3(78.6) + 3x5@~RIR5(74.7) | accum:top1x5@RIR2(81.1) + 4x5@~RIR4(77.0) | trans:top1x3@RIR2(86.3) + 3x3@~RIR4(82.0) | reali:top1x1@RIR1.5(93.9) + 3x2@~RIR4(84.5) | X:test
 6 WWWWTX       accum:top1x5@RIR3(78.6) + 3x5@~RIR5(74.7) | accum:top1x5@RIR2(81.1) + 4x5@~RIR4(77.0) | trans:top1x3@RIR2(86.3) + 3x3@~RIR4(82.0) | reali:top1x1@RIR1.5(93.9) + 3x2@~RIR4(84.5) | T:1@RIR2(92%) vol x0.5 | X:test
 7 WWWDWWX      accum:top1x5@RIR3(78.6) + 3x5@~RIR5(74.7) | accum:top1x5@RIR2(81.1) + 4x5@~RIR4(77.0) | trans:top1x3@RIR2.5(85.0) + 3x3@~RIR4.5(80.8) | D:2x3@RIR5.5(77%) | trans:top1x3@RIR1.5(87.8) + 4x3@~RIR3.5(83.4) | reali:top1x1@RIR1.5(93.9) + 3x2@~RIR4(84.5) | X:test
 8 WWWDWWTX     accum:top1x5@RIR3(78.6) + 3x5@~RIR5(74.7) | accum:top1x5@RIR2(81.1) + 4x5@~RIR4(77.0) | trans:top1x3@RIR2.5(85.0) + 3x3@~RIR4.5(80.8) | D:2x3@RIR5.5(77%) | trans:top1x3@RIR1.5(87.8) + 4x3@~RIR3.5(83.4) | reali:top1x1@RIR1.5(93.9) + 3x2@~RIR4(84.5) | T:1@RIR2(92%) vol x0.5 | X:test
 9 WWWWDWWTX    accum:top1x5@RIR3(78.6) + 3x5@~RIR5(74.7) | accum:top1x5@RIR2.5(79.9) + 4x5@~RIR4.5(75.9) | accum:top1x5@RIR2(81.1) + 4x5@~RIR4(77.0) | trans:top1x3@RIR2.5(85.0) + 3x3@~RIR4.5(80.8) | D:2x3@RIR5.5(77%) | trans:top1x3@RIR1.5(87.8) + 4x3@~RIR3.5(83.4) | reali:top1x1@RIR1.5(93.9) + 3x2@~RIR4(84.5) | T:1@RIR2(92%) vol x0.5 | X:test
10 WWWWDWWWTX   accum:top1x5@RIR3(78.6) + 3x5@~RIR5(74.7) | accum:top1x5@RIR2.5(79.9) + 4x5@~RIR4.5(75.9) | accum:top1x5@RIR2(81.1) + 4x5@~RIR4(77.0) | trans:top1x3@RIR2.5(85.0) + 3x3@~RIR4.5(80.8) | D:2x3@RIR5.5(77%) | trans:top1x3@RIR2(86.3) + 4x3@~RIR4(82.0) | trans:top1x3@RIR1.5(87.8) + 4x3@~RIR3.5(83.4) | reali:top1x1@RIR1.5(93.9) + 3x2@~RIR4(84.5) | T:1@RIR2(92%) vol x0.5 | X:test
11 WWWWDWWWWTX  accum:top1x5@RIR3(78.6) + 3x5@~RIR5(74.7) | accum:top1x5@RIR2.5(79.9) + 4x5@~RIR4.5(75.9) | accum:top1x5@RIR2.5(79.9) + 4x5@~RIR4.5(75.9) | accum:top1x5@RIR2(81.1) + 4x5@~RIR4(77.0) | D:2x5@RIR5(74%) | trans:top1x3@RIR2.5(85.0) + 3x3@~RIR4.5(80.8) | trans:top1x3@RIR2(86.3) + 4x3@~RIR4(82.0) | trans:top1x3@RIR1.5(87.8) + 4x3@~RIR3.5(83.4) | reali:top1x1@RIR1.5(93.9) + 3x2@~RIR4(84.5) | T:1@RIR2(92%) vol x0.5 | X:test
12 WWWDWWWDWWTX accum:top1x5@RIR3(78.6) + 3x5@~RIR5(74.7) | accum:top1x5@RIR2.5(79.9) + 4x5@~RIR4.5(75.9) | accum:top1x5@RIR2.5(79.9) + 4x5@~RIR4.5(75.9) | D:2x5@RIR5.5(73%) | accum:top1x5@RIR2(81.1) + 4x5@~RIR4(77.0) | trans:top1x3@RIR2.5(85.0) + 3x3@~RIR4.5(80.8) | trans:top1x3@RIR2(86.3) + 4x3@~RIR4(82.0) | D:2x3@RIR5(79%) | trans:top1x3@RIR1.5(87.8) + 4x3@~RIR3.5(83.4) | reali:top1x1@RIR1.5(93.9) + 3x2@~RIR4(84.5) | T:1@RIR2(92%) vol x0.5 | X:test

block plElite elite (L, layout, weeks)
 4 WWWX         accum:top1x4@RIR2.5(82.4) + 4x4@~RIR4.5(77.5) | stren:top1x2@RIR2(89.2) + 4x3@~RIR3.5(83.0) | peak:top1x1@RIR1.5(93.9) + 3x1@~RIR4(86.4) | X:test
 5 WWWTX        accum:top1x4@RIR2.5(82.4) + 4x4@~RIR4.5(77.5) | stren:top1x2@RIR2(89.2) + 4x3@~RIR3.5(83.0) | peak:top1x1@RIR1.5(93.9) + 3x1@~RIR4(86.4) | T:1@RIR2.5(91%) vol x0.5 | X:test
 6 WWWWTX       accum:top1x4@RIR3(81.1) + 4x4@~RIR5(76.2) | accum:top1x4@RIR2(83.7) + 5x4@~RIR4(78.7) | stren:top1x2@RIR2(89.2) + 4x3@~RIR3.5(83.0) | peak:top1x1@RIR1.5(93.9) + 3x1@~RIR4(86.4) | T:1@RIR2.5(91%) vol x0.5 | X:test
 7 WWWDWTX      accum:top1x4@RIR3(81.1) + 4x4@~RIR5(76.2) | accum:top1x4@RIR2(83.7) + 5x4@~RIR4(78.7) | stren:top1x2@RIR2(89.2) + 4x3@~RIR3.5(83.0) | D:2x3@RIR5(79%) | peak:top1x1@RIR1.5(93.9) + 3x1@~RIR4(86.4) | T:1@RIR2.5(91%) vol x0.5 | X:test
 8 WWWDWWTX     accum:top1x4@RIR3(81.1) + 4x4@~RIR5(76.2) | accum:top1x4@RIR2(83.7) + 5x4@~RIR4(78.7) | stren:top1x2@RIR2.5(87.8) + 4x3@~RIR4(81.7) | D:2x3@RIR5.5(77%) | stren:top1x2@RIR1.5(90.7) + 5x3@~RIR3(84.4) | peak:top1x1@RIR1.5(93.9) + 3x1@~RIR4(86.4) | T:1@RIR2.5(91%) vol x0.5 | X:test
 9 WWWDWWWTX    accum:top1x4@RIR3(81.1) + 4x4@~RIR5(76.2) | accum:top1x4@RIR2.5(82.4) + 5x4@~RIR4.5(77.5) | accum:top1x4@RIR2(83.7) + 5x4@~RIR4(78.7) | D:3x4@RIR5(76%) | stren:top1x2@RIR2.5(87.8) + 4x3@~RIR4(81.7) | stren:top1x2@RIR1.5(90.7) + 5x3@~RIR3(84.4) | peak:top1x1@RIR1.5(93.9) + 3x1@~RIR4(86.4) | T:1@RIR2.5(91%) vol x0.5 | X:test
10 WWWDWWWTTX   accum:top1x4@RIR3(81.1) + 4x4@~RIR5(76.2) | accum:top1x4@RIR2.5(82.4) + 5x4@~RIR4.5(77.5) | accum:top1x4@RIR2(83.7) + 5x4@~RIR4(78.7) | D:3x4@RIR5(76%) | stren:top1x2@RIR2.5(87.8) + 4x3@~RIR4(81.7) | stren:top1x2@RIR1.5(90.7) + 5x3@~RIR3(84.4) | peak:top1x1@RIR1.5(93.9) + 3x1@~RIR4(86.4) | T:1@RIR1.5(94%) vol x0.7 | T:1@RIR2.5(91%) vol x0.5 | X:test
11 WWWDWWWWTTX  accum:top1x4@RIR3(81.1) + 4x4@~RIR5(76.2) | accum:top1x4@RIR2.5(82.4) + 5x4@~RIR4.5(77.5) | accum:top1x4@RIR2(83.7) + 5x4@~RIR4(78.7) | D:3x4@RIR5(76%) | stren:top1x2@RIR2.5(87.8) + 4x3@~RIR4(81.7) | stren:top1x2@RIR2(89.2) + 5x3@~RIR3.5(83.0) | stren:top1x2@RIR1.5(90.7) + 5x3@~RIR3(84.4) | peak:top1x1@RIR1.5(93.9) + 3x1@~RIR4(86.4) | T:1@RIR1.5(94%) vol x0.7 | T:1@RIR2.5(91%) vol x0.5 | X:test
12 WWWWDWWWWTTX accum:top1x4@RIR3(81.1) + 4x4@~RIR5(76.2) | accum:top1x4@RIR2.5(82.4) + 5x4@~RIR4.5(77.5) | accum:top1x4@RIR2.5(82.4) + 5x4@~RIR4.5(77.5) | accum:top1x4@RIR2(83.7) + 5x4@~RIR4(78.7) | D:3x4@RIR5(76%) | stren:top1x2@RIR2.5(87.8) + 4x3@~RIR4(81.7) | stren:top1x2@RIR2(89.2) + 5x3@~RIR3.5(83.0) | stren:top1x2@RIR1.5(90.7) + 5x3@~RIR3(84.4) | peak:top1x1@RIR1.5(93.9) + 3x1@~RIR4(86.4) | T:1@RIR1.5(94%) vol x0.7 | T:1@RIR2.5(91%) vol x0.5 | X:test

block shWeekly intermediate (L, layout, weeks)
 4 WWWX         hyper:4x6@RIR2.5(77.4) | stren:4x5@RIR2(81.1) | inten:4x4@RIR2(83.7) | X:test
 5 WWWWX        hyper:4x6@RIR3(76.2) | hyper:4x6@RIR2(78.6) | stren:4x5@RIR2(81.1) | inten:4x4@RIR2(83.7) | X:test
 6 WWWWWX       hyper:4x6@RIR3(76.2) | hyper:4x6@RIR2(78.6) | stren:4x5@RIR2.5(79.9) | stren:4x5@RIR1.5(82.4) | inten:4x4@RIR2(83.7) | X:test
 7 WWWDWWX      hyper:4x6@RIR3(76.2) | hyper:4x6@RIR2(78.6) | stren:4x5@RIR2.5(79.9) | D:2x5@RIR5.5(73%) | stren:4x5@RIR1.5(82.4) | inten:4x4@RIR2(83.7) | X:test
 8 WWWDWWWX     hyper:4x6@RIR3(76.2) | hyper:4x6@RIR2(78.6) | stren:4x5@RIR2.5(79.9) | D:2x5@RIR5.5(73%) | stren:4x5@RIR1.5(82.4) | inten:4x4@RIR2.5(82.4) | inten:4x4@RIR1.5(85.0) | X:test
 9 WWWWDWWWX    hyper:4x6@RIR3(76.2) | hyper:4x6@RIR2.5(77.4) | hyper:4x6@RIR2(78.6) | stren:4x5@RIR2.5(79.9) | D:2x5@RIR5.5(73%) | stren:4x5@RIR1.5(82.4) | inten:4x4@RIR2.5(82.4) | inten:4x4@RIR1.5(85.0) | X:test
10 WWWWDWWWWX   hyper:4x6@RIR3(76.2) | hyper:4x6@RIR2.5(77.4) | hyper:4x6@RIR2(78.6) | stren:4x5@RIR2.5(79.9) | D:2x5@RIR5.5(73%) | stren:4x5@RIR2(81.1) | stren:4x5@RIR1.5(82.4) | inten:4x4@RIR2.5(82.4) | inten:4x4@RIR1.5(85.0) | X:test
11 WWWDWWWDWWX  hyper:4x6@RIR3(76.2) | hyper:4x6@RIR2.5(77.4) | hyper:4x6@RIR2(78.6) | D:2x6@RIR5(72%) | stren:4x5@RIR2.5(79.9) | stren:4x5@RIR2(81.1) | stren:4x5@RIR1.5(82.4) | D:2x5@RIR4.5(75%) | inten:4x4@RIR2.5(82.4) | inten:4x4@RIR1.5(85.0) | X:test
12 WWWDWWWDWWWX hyper:4x6@RIR3(76.2) | hyper:4x6@RIR2.5(77.4) | hyper:4x6@RIR2(78.6) | D:2x6@RIR5(72%) | stren:4x5@RIR2.5(79.9) | stren:4x5@RIR2(81.1) | stren:4x5@RIR1.5(82.4) | D:2x5@RIR4.5(75%) | inten:4x4@RIR2.5(82.4) | inten:4x4@RIR2(83.7) | inten:4x4@RIR1.5(85.0) | X:test

block shBlock advanced (L, layout, weeks)
 4 WWWX         hyper:top1x6@RIR1.5(79.9) + 3x6@~RIR3.5(75.9) | stren:top1x4@RIR1.5(85.0) + 3x4@~RIR4(79.9) | reali:top1x2@RIR1.5(90.7) + 2x4@~RIR3(81.6) | X:test
 5 WWWWX        hyper:top1x6@RIR2(78.6) + 3x6@~RIR4(74.7) | hyper:top1x6@RIR1(81.1) + 3x6@~RIR3(77.0) | stren:top1x4@RIR1.5(85.0) + 3x4@~RIR4(79.9) | reali:top1x2@RIR1.5(90.7) + 2x4@~RIR3(81.6) | X:test
 6 WWWWTX       hyper:top1x6@RIR2(78.6) + 3x6@~RIR4(74.7) | hyper:top1x6@RIR1(81.1) + 3x6@~RIR3(77.0) | stren:top1x4@RIR1.5(85.0) + 3x4@~RIR4(79.9) | reali:top1x2@RIR1.5(90.7) + 2x4@~RIR3(81.6) | T:1@RIR2(89%) vol x0.5 | X:test
 7 WWWDWWX      hyper:top1x6@RIR2(78.6) + 3x6@~RIR4(74.7) | hyper:top1x6@RIR1(81.1) + 3x6@~RIR3(77.0) | stren:top1x4@RIR2(83.7) + 3x4@~RIR4(78.7) | D:2x4@RIR5(76%) | stren:top1x4@RIR1(86.3) + 3x4@~RIR3(81.1) | reali:top1x2@RIR1.5(90.7) + 2x4@~RIR3(81.6) | X:test
 8 WWWDWWTX     hyper:top1x6@RIR2(78.6) + 3x6@~RIR4(74.7) | hyper:top1x6@RIR1(81.1) + 3x6@~RIR3(77.0) | stren:top1x4@RIR2(83.7) + 3x4@~RIR4(78.7) | D:2x4@RIR5(76%) | stren:top1x4@RIR1(86.3) + 3x4@~RIR3(81.1) | reali:top1x2@RIR1.5(90.7) + 2x4@~RIR3(81.6) | T:1@RIR2(89%) vol x0.5 | X:test
 9 WWWWDWWTX    hyper:top1x6@RIR2(78.6) + 3x6@~RIR4(74.7) | hyper:top1x6@RIR1.5(79.9) + 3x6@~RIR3.5(75.9) | hyper:top1x6@RIR1(81.1) + 4x6@~RIR3(77.0) | stren:top1x4@RIR2(83.7) + 3x4@~RIR4(78.7) | D:2x4@RIR5(76%) | stren:top1x4@RIR1(86.3) + 3x4@~RIR3(81.1) | reali:top1x2@RIR1.5(90.7) + 2x4@~RIR3(81.6) | T:1@RIR2(89%) vol x0.5 | X:test
10 WWWWDWWWTX   hyper:top1x6@RIR2(78.6) + 3x6@~RIR4(74.7) | hyper:top1x6@RIR1.5(79.9) + 3x6@~RIR3.5(75.9) | hyper:top1x6@RIR1(81.1) + 4x6@~RIR3(77.0) | stren:top1x4@RIR2(83.7) + 3x4@~RIR4(78.7) | D:2x4@RIR5(76%) | stren:top1x4@RIR1.5(85.0) + 3x4@~RIR4(79.9) | stren:top1x4@RIR1(86.3) + 3x4@~RIR3(81.1) | reali:top1x2@RIR1.5(90.7) + 2x4@~RIR3(81.6) | T:1@RIR2(89%) vol x0.5 | X:test
11 WWWWDWWWWTX  hyper:top1x6@RIR2(78.6) + 3x6@~RIR4(74.7) | hyper:top1x6@RIR1.5(79.9) + 3x6@~RIR3.5(75.9) | hyper:top1x6@RIR1.5(79.9) + 4x6@~RIR3.5(75.9) | hyper:top1x6@RIR1(81.1) + 4x6@~RIR3(77.0) | D:2x6@RIR4(74%) | stren:top1x4@RIR2(83.7) + 3x4@~RIR4(78.7) | stren:top1x4@RIR1.5(85.0) + 3x4@~RIR4(79.9) | stren:top1x4@RIR1(86.3) + 3x4@~RIR3(81.1) | reali:top1x2@RIR1.5(90.7) + 2x4@~RIR3(81.6) | T:1@RIR2(89%) vol x0.5 | X:test
12 WWWDWWWDWWTX hyper:top1x6@RIR2(78.6) + 3x6@~RIR4(74.7) | hyper:top1x6@RIR1.5(79.9) + 3x6@~RIR3.5(75.9) | hyper:top1x6@RIR1.5(79.9) + 4x6@~RIR3.5(75.9) | D:2x6@RIR4.5(73%) | hyper:top1x6@RIR1(81.1) + 4x6@~RIR3(77.0) | stren:top1x4@RIR2(83.7) + 3x4@~RIR4(78.7) | stren:top1x4@RIR1.5(85.0) + 3x4@~RIR4(79.9) | D:2x4@RIR4.5(77%) | stren:top1x4@RIR1(86.3) + 3x4@~RIR3(81.1) | reali:top1x2@RIR1.5(90.7) + 2x4@~RIR3(81.6) | T:1@RIR2(89%) vol x0.5 | X:test
```

---

## C. Days per week

### C1. Allowed day counts

| Program | Beginner | Intermediate | Advanced | Elite |
|---|---|---|---|---|
| Powerlifting | 2-4 (default 3) | 3-5 (4) | 3-6 (4) | 4-7 (5) |
| Strength + Hypertrophy | 2-4 (3) | 3-5 (4) | 3-6 (4) | 4-7 (5) |

Reasons:
- **Beginner minimum 2.** Two full-body sessions progress novices (ACSM 2009). [Certain]
- **Beginner maximum 4.** LP needs 48 h between hard lower sessions, and extra days add little before recovery and technique catch up. [Likely]
- **Intermediate minimum 3.** Each competition lift needs at least 2 exposures to fit 8-16 hard sets under the ~10-sets-per-session cap, and frequency still helps strength (Pelland 2026). [Likely]
- **Intermediate maximum 5.** [Likely]
- **Advanced 3-6.** 3 can maintain and progress slowly (METD); 6 is the Norwegian-style split. [Likely]
- **Elite minimum 4.** [Likely]
- **Elite maximum 7.** Only as the 6-day template plus one recovery or accessory day. Every region stays at load 1 or less that day, so there is still one low-stress day. Hypertrophy gains nothing from a 7th day at equal volume (Schoenfeld 2019; Pelland 2026), so for Strength + Hypertrophy it is purely an arms/delts/core "pump" day. [Guessing]

### C2. Session fatigue tags

Each session gets a load of 0-3 in four regions: `lower`, `hinge`, `push`, `pull`.
- Role loads: heavy and test 3; medium and volume 2; light 1; accessory 1 (or 2 if marked `stress:2`).
- Regions: squat → lower. Deadlift (and hinge variants) → lower + hinge. Bench and OHP → push. Accessory regions are in `sessionTags.accessoryRegions`.
- A region's load is the max over its slots, +1 if two or more slots in it are at 2 or more (cap 3).
- Derived categories: `heavyLower` (lower = 3), `heavyHinge`, `mediumLower`, `lightLower`, `heavyUpper`, `mediumUpper`, `accessory`, `test`. [Guessing on the scheme; Likely on the underlying recovery facts]

Recomputing the tags per tier matters, because tier-gated slots change them. For example, PL 4-day Tuesday is lower 0 for intermediates and lower 1 for advanced.

### C3. Adjacency rules for rearranging

| Rule | Constraint | Basis |
|---|---|---|
| lowerAdjacent | Consecutive days: lower(a) + lower(b) ≤ 4. Heavy→light is OK; heavy→medium and heavy→heavy are not. | 24-48 h recovery, longer after failure (Moran-Navarro 2017). [Likely] |
| heavyLowerGap | Two lower = 3 sessions at least 48 h apart. | Same. Matches Norwegian H/L/M/L and Sheiko spacing. [Likely] |
| heavyHingeGap | Two hinge = 3 sessions at least 72 h apart. | Elite deadlift frequency 1-2×; coaches treat deadlift as the most fatiguing lift. [Likely: practice; lab recovery is similar across lifts (Travis 2020)] |
| pushAdjacent / pullAdjacent | Consecutive days: sum ≤ 5. Heavy→medium is OK; heavy→heavy is not. | Bench tolerates 4-6×/week in elite practice. [Likely] |
| lowerStreak | No 3 consecutive days with lower ≥ 2. | [Guessing] |
| restDay | At least one day off. A 7-day week needs a day with every region ≤ 1. | [Guessing] |
| testLeadIn | Tested region: no load ≥ 2 within 48 h before a test (72 h for deadlift). A true-max deadlift has its last heavy pull at least 10 days before. | Travis 2020; Pritchard 2016. [Likely] |
| wrap | Distances are circular (Sunday→Monday = 1 day). | - |
| onViolation | Block the move and name the rule, or offer to downgrade the later session's offending slot to light for that week. | [Guessing on the UX] |

### C4. Powerlifting templates

Roles: H heavy, M medium, L light, V volume. For beginners H is the T1 LP track and V the T2 track. `[advanced+]` means the slot appears only for that tier and above; `[up to intermediate]` the reverse. A 7-day week is the 6-day template plus day index 6.

Lift frequency per week, computed from the templates:
- Beginner: squat 2, bench 2-3, deadlift 1, OHP 0-2.
- Intermediate: squat 2-3, bench 3-4, deadlift 1, OHP 1.
- Advanced: squat 2-4, bench 3-5, deadlift 1-2, OHP 1.
- Elite: squat 3-4, bench 4-6, deadlift 1-2, OHP 1.

**2 days - beginner** (tiers: beginner)

| Day index | Default day | Session | Main-lift slots | Accessory slots |
|---|---|---|---|---|
| 0 | Mon | Full A | squat H; bench H | horizontalPull 3x8-12; coreAntiExtension 2x8-12 |
| 3 | Thu | Full B | deadlift H; bench V; squat V | verticalPull 3x6-10 |

**3 days - beginner** (tiers: beginner)

| Day index | Default day | Session | Main-lift slots | Accessory slots |
|---|---|---|---|---|
| 0 | Mon | Squat + Bench | squat H; bench H | horizontalPull 3x8-12; coreAntiExtension 2x8-12 |
| 2 | Wed | Deadlift + Bench volume | deadlift H; bench V | verticalPull 3x6-10; kneeFlexion 2x10-15 |
| 4 | Fri | Squat volume + Bench + Press | squat V; bench H; ohp V | horizontalPull 3x8-12 |

**3 days - intermediate, advanced**

| Day index | Default day | Session | Main-lift slots | Accessory slots |
|---|---|---|---|---|
| 0 | Mon | Squat heavy / Bench medium | squat H; bench M | horizontalPull 4x8-12; kneeFlexion 3x10-15; hipExtension 3x8-12 |
| 2 | Wed | Deadlift heavy / Bench variation | deadlift H; bench (benchVariation) V | verticalPull 4x6-10; coreAntiExtension 3x8-12 |
| 4 | Fri | Bench heavy / Squat medium | bench H; squat M [up to intermediate]; squat (squatVariation) V [advanced+]; ohp M | horizontalPull 3x8-12; elbowExtension 3x10-15 |

**4 days - beginner** (tiers: beginner)

| Day index | Default day | Session | Main-lift slots | Accessory slots |
|---|---|---|---|---|
| 0 | Mon | Squat + Bench volume | squat H; bench V | kneeFlexion 3x10-15; coreAntiExtension 2x8-12 |
| 1 | Tue | Bench + Press volume | bench H; ohp V | horizontalPull 3x8-12; elbowExtension 2x10-15 |
| 3 | Thu | Deadlift + Squat volume | deadlift H; squat V | verticalPull 3x6-10; coreFlexion 2x10-15 |
| 4 | Fri | Press + Bench volume | ohp H; bench V | horizontalPull 3x8-12; elbowFlexion 2x10-15; lateralDelt 2x12-20 |

**4 days - intermediate, advanced, elite**

| Day index | Default day | Session | Main-lift slots | Accessory slots |
|---|---|---|---|---|
| 0 | Mon | Squat heavy / Bench medium | squat H; bench M | horizontalPull 4x8-12; kneeFlexion 3x10-15; hipExtension 3x8-12 |
| 1 | Tue | Bench heavy / Press | bench H; squat L [advanced+]; ohp M | verticalPull 4x6-10; elbowExtension 3x10-15 |
| 3 | Thu | Deadlift heavy / Squat variation | deadlift H; squat (squatVariation) V; bench L [elite+] | horizontalPull 3x8-12; coreAntiExtension 3x8-12 |
| 4 | Fri | Bench variation / light Squat | bench (benchVariation) V; squat L [elite+] | verticalPull 3x8-12; lateralDelt 3x12-20; elbowFlexion 3x10-15 |

**5 days - intermediate, advanced, elite**

| Day index | Default day | Session | Main-lift slots | Accessory slots |
|---|---|---|---|---|
| 0 | Mon | Squat heavy / Bench medium | squat H; bench M | horizontalPull 4x8-12; kneeFlexion 3x10-15; hipExtension 3x8-12 |
| 1 | Tue | Bench heavy / Squat light | bench H; squat L | verticalPull 4x6-10; elbowExtension 3x10-15 |
| 2 | Wed | Deadlift heavy | deadlift H; bench L [advanced+] | horizontalPull 3x8-12; coreAntiExtension 3x8-12 |
| 4 | Fri | Squat medium / Bench medium / Press | squat M [advanced+]; squat (squatVariation) V [up to intermediate]; bench M; ohp M | lateralDelt 3x12-20; horizontalPull 3x8-12 |
| 5 | Sat | Bench variation / Hinge variation | bench (benchVariation) V; deadlift (hingeVariation) V [advanced+] | verticalPull 3x8-12; elbowFlexion 3x10-15; rearDelt 2x12-20 |

**6 days - advanced, elite**

| Day index | Default day | Session | Main-lift slots | Accessory slots |
|---|---|---|---|---|
| 0 | Mon | Squat heavy / Bench medium | squat H; bench M | horizontalPull 4x8-12 |
| 1 | Tue | Bench heavy / Squat light | bench H; squat L | verticalPull 4x6-10; elbowExtension 3x10-15 |
| 2 | Wed | Deadlift heavy / Bench light | deadlift H; bench L | horizontalPull 3x8-12; coreAntiExtension 3x8-12 |
| 3 | Thu | Bench medium / Squat light / Press | bench M; squat L; ohp M | lateralDelt 3x12-20; rearDelt 2x12-20 |
| 4 | Fri | Squat medium / Bench variation | squat M; bench (benchVariation) V | horizontalPull 3x8-12; kneeFlexion 3x10-15 |
| 5 | Sat | Hinge variation / Bench light | deadlift (hingeVariation) V; bench L [elite+] | verticalPull 3x8-12; elbowFlexion 3x10-15 |

**7 days - elite**

| Day index | Default day | Session | Main-lift slots | Accessory slots |
|---|---|---|---|---|
| 0 | Mon | Squat heavy / Bench medium | squat H; bench M | horizontalPull 4x8-12 |
| 1 | Tue | Bench heavy / Squat light | bench H; squat L | verticalPull 4x6-10; elbowExtension 3x10-15 |
| 2 | Wed | Deadlift heavy / Bench light | deadlift H; bench L | horizontalPull 3x8-12; coreAntiExtension 3x8-12 |
| 3 | Thu | Bench medium / Squat light / Press | bench M; squat L; ohp M | lateralDelt 3x12-20; rearDelt 2x12-20 |
| 4 | Fri | Squat medium / Bench variation | squat M; bench (benchVariation) V | horizontalPull 3x8-12; kneeFlexion 3x10-15 |
| 5 | Sat | Hinge variation / Bench light | deadlift (hingeVariation) V; bench L [elite+] | verticalPull 3x8-12; elbowFlexion 3x10-15 |
| 6 | Sun | Recovery / GPP | - | carry 3x30-40m; coreFlexion 3x10-15; rearDelt 2x15-25; elbowFlexion 2x12-20 |

### C5. Strength + Hypertrophy templates

Lift frequency per week (the hinge count includes RDL):
- Beginner: squat 1-2, bench 1-2, hinge 1-2, OHP 1-2.
- Intermediate and advanced: squat 2, bench 2, hinge 1-2, OHP 1-2.
- Elite: squat 2-3, otherwise the same.

**2 days - beginner** (tiers: beginner)

| Day index | Default day | Session | Main-lift slots | Accessory slots |
|---|---|---|---|---|
| 0 | Mon | Full body A | squat H; bench H | horizontalPull 3x8-12; lateralDelt 2x12-20; elbowFlexion 2x10-15; kneeFlexion 2x10-15 |
| 3 | Thu | Full body B | deadlift H; ohp H | verticalPull 3x8-12; kneeDominantUnilateral 2x8-12; chestIsolation 2x10-15; elbowExtension 2x10-15 |

**3 days - beginner** (tiers: beginner)

| Day index | Default day | Session | Main-lift slots | Accessory slots |
|---|---|---|---|---|
| 0 | Mon | Full body A | squat H; bench V | horizontalPull 3x8-12; lateralDelt 3x12-20; elbowFlexion 2x10-15 |
| 2 | Wed | Full body B | deadlift H; ohp H | verticalPull 3x8-12; kneeDominantUnilateral 2x8-12; elbowExtension 2x10-15 |
| 4 | Fri | Full body C | bench H; squat V | horizontalPull 3x8-12; kneeFlexion 3x10-15; calf 3x10-15 |

**3 days - intermediate, advanced**

| Day index | Default day | Session | Main-lift slots | Accessory slots |
|---|---|---|---|---|
| 0 | Mon | Full body - squat focus | squat H; bench V | horizontalPull 3x8-12; lateralDelt 3x12-20; elbowFlexion 3x10-15 |
| 2 | Wed | Full body - hinge + press | deadlift H; ohp M | verticalPull 4x8-12; kneeDominantUnilateral 3x8-12; elbowExtension 3x10-15 |
| 4 | Fri | Full body - bench focus | bench H; squat V | horizontalPull 3x8-12; kneeFlexion 3x10-15; rearDelt 2x12-20; calf 3x10-15 |

**4 days - beginner** (tiers: beginner)

| Day index | Default day | Session | Main-lift slots | Accessory slots |
|---|---|---|---|---|
| 0 | Mon | Lower A | squat H; deadlift (hingeVariation) V | kneeFlexion 3x10-15; calf 3x10-15; coreAntiExtension 2x8-12 |
| 1 | Tue | Upper A | bench H; ohp V | horizontalPull 3x8-12; verticalPull 3x8-12; elbowExtension 2x10-15 |
| 3 | Thu | Lower B | deadlift H; squat V | kneeExtension 3x10-15; calf 3x10-15 |
| 4 | Fri | Upper B | ohp H; bench V | verticalPull 3x8-12; horizontalPull 3x8-12; lateralDelt 3x12-20; elbowFlexion 2x10-15 |

**4 days - intermediate, advanced, elite**

| Day index | Default day | Session | Main-lift slots | Accessory slots |
|---|---|---|---|---|
| 0 | Mon | Lower - strength | squat H; deadlift (hingeVariation) V | kneeFlexion 3x10-15; calf 3x10-15; coreAntiExtension 3x8-12 |
| 1 | Tue | Upper - strength | bench H; ohp M | horizontalPull 4x6-10; verticalPull 3x6-10; elbowFlexion 3x8-12 |
| 3 | Thu | Lower - hypertrophy | deadlift H; squat (squatVariation) V | kneeExtension 3x10-15; kneeFlexion 3x10-15; calf 3x10-15 |
| 4 | Fri | Upper - hypertrophy | bench (benchVariation) V; ohp V | verticalPull 3x8-12; horizontalPull 3x10-15; lateralDelt 4x12-20; elbowExtension 3x10-15; elbowFlexion 2x10-15 |

**5 days - intermediate, advanced, elite**

| Day index | Default day | Session | Main-lift slots | Accessory slots |
|---|---|---|---|---|
| 0 | Mon | Lower - strength | squat H; deadlift (hingeVariation) V | kneeFlexion 3x10-15; calf 3x10-15 |
| 1 | Tue | Upper - strength | bench H; ohp M | horizontalPull 3x6-10; verticalPull 3x6-10; elbowExtension 3x10-15 |
| 2 | Wed | Deadlift + Pull | deadlift H | verticalPull 3x8-12; horizontalPull 3x8-12; rearDelt 3x12-20; elbowFlexion 3x10-15 |
| 4 | Fri | Push - hypertrophy | bench (benchVariation) V; ohp V | chestIsolation 3x10-15; lateralDelt 4x12-20; elbowExtension 3x10-15 |
| 5 | Sat | Legs - hypertrophy | squat (squatVariation) V | kneeDominantUnilateral 3x8-12; kneeExtension 3x10-15; kneeFlexion 3x10-15; hipExtension 3x8-12; calf 3x10-15 |

**6 days - advanced, elite**

| Day index | Default day | Session | Main-lift slots | Accessory slots |
|---|---|---|---|---|
| 0 | Mon | Legs - strength | squat H; deadlift (hingeVariation) V | kneeFlexion 3x10-15; calf 3x10-15 |
| 1 | Tue | Push - strength | bench H; ohp M | chestIsolation 2x10-15; lateralDelt 3x12-20; elbowExtension 3x8-12 |
| 2 | Wed | Pull - strength | - | horizontalPull 4x6-10; verticalPull 4x6-10; rearDelt 3x12-20; elbowFlexion 3x8-12 |
| 3 | Thu | Legs - deadlift + volume | deadlift H; squat (squatVariation) V | kneeExtension 3x10-15; calf 3x10-15 |
| 4 | Fri | Push - hypertrophy | bench (benchVariation) V; ohp V | chestIsolation 3x10-15; lateralDelt 4x12-20; elbowExtension 3x10-15 |
| 5 | Sat | Pull - hypertrophy | squat L [elite+] | verticalPull 3x10-15; horizontalPull 3x10-15; rearDelt 3x15-25; elbowFlexion 3x10-15; hipExtension 3x8-12 |

**7 days - elite**

| Day index | Default day | Session | Main-lift slots | Accessory slots |
|---|---|---|---|---|
| 0 | Mon | Legs - strength | squat H; deadlift (hingeVariation) V | kneeFlexion 3x10-15; calf 3x10-15 |
| 1 | Tue | Push - strength | bench H; ohp M | chestIsolation 2x10-15; lateralDelt 3x12-20; elbowExtension 3x8-12 |
| 2 | Wed | Pull - strength | - | horizontalPull 4x6-10; verticalPull 4x6-10; rearDelt 3x12-20; elbowFlexion 3x8-12 |
| 3 | Thu | Legs - deadlift + volume | deadlift H; squat (squatVariation) V | kneeExtension 3x10-15; calf 3x10-15 |
| 4 | Fri | Push - hypertrophy | bench (benchVariation) V; ohp V | chestIsolation 3x10-15; lateralDelt 4x12-20; elbowExtension 3x10-15 |
| 5 | Sat | Pull - hypertrophy | squat L [elite+] | verticalPull 3x10-15; horizontalPull 3x10-15; rearDelt 3x15-25; elbowFlexion 3x10-15; hipExtension 3x8-12 |
| 6 | Sun | Accessory / pump | - | lateralDelt 3x15-25; elbowFlexion 2x12-20; elbowExtension 2x12-20; coreFlexion 3x10-15 |

---

## D. Audit of the current app math and programs

Line numbers refer to `index.html` as of this review.

1. **Inverse Epley at 1-3 reps** (`repPct`, line 207; `rirFromPct`, 209-213).
   - Problem: `repPct(1)` = 0.968, which says a true single is 96.8% of the max. For n = 2-3, loads are 1.3-1.8 points under RTS (e.g. the current last-week front squat 3×2 at RIR 0.5 is 92.3% vs RTS 93.9%; deadlift 3×1 at RIR 1 is 93.8% vs 95.5%). Lifters end up about 0.5-1 RIR easier than intended.
   - Above 10 reps, Epley gives more reps at a load than RTS. Nuzzo 2024 supports Epley there.
   - It is also inconsistent with `epley1RM` (673), which special-cases r ≤ 1.
   - Fix: replace with the RTS hybrid (A4, `rpeTable`), and use the same function for prescription and e1RM. Source: RTS chart; Nuzzo 2024. [Certain arithmetic; Likely choice]

2. **No mid-block deload, and the hardest week sits right before the test** (`generateWeeks`, 221-248; `distributeWeeks`, 189-202).
   - Problem: every week but the last is a W, and the RIR curve (`t^1.5`, 234) puts the lowest RIR in the final working week.
   - A 10-week block runs 9 straight loading weeks. The front squat ends 3×2 at RIR 0.5; the deadlift ends 3×1 at RIR 1 (93.8%) five days before a Wednesday deadlift max.
   - Coach practice is a deload every 4-6 weeks plus a 1-2 week taper; elite deadlift heavy work ends 1-2 weeks out.
   - Fix: `weekLayouts` (D every 3-4 W from 7 weeks; T or TT before tests), per-phase `rir`, and the T/D rules in B0. Sources: Bell 2022/2023; Travis 2020; Pritchard 2016. [Likely]

3. **4-week blocks break `distributeWeeks`.**
   - Problem: with min 1 week per phase, a 4-phase block (`benchPaused`, `strictPressVolume`, `deadliftCluster`) in a 4-week block (3 W) gets 4 working weeks. The loop at 193-197 breaks out and the test slides to week 5.
   - Fix: all new strength blocks have 3 phases, and the shortest layout has 3 W. Add a guard: if W count < phases, drop the leading phases. [Certain: code reading]

4. **Block length range** (line 582: `MIN_BLOCK_WEEKS = 5, MAX_BLOCK_WEEKS = 10`). Fix: 4 and 12, with layouts per tier in the JSON. [Certain: requirement]

5. **Powerlifting uses front squat** (`PROGRAMS.powerlifting.lifts.frontSquat`, 467; blurb 458; tests 463).
   - Problem: the competition lift is the back squat.
   - Front squat 1RM is about 80-85% of back squat [Likely], and strength transfer between variations is partial (NSCA 2022 transfer review; Hammond 2019).
   - Fix: lift `squat` (already in `LIFT_LABELS` and `DEFAULT_ONE_RMS`), with front squat as a `squatVariation` option (loadFactor 0.82). [Certain for rules; Likely for effect]

6. **Bench realization is touch-and-go** (`benchPaused` phases 3-4, 289-290: "Touch-and-go, use the overload"). Problem: the competition bench requires a pause. Fix: heavy and test bench sets are paused in powerlifting; touch-and-go is fine for volume work and for Strength + Hypertrophy. [Certain for rules]

7. **Four true 1RMs every 5-6 weeks** (`syncedTesting: true`, `testDays`, 459-465).
   - Problem: front squat, bench, deadlift and OHP are maxed on one day, plus a hip-thrust 5RM and a weighted-pull-up 1RM on Friday. That is 8-10 test weeks a year.
   - Elite lifters true-max 2-4 times a year, mostly at meets. OHP after a deadlift max measures fatigue, not strength. Hip thrust and pull-up maxes add nothing for powerlifting.
   - Fix: test protocol by tier (AMRAP / e1RM top single / true 1RM at most every 12 weeks); OHP e1RM only; accessories never tested. Sources: Travis 2020; Sheiko and RTS practice. [Likely]

8. **The 1RM is auto-raised from Epley on working sets** (`logStrength`, 1376-1393 → `applyPrIfBeaten` 1391, 1405-1416; `updateSetLog`, 1471).
   - Problem: any strength log of any role (heavy, medium, light, volume, test-week light) can raise the stored max via Epley on the heaviest set.
   - It ignores RIR, uses up to any rep count (Epley at 10+ reps over-states the max for many lifters: at 70% people average about 14-15 reps per Nuzzo 2024, so Epley gives about 1.03× the true max), never smooths, and only ratchets upward.
   - One AMRAP'd volume set can raise every future prescription.
   - Fix: the TM/e1RM rule in B0 (qualifying sets only, median of 3, weekly cap, can fall), with PRs kept as real lifts. Sources: RTS e1RM practice; Nuzzo 2024; Halperin 2022. [Likely]

9. **Medium = RIR +2 and light = RIR +4, uncapped** (`roleRir`, 787-791; sets 853-855).
   - Problem: with block RIR starts of 4-6.5, medium and light sessions fall to RPE 4 or lower (OHP light sits 10.5 reps short of failure). Examples: front squat week 1 is heavy 4×6 at RIR 4 (69%), medium RIR 6 (66%), light RIR 8 (63%). OHP week 1 is heavy 5×8 at RIR 6.5, medium RIR 8.5, light RIR 10.5.
   - Those sets give almost no hypertrophy stimulus (Robinson 2024) and no intensity for strength. Late in the block, "light" is 82% doubles.
   - Fix: medium RIR = clamp(heavy + 2, 3, 4); light = 3 × min(reps, 3) at RIR clamp(heavy + 4, 5, 7), capped at 75%. Source: Sheiko and Norwegian intensity distributions; Robinson 2024. [Likely; constants Guessing]

10. **The current blocks' phase/RIR curves** (BLOCKS, 271-325).
    - `strictPressVolume` starts at RIR 6.5 (5×8 at RPE 3.5: not a hard set). Fix: start at RIR 3 or less.
    - `deadliftCluster` starts at RIR 5.5, and its final week is 3 singles at RPE 9 five days before the test. Fix: start at RIR 3, last heavy pull 10+ days before a true max.
    - `frontSquatPause` and `benchPaused` end at RIR 0.5. Fix: end at RIR 1-1.5, because strength does not improve closer to failure (Robinson 2024).
    - Phase boundaries jump up to +14 points in a week (front squat 6-week, week 2→3: 69.8% → 83.9%). Per-phase RIR keeps jumps at about 7 points or less except in 4-week blocks.
    - `hipThrustDouble` is labelled "Double Progression" but loads come from an RIR curve. Fix: a real double progression as an accessory.
    - Sources: Robinson 2024; Travis 2020. [Likely]

11. **LP needs lift-level tracks** (`recommendedWeight`, 1097-1121; prior filter by `exerciseId`, 1118). Problem: `exId` is per day (`programKey:day:slot`), so a lift's two heavy sessions on different days progress separately. Fix: key LP state by (lift, role). [Certain: code reading]

12. **The test attempt is the max plus one increment** (1115). Problem: it suits a true-max attempt only. Fix: for e1RM tests, show a work-up to an RPE 8.5-9 single; for true maxes, show the 3-attempt ladder in `testProtocols.true1RM`. [Likely]

13. **The test-week taper is 2 days** (`buildDaySessions`, 891-899; light RIR rule 860). Problem: non-test sessions go light only in the test week itself, so the taper is Monday and Tuesday after the hardest week. Fix: T or TT weeks for true maxes (advanced and elite). For e1RM tests the X-week light days are enough. [Likely]

---

## E. JSON appendix

**New fields.** These are listed in `newFields` at the top of the JSON. In short:
- block: `progression`, `lp`, `taper`, `liftOverrides`, `accessoryRamp`, `specialization`.
- phase: `kind`, `rir:{start,end}`, `topSet`, `backoff`.
- session slot: `variant`, `minTier`/`maxTier`.
- template day: `day` index.
- top level: `weekLayouts` (W/D/T/X strings).
- log: per-set `rpe`.
- lift: a `trainingMax` that is separate from PRs.

Existing fields (`sets`, `reps` arrays, `share`, `loadFactor`, `style`, `volume`, `test`) keep their meaning.

**Reference implementation** (the code that generated B3; it reuses the app's `distributeWeeks`):

```js
const RTS = {1:100,1.5:97.8,2:95.5,2.5:93.9,3:92.2,3.5:90.7,4:89.2,4.5:87.8,5:86.3,5.5:85.0,
  6:83.7,6.5:82.4,7:81.1,7.5:79.9,8:78.6,8.5:77.4,9:76.2,9.5:75.1,10:73.9};
function pct(n){                          // n = reps + RIR
  if (n <= 1) return 1;
  if (n <= 10){ const lo = Math.floor(n*2)/2, hi = Math.ceil(n*2)/2;
    return lo === hi ? RTS[lo]/100 : (RTS[lo] + (RTS[hi]-RTS[lo]) * (n-lo)/(hi-lo)) / 100; }
  return 0.9853 / (1 + Math.min(n, 20)/30);
}
const e1rm = (load, reps, rir, loadFactor=1) => load / (pct(reps + rir) * loadFactor);

const r05 = x => Math.round(x*2)/2;
const at = (v, j) => Array.isArray(v) ? v[Math.min(j, v.length-1)] : v;
const rirAt = (r, j, n) => r05(r.start + (r.end - r.start) * (n === 1 ? 0.5 : j/(n-1)));

function buildWeeks(block, layout /* e.g. "WWWDWWTX" */){
  if (block.progression === "linear") return [...layout].map((type,i)=>({week:i+1, type}));
  const nW = [...layout].filter(c => c === "W").length;
  // guard: fewer W weeks than phases -> keep the last nW phases
  const phases = block.phases.slice(Math.max(0, block.phases.length - nW));
  const alloc = distributeWeeks(phases, nW);
  const slots = []; phases.forEach((ph,pi)=>{ for(let j=0;j<alloc[pi];j++) slots.push({ph,j,n:alloc[pi]}); });
  const nT = [...layout].filter(c => c === "T").length;
  let w = 0, t = 0, last = null; const out = [];
  [...layout].forEach((c, i) => {
    if (c === "W"){
      const {ph, j, n} = slots[w++]; const row = {week:i+1, type:"W", kind:ph.kind};
      if (ph.topSet){ const r = rirAt(ph.topSet.rir, j, n);
        row.top = {reps:ph.topSet.reps, rir:r, pct:pct(ph.topSet.reps + r)}; }
      if (ph.backoff){ row.sets = at(ph.backoff.sets, j); row.reps = ph.backoff.reps;
        row.pct = row.top.pct * (1 - ph.backoff.drop); }
      else { row.sets = at(ph.sets, j); row.reps = ph.reps; row.rir = rirAt(ph.rir, j, n);
        row.pct = pct(row.reps + row.rir); }
      out.push(last = row);
    } else if (c === "D"){
      const base = last.top ? last.top.rir : last.rir, rir = Math.min(base + 3, 12 - last.reps);
      out.push({week:i+1, type:"D", sets:Math.max(2, Math.round(last.sets*0.5)), reps:last.reps, rir, pct:pct(last.reps + rir)});
    } else if (c === "T"){
      let tp = block.taper || {setsFactor:0.5, heavy:{topSet:{reps:1, rir:2}}};  // weekTypes.T default
      if (tp.weeks) tp = tp.weeks[Math.max(0, tp.weeks.length - nT + t)]; t++;
      out.push({week:i+1, type:"T", setsFactor:tp.setsFactor, top:{...tp.heavy.topSet, pct:pct(tp.heavy.topSet.reps + tp.heavy.topSet.rir)}});
    } else out.push({week:i+1, type:"X"});
  });
  return out;
}
```

Usage: `buildWeeks(spec.blocks.plBlock, spec.weekLayouts.advanced["8"])`. For a block with `inherits` (e.g. `shElite`), shallow-merge the parent block first. Medium and light rows come from each W row through `roles`. Loads are `TM × pct × variant.loadFactor`, rounded with the existing `round25`.

**Spec:**

```json
{
 "specVersion": "1.0",
 "newFields": {
  "block.progression": "\"linear\" | \"weekly\" | \"block\". linear = session-to-session state machine (lp); weekly/block = phases over W weeks.",
  "block.lp": "Linear-progression state machine for beginner blocks: stages, increments, miss rules. Replaces phases when progression = linear.",
  "block.taper": "Prescription for T (taper) weeks.",
  "block.liftOverrides": "Per-lift changes to sets in phases, keyed by lift (e.g. deadlift gets one set fewer).",
  "block.accessoryRamp": "Advanced/elite hypertrophy: accessory sets scale from startFactor to endFactor across the W weeks of each wave.",
  "block.specialization": "Elite hypertrophy: priority muscles ramp toward MRV while the rest sit at maintenance.",
  "phase.kind": "accumulation | strength | transmutation | intensification | realization | peak | hypertrophy - for labels and analytics only.",
  "phase.rir": "{start,end} reps-in-reserve ramp across THIS phase's W weeks. Overrides block.rir. A phase given 1 week uses the midpoint.",
  "phase.topSet": "{reps, rir:{start,end}} RTS-style top set worked up to before back-off sets. Load = TM x pct(reps + rir).",
  "phase.backoff": "{sets (number or per-week array), reps, drop} back-off sets at topSetLoad x (1 - drop).",
  "session.variant": "Movement-pattern slot for a variation of a main lift (filled by the substitution library). Load = parent lift TM x variant loadFactor.",
  "session.minTier / maxTier": "Slot only appears for tiers in this range.",
  "template.day": "Default day index 0-6 (0 = Monday). The user may move sessions; adjacencyRules decide what is allowed.",
  "weekLayouts": "Per tier, per block length 4-12: a string of week types W (loading), D (deload), T (taper), X (test). Phases are distributed across W weeks only with the existing distributeWeeks().",
  "log.set.rpe": "Optional RPE (6-10, half steps) per logged set. Drives e1RM and auto-regulation.",
  "lifts.trainingMax": "Smoothed e1RM per lift that prescriptions use. Separate from the PR list."
 },
 "rpeTable": {
  "method": "rtsHybrid",
  "formula": "n = reps + RIR. n <= 1: 1.000. 1 < n <= 10: RTS value, linear interpolation between half steps. n > 10: 0.9853 / (1 + min(n, 20)/30), which is inverse Epley scaled to meet RTS at n = 10.",
  "e1rm": "e1RM = load / (pct(reps + RIR) x loadFactor). Use only sets with reps <= 6 and RIR <= 3.",
  "byRepsToFailure": {
   "1": 1,
   "2": 0.955,
   "3": 0.922,
   "4": 0.892,
   "5": 0.863,
   "6": 0.837,
   "7": 0.811,
   "8": 0.786,
   "9": 0.762,
   "10": 0.739,
   "11": 0.721,
   "12": 0.704,
   "13": 0.687,
   "14": 0.672,
   "15": 0.657,
   "16": 0.643,
   "17": 0.629,
   "18": 0.616,
   "19": 0.603,
   "20": 0.591,
   "1.5": 0.978,
   "2.5": 0.939,
   "3.5": 0.907,
   "4.5": 0.878,
   "5.5": 0.85,
   "6.5": 0.824,
   "7.5": 0.799,
   "8.5": 0.774,
   "9.5": 0.751,
   "10.5": 0.73,
   "11.5": 0.712,
   "12.5": 0.696,
   "13.5": 0.68,
   "14.5": 0.664,
   "15.5": 0.65,
   "16.5": 0.636,
   "17.5": 0.622,
   "18.5": 0.609,
   "19.5": 0.597
  },
  "rtsGrid": {
   "source": "Tuchscherer / RTS RPE chart (reproduced values)",
   "reps": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
   "rows": {
    "7": [0.892, 0.863, 0.837, 0.811, 0.786, 0.762, 0.739, 0.707, 0.68, 0.653, 0.626, 0.599],
    "8": [0.922, 0.892, 0.863, 0.837, 0.811, 0.786, 0.762, 0.739, 0.707, 0.68, 0.653, 0.626],
    "9": [0.955, 0.922, 0.892, 0.863, 0.837, 0.811, 0.786, 0.762, 0.739, 0.707, 0.68, 0.653],
    "10": [1, 0.955, 0.922, 0.892, 0.863, 0.837, 0.811, 0.786, 0.762, 0.739, 0.707, 0.68],
    "9.5": [0.978, 0.939, 0.907, 0.878, 0.85, 0.824, 0.799, 0.774, 0.751, 0.723, 0.694, 0.667],
    "8.5": [0.939, 0.907, 0.878, 0.85, 0.824, 0.799, 0.774, 0.751, 0.723, 0.694, 0.667, 0.64],
    "7.5": [0.907, 0.878, 0.85, 0.824, 0.799, 0.774, 0.751, 0.723, 0.694, 0.667, 0.64, 0.613],
    "6.5": [0.878, 0.85, 0.824, 0.799, 0.774, 0.751, 0.723, 0.694, 0.667, 0.64, 0.613, 0.586]
   }
  }
 },
 "tiers": {
  "beginner": {
   "label": "Beginner",
   "definition": "Under ~1 year of consistent barbell training, or still adding load session to session.",
   "progression": "linear",
   "loadBasis": "lastSession",
   "usesRpeForLoad": false,
   "testProtocol": "amrap",
   "trueMaxAllowed": false,
   "graduateWhen": "A main lift has been through the full LP stage sequence twice (two resets), or the user chooses to move up."
  },
  "intermediate": {
   "label": "Intermediate",
   "definition": "~1-3 years. Session-to-session gains have stalled, but weekly progress still comes.",
   "progression": "weekly",
   "loadBasis": "trainingMax",
   "usesRpeForLoad": "withinSessionAdjustOnly",
   "testProtocol": "e1rmTopSingle",
   "trueMaxAllowed": "optIn: blocks of 8+ weeks, and at least 12 weeks since the last true max",
   "graduateWhen": "Two consecutive blocks with an e1RM gain under 1% on the main lifts despite good adherence."
  },
  "advanced": {
   "label": "Advanced",
   "definition": "3-5+ years. Progress shows up block to block (monthly), not week to week.",
   "progression": "block",
   "loadBasis": "trainingMax+dailyTopSet",
   "usesRpeForLoad": true,
   "testProtocol": "e1rmTopSingle",
   "trueMaxAllowed": "Blocks of 8+ weeks with a T week, and at least 12 weeks since the last true max (about 3-4 per year)",
   "graduateWhen": "Manual: competes nationally, or picks elite."
  },
  "elite": {
   "label": "Elite / Pro",
   "definition": "Nationally or internationally competitive, or several years past the advanced stage.",
   "progression": "block",
   "loadBasis": "dailyTopSet",
   "usesRpeForLoad": true,
   "testProtocol": "e1rmTopSingle",
   "trueMaxAllowed": "Only at the end of a peaking block (TT X) or a meet date: 2-4 per year",
   "graduateWhen": null
  }
 },
 "weekTypes": {
  "W": {"label": "Loading week", "prescription": "phase for this W index"},
  "D": {
   "label": "Deload",
   "setsFactor": 0.5,
   "minSets": 2,
   "repsSame": true,
   "rirAdd": 3,
   "dropTopSet": true,
   "accessorySetsFactor": 0.5,
   "accessoryMinRir": 3,
   "note": "Reduced volume, not time off: a full week off cost lower-body strength (Coleman 2024).",
   "rirBase": "top-set RIR when the phase has a top set, otherwise the phase RIR"
  },
  "T": {
   "label": "Taper",
   "setsFactor": 0.5,
   "intensity": "maintained: top single at RPE 8, back-offs at RIR 3",
   "accessorySetsFactor": 0.5,
   "deadliftRule": "If X holds a true 1RM, deadlift in a T week that is 10 days or less before the test is technique only: 2-3 x 2 at RIR 5.",
   "multiT": "With several T weeks, the last T uses the last taper entry; a single T uses the opener (last entry)."
  },
  "X": {
   "label": "Test week",
   "nonTestSessions": "light: setsFactor 0.5, RIR >= 5 (existing max(6, rir+6) rule is fine)",
   "testDayRule": "The tested region has no session with load >= 2 in the 48 h before (72 h for deadlift)."
  }
 },
 "weekLayouts": {
  "beginner": {
   "4": "WWWX",
   "5": "WWWWX",
   "6": "WWWWWX",
   "7": "WWWWWWX",
   "8": "WWWWWWWX",
   "9": "WWWWWDWWX",
   "10": "WWWWWDWWWX",
   "11": "WWWWWWDWWWX",
   "12": "WWWWWWDWWWWX"
  },
  "intermediate": {
   "4": "WWWX",
   "5": "WWWWX",
   "6": "WWWWWX",
   "7": "WWWDWWX",
   "8": "WWWDWWWX",
   "9": "WWWWDWWWX",
   "10": "WWWWDWWWWX",
   "11": "WWWDWWWDWWX",
   "12": "WWWDWWWDWWWX"
  },
  "advanced": {
   "4": "WWWX",
   "5": "WWWWX",
   "6": "WWWWTX",
   "7": "WWWDWWX",
   "8": "WWWDWWTX",
   "9": "WWWWDWWTX",
   "10": "WWWWDWWWTX",
   "11": "WWWWDWWWWTX",
   "12": "WWWDWWWDWWTX"
  },
  "elite": {
   "4": "WWWX",
   "5": "WWWTX",
   "6": "WWWWTX",
   "7": "WWWDWTX",
   "8": "WWWDWWTX",
   "9": "WWWDWWWTX",
   "10": "WWWDWWWTTX",
   "11": "WWWDWWWWTTX",
   "12": "WWWWDWWWWTTX"
  },
  "trueMaxRule": "When a true 1RM is chosen and the layout has no T before X, change the last W to T. Not allowed for beginners, or for blocks under 8 weeks below elite.",
  "elitePairedTaper": "TT = first T at setsFactor 0.7 with a top single at RIR 1.5. Second T at setsFactor 0.5 with an opener single at RIR 2.5 (about 90%), 5-7 days before the test."
 },
 "roles": {
  "heavy": {"load": 3, "rule": "Phase prescription as written (straight sets, or topSet + backoff)."},
  "medium": {
   "load": 2,
   "rule": "sets = max(2, heavySets - 1) straight sets, reps = phase (back-off) reps, RIR = clamp(heavyRIR + 2, 3, 4). No top set."
  },
  "light": {
   "load": 1,
   "rule": "3 sets, reps = min(phaseReps, 3), RIR = clamp(heavyRIR + 4, 5, 7), load cap 0.75 x TM. Technique and speed."
  },
  "volume": {"load": 2, "rule": "block.volume scheme x variant loadFactor (existing role)."},
  "test": {"load": 3, "rule": "See testProtocols."}
 },
 "sessionTags": {
  "regions": ["lower", "hinge", "push", "pull"],
  "liftRegions": {"squat": ["lower"], "deadlift": ["lower", "hinge"], "bench": ["push"], "ohp": ["push"]},
  "accessoryRegions": {
   "horizontalPull": "pull",
   "verticalPull": "pull",
   "rearDelt": "pull",
   "elbowFlexion": "pull",
   "elbowExtension": "push",
   "lateralDelt": "push",
   "chestIsolation": "push",
   "kneeFlexion": "lower",
   "kneeExtension": "lower",
   "kneeDominantUnilateral": "lower",
   "hipExtension": "lower",
   "calf": "lower",
   "coreAntiExtension": null,
   "coreFlexion": null,
   "carry": null
  },
  "accessoryLoad": "1 by default; an accessory marked stress:2 counts 2.",
  "sessionRegionLoad": "max over the slots in that region, +1 if two or more slots in the region are >= 2 (cap 3)",
  "categoricalTags": {
   "heavyLower": "lower == 3",
   "heavyHinge": "hinge == 3",
   "mediumLower": "lower == 2",
   "lightLower": "lower == 1",
   "heavyUpper": "push == 3 or pull == 3",
   "mediumUpper": "max(push,pull) == 2",
   "accessory": "no main-lift slot",
   "test": "contains a test slot"
  }
 },
 "adjacencyRules": [
  {
   "id": "lowerAdjacent",
   "rule": "Sessions on consecutive days: lower(a) + lower(b) <= 4",
   "meaning": "heavy then light is fine. heavy then medium or heavy is not.",
   "basis": "Recovery takes 24-48 h, longer after sets to failure (Moran-Navarro 2017)."
  },
  {"id": "heavyLowerGap", "rule": "Two sessions with lower == 3: at least 2 days apart (48 h)"},
  {"id": "heavyHingeGap", "rule": "Two sessions with hinge == 3: at least 3 days apart (72 h)"},
  {
   "id": "pushAdjacent",
   "rule": "Sessions on consecutive days: push(a) + push(b) <= 5",
   "meaning": "heavy then medium is fine. heavy then heavy is not."
  },
  {"id": "pullAdjacent", "rule": "Sessions on consecutive days: pull(a) + pull(b) <= 5"},
  {"id": "lowerStreak", "rule": "No 3 consecutive days with lower >= 2"},
  {
   "id": "restDay",
   "rule": "At least one day a week with no session. A 7-day week instead needs one day with every region <= 1 (a recovery session)."
  },
  {
   "id": "testLeadIn",
   "rule": "In X weeks the tested region has no session with load >= 2 within 48 h before a test (72 h for deadlift). A true-max deadlift has its last heavy pull (load 3) at least 10 days before."
  },
  {"id": "wrap", "rule": "Distances are circular over the 7-day week (Sunday to Monday is 1 day)."},
  {
   "id": "onViolation",
   "rule": "Block the move and name the rule, or offer to downgrade the later session's offending slot to light for that week."
  }
 ],
 "variants": {
  "squatVariation": {
   "default": "Paused Back Squat (2s)",
   "loadFactor": 0.9,
   "alternatives": {"Front Squat": 0.82, "Safety Bar Squat": 0.88, "Tempo Squat 3-0-0": 0.85, "Pin Squat": 0.85}
  },
  "benchVariation": {
   "default": "Close-Grip Bench (paused)",
   "loadFactor": 0.93,
   "alternatives": {
    "Long-Pause Bench (3s)": 0.93,
    "Larsen Press": 0.93,
    "Spoto Press": 0.92,
    "Incline Bench": 0.8,
    "DB Bench (per-hand total)": 0.75
   }
  },
  "hingeVariation": {
   "default": "Romanian Deadlift",
   "loadFactor": 0.7,
   "alternatives": {
    "Paused Deadlift (below knee)": 0.85,
    "Deficit Deadlift": 0.9,
    "Block Pull": 1,
    "Stiff-Leg Deadlift": 0.72,
    "Good Morning": 0.5
   }
  }
 },
 "accessoryPatterns": [
  "horizontalPull",
  "verticalPull",
  "rearDelt",
  "elbowFlexion",
  "elbowExtension",
  "lateralDelt",
  "chestIsolation",
  "kneeFlexion",
  "kneeExtension",
  "kneeDominantUnilateral",
  "hipExtension",
  "calf",
  "coreAntiExtension",
  "coreFlexion",
  "carry"
 ],
 "doubleProgression": {
  "appliesTo": "all accessories, both programs, all tiers",
  "repRangeDefault": [8, 12],
  "rir": [1, 2],
  "isolationLastSetRir": 0,
  "advanceWhen": "Every set reaches the top of the range at or above the target RIR",
  "advanceBy": "smallest available load step (barbell 2.5 kg, DB 2 kg, stack 1 plate)",
  "afterAdvance": "Reps restart wherever they land, aiming for the bottom of the range",
  "onMiss": "Hold the load. Two sessions in a row below the bottom of the range: -7.5% load.",
  "noE1rm": true
 },
 "volumeTargets": {
  "countingRule": "Hard sets = sets at RIR <= 4. Count 1 for the primary muscle and 0.5 for a secondary one (Pelland 2026 fractional method).",
  "perSessionCapPerMuscle": 10,
  "powerlifting": {
   "unit": "hard sets per pattern per week (competition lift + its variants)",
   "beginner": {"squat": [6, 10], "bench": [6, 10], "hinge": [3, 5], "upperBackPull": [6, 10]},
   "intermediate": {"squat": [8, 14], "bench": [10, 16], "hinge": [4, 8], "upperBackPull": [10, 15]},
   "advanced": {"squat": [10, 18], "bench": [12, 22], "hinge": [5, 10], "upperBackPull": [12, 18]},
   "elite": {"squat": [12, 24], "bench": [15, 30], "hinge": [6, 12], "upperBackPull": [12, 20]},
   "minimumEffectiveDose": "3-6 sets of 1-5 reps per lift per week at >80% / RPE 7.5-9.5 maintains or builds 1RM (Androulakis-Korakakis 2021)"
  },
  "strengthHypertrophy": {
   "unit": "hard sets per muscle per week",
   "beginner": {"default": [8, 12]},
   "intermediate": {"default": [10, 16]},
   "advanced": {"default": [12, 20], "rampFrom": "MEV", "rampTo": "MAV"},
   "elite": {"priority": [16, 24], "nonPriority": [4, 8]},
   "rpLandmarks": {
    "chest": {"MEV": 8, "MAV": [12, 20], "MRV": 22},
    "back": {"MEV": 10, "MAV": [14, 22], "MRV": 25},
    "quads": {"MEV": 8, "MAV": [12, 18], "MRV": 20},
    "hamstrings": {"MEV": 4, "MAV": [10, 16], "MRV": 20},
    "glutes": {"MEV": 0, "MAV": [4, 12], "MRV": 16},
    "sideDelts": {"MEV": 8, "MAV": [16, 22], "MRV": 26},
    "rearDelts": {"MEV": 6, "MAV": [12, 18], "MRV": 22},
    "frontDelts": {"MEV": 0, "MAV": [6, 8], "MRV": 12},
    "biceps": {"MEV": 8, "MAV": [14, 20], "MRV": 26},
    "triceps": {"MEV": 6, "MAV": [10, 14], "MRV": 18},
    "calves": {"MEV": 8, "MAV": [12, 16], "MRV": 20}
   }
  },
  "fitRule": "After building the week from the template, count hard sets (RIR <= 4; light-role sets do not count) per pattern or muscle. Below the tier minimum: add sets to that pattern's volume, then medium, slots (at most +2 per slot), then to its accessories. Above the maximum: remove sets from volume slots first. Never change heavy-slot sets.",
  "patternMap": {
   "squat": ["squat (any role/variant)", "kneeDominantUnilateral x0.5"],
   "bench": ["bench (any role/variant)", "ohp x0.5", "chestIsolation x0.5"],
   "hinge": ["deadlift (any role/variant)", "hipExtension x0.5", "kneeFlexion x0.5"],
   "upperBackPull": ["horizontalPull", "verticalPull", "rearDelt x0.5"]
  }
 },
 "autoregulation": {
  "e1rm": {
   "qualifyingSet": "role heavy/test/topSet, reps 1-6, RPE logged (or an AMRAP), RIR <= 3, loadFactor known",
   "sessionValue": "max e1RM over qualifying sets in the session",
   "trainingMaxUpdate": "TM moves toward the median of the last 3 qualifying sessions within 21 days: if the median > TM, TM += min(median - TM, cap). If the median < TM by more than 3%, TM -= min(TM - median, 5% of TM). Otherwise no change.",
   "weeklyRaiseCap": {"lower": 0.025, "upper": 0.02},
   "testOverride": "A test result sets TM directly. A true single at RPE 10 sets TM = load. An e1RM test sets TM = test e1RM.",
   "prList": "Records the actual heaviest load x reps. Never written from estimates on main lifts.",
   "noRpeLogged": "If no RPE is logged and all reps are hit, the set does not count (it is a lower bound only), unless it was an AMRAP."
  },
  "beginner": {
   "onSuccess": "next session of the same lift and role: load + increment (lower 5 kg, dropping to 2.5 kg after the first stall; upper 2.5 kg, dropping to 1.25 kg)",
   "onFly": "first 3 weeks only: last-set AMRAP >= target + 5 reps -> double increment once",
   "onMiss1": "repeat the same load",
   "onMiss2": "move to the next LP stage at the same load",
   "onMissFinalStage": "AMRAP retest at the current load -> new e1RM -> restart stage 1 at 0.9 x the last successful stage-1 load",
   "trackKey": "(lift, role), not exerciseId - a lift's heavy sessions on different days share one LP track"
  },
  "intermediate": {
   "withinSession": "First work set's RPE vs target: each RPE point off target changes the remaining sets' load by 3% (lower body) or 2.5% (upper body). Cap +5% / -7.5%.",
   "onMissedRepsHeavy": "Finish the remaining sets at -5%. Next week's same-role load does not progress.",
   "reactiveDeload": "Two heavy sessions in a row with a miss, or a session e1RM 5%+ below TM -> next week becomes D (pull the planned D forward).",
   "onFly": "No manual jump: the higher e1RM raises TM through the update rule."
  },
  "advancedElite": {
   "topSet": "Work up to the top set by RPE. The planned load (TM x pct) is a guide; the actual load is whatever hits the target RPE.",
   "backoffs": "topSetActualLoad x (1 - drop).",
   "repeatToRpe": "elite option: repeat back-off sets until RPE reaches top-set RPE + 0.5, capped at the planned sets + 2 (RTS fatigue stop)",
   "onMissedTopSet": "Drop 5-7% and do the back-offs. Two heavy sessions in a row missed or 5%+ under TM -> reactive deload.",
   "onFly": "Top set RPE >= 1.5 under target: take one more top set at +2.5% (upper) or +5% (lower) and log both."
  },
  "hypertrophyRamp": {
   "appliesTo": "strengthHypertrophy advanced and elite",
   "rule": "Accessory sets per exercise +1 every week of a wave, from accessoryRamp.startFactor to endFactor x template sets. Stop ramping a muscle when its reps fall 2+ below last week at the same load and RIR, or when it is still sore at its next session. Repeated -> take the D early."
  }
 },
 "testProtocols": {
  "amrap": {
   "tiers": ["beginner"],
   "rule": "Heavy session of X week: warm up, then 1 set at the current LP load + one increment for as many good reps as possible, stopping at technical failure (log RPE). e1RM from pct(reps + RIR). Valid for 3-10 reps; above 10, raise the load next time.",
   "noTrueMax": true
  },
  "e1rmTopSingle": {
   "tiers": ["intermediate", "advanced", "elite"],
   "rule": "Heavy session of X week: work up in singles to 1 @ RPE 8.5-9 (deadlift: 1 @ RPE 8.5). Log RPE. e1RM = load / pct(1 + RIR). Then 2 back-off triples at RIR 3, or stop.",
   "strengthHypertrophyVariant": "top triple @ RPE 9 instead of a single"
  },
  "true1RM": {
   "tiers": ["intermediate(opt-in)", "advanced", "elite"],
   "rule": "Meet order (squat, bench, deadlift) on the last training day of X. Three attempts per lift: opener 90-92% of TM (should feel RPE <= 8), second 95-97%, third from the second's RPE: <= 8.5 -> +4-5%, 9 -> +2-3%, 9.5 -> +1%, 10 -> stop. Press and accessories are never true-maxed.",
   "minWeeksBetween": 12
  }
 },
 "programs": {
  "powerlifting": {
   "name": "Powerlifting",
   "mainLifts": {
    "squat": "Back squat to competition depth (bar position per the user)",
    "bench": "Bench press with a competition pause on heavy and test sets",
    "deadlift": "Deadlift in the user's competition stance",
    "ohp": "Overhead press - secondary, never true-maxed"
   },
   "removedFromMainLifts": {
    "frontSquat": "now a squatVariation option",
    "hipThrust": "accessory pattern hipExtension",
    "weightedPullup": "accessory pattern verticalPull"
   },
   "daysPerWeek": {
    "beginner": {"min": 2, "max": 4, "default": 3},
    "intermediate": {"min": 3, "max": 5, "default": 4},
    "advanced": {"min": 3, "max": 6, "default": 4},
    "elite": {"min": 4, "max": 7, "default": 5}
   },
   "blocksByTier": {
    "beginner": {"heavy": "linearT1", "volume": "linearT2", "lifts": ["squat", "bench", "deadlift", "ohp"]},
    "intermediate": {"all": "plWeekly"},
    "advanced": {"all": "plBlock"},
    "elite": {"all": "plElite"}
   },
   "templatesBeginner": {
    "2": [
     {
      "day": 0,
      "label": "Full A",
      "sessions": [{"lift": "squat", "role": "heavy"}, {"lift": "bench", "role": "heavy"}],
      "accessories": [
       {"pattern": "horizontalPull", "sets": 3, "reps": [8, 12]},
       {"pattern": "coreAntiExtension", "sets": 2, "reps": [8, 12]}
      ]
     },
     {
      "day": 3,
      "label": "Full B",
      "sessions": [{"lift": "deadlift", "role": "heavy"}, {"lift": "bench", "role": "volume"}, {"lift": "squat", "role": "volume"}],
      "accessories": [{"pattern": "verticalPull", "sets": 3, "reps": [6, 10]}]
     }
    ],
    "3": [
     {
      "day": 0,
      "label": "Squat + Bench",
      "sessions": [{"lift": "squat", "role": "heavy"}, {"lift": "bench", "role": "heavy"}],
      "accessories": [
       {"pattern": "horizontalPull", "sets": 3, "reps": [8, 12]},
       {"pattern": "coreAntiExtension", "sets": 2, "reps": [8, 12]}
      ]
     },
     {
      "day": 2,
      "label": "Deadlift + Bench volume",
      "sessions": [{"lift": "deadlift", "role": "heavy"}, {"lift": "bench", "role": "volume"}],
      "accessories": [{"pattern": "verticalPull", "sets": 3, "reps": [6, 10]}, {"pattern": "kneeFlexion", "sets": 2, "reps": [10, 15]}]
     },
     {
      "day": 4,
      "label": "Squat volume + Bench + Press",
      "sessions": [{"lift": "squat", "role": "volume"}, {"lift": "bench", "role": "heavy"}, {"lift": "ohp", "role": "volume"}],
      "accessories": [{"pattern": "horizontalPull", "sets": 3, "reps": [8, 12]}]
     }
    ],
    "4": [
     {
      "day": 0,
      "label": "Squat + Bench volume",
      "sessions": [{"lift": "squat", "role": "heavy"}, {"lift": "bench", "role": "volume"}],
      "accessories": [
       {"pattern": "kneeFlexion", "sets": 3, "reps": [10, 15]},
       {"pattern": "coreAntiExtension", "sets": 2, "reps": [8, 12]}
      ]
     },
     {
      "day": 1,
      "label": "Bench + Press volume",
      "sessions": [{"lift": "bench", "role": "heavy"}, {"lift": "ohp", "role": "volume"}],
      "accessories": [
       {"pattern": "horizontalPull", "sets": 3, "reps": [8, 12]},
       {"pattern": "elbowExtension", "sets": 2, "reps": [10, 15]}
      ]
     },
     {
      "day": 3,
      "label": "Deadlift + Squat volume",
      "sessions": [{"lift": "deadlift", "role": "heavy"}, {"lift": "squat", "role": "volume"}],
      "accessories": [{"pattern": "verticalPull", "sets": 3, "reps": [6, 10]}, {"pattern": "coreFlexion", "sets": 2, "reps": [10, 15]}]
     },
     {
      "day": 4,
      "label": "Press + Bench volume",
      "sessions": [{"lift": "ohp", "role": "heavy"}, {"lift": "bench", "role": "volume"}],
      "accessories": [
       {"pattern": "horizontalPull", "sets": 3, "reps": [8, 12]},
       {"pattern": "elbowFlexion", "sets": 2, "reps": [10, 15]},
       {"pattern": "lateralDelt", "sets": 2, "reps": [12, 20]}
      ]
     }
    ]
   },
   "templates": {
    "3": [
     {
      "day": 0,
      "label": "Squat heavy / Bench medium",
      "sessions": [{"lift": "squat", "role": "heavy"}, {"lift": "bench", "role": "medium"}],
      "accessories": [
       {"pattern": "horizontalPull", "sets": 4, "reps": [8, 12]},
       {"pattern": "kneeFlexion", "sets": 3, "reps": [10, 15]},
       {"pattern": "hipExtension", "sets": 3, "reps": [8, 12], "countsAs": "hinge"}
      ]
     },
     {
      "day": 2,
      "label": "Deadlift heavy / Bench variation",
      "sessions": [{"lift": "deadlift", "role": "heavy"}, {"lift": "bench", "role": "volume", "variant": "benchVariation"}],
      "accessories": [
       {"pattern": "verticalPull", "sets": 4, "reps": [6, 10]},
       {"pattern": "coreAntiExtension", "sets": 3, "reps": [8, 12]}
      ]
     },
     {
      "day": 4,
      "label": "Bench heavy / Squat medium",
      "sessions": [
       {"lift": "bench", "role": "heavy"},
       {"lift": "squat", "role": "medium", "maxTier": "intermediate"},
       {"lift": "squat", "role": "volume", "variant": "squatVariation", "minTier": "advanced"},
       {"lift": "ohp", "role": "medium"}
      ],
      "accessories": [
       {"pattern": "horizontalPull", "sets": 3, "reps": [8, 12]},
       {"pattern": "elbowExtension", "sets": 3, "reps": [10, 15]}
      ]
     }
    ],
    "4": [
     {
      "day": 0,
      "label": "Squat heavy / Bench medium",
      "sessions": [{"lift": "squat", "role": "heavy"}, {"lift": "bench", "role": "medium"}],
      "accessories": [
       {"pattern": "horizontalPull", "sets": 4, "reps": [8, 12]},
       {"pattern": "kneeFlexion", "sets": 3, "reps": [10, 15]},
       {"pattern": "hipExtension", "sets": 3, "reps": [8, 12], "countsAs": "hinge"}
      ]
     },
     {
      "day": 1,
      "label": "Bench heavy / Press",
      "sessions": [
       {"lift": "bench", "role": "heavy"},
       {"lift": "squat", "role": "light", "minTier": "advanced"},
       {"lift": "ohp", "role": "medium"}
      ],
      "accessories": [{"pattern": "verticalPull", "sets": 4, "reps": [6, 10]}, {"pattern": "elbowExtension", "sets": 3, "reps": [10, 15]}]
     },
     {
      "day": 3,
      "label": "Deadlift heavy / Squat variation",
      "sessions": [
       {"lift": "deadlift", "role": "heavy"},
       {"lift": "squat", "role": "volume", "variant": "squatVariation"},
       {"lift": "bench", "role": "light", "minTier": "elite"}
      ],
      "accessories": [
       {"pattern": "horizontalPull", "sets": 3, "reps": [8, 12]},
       {"pattern": "coreAntiExtension", "sets": 3, "reps": [8, 12]}
      ]
     },
     {
      "day": 4,
      "label": "Bench variation / light Squat",
      "sessions": [
       {"lift": "bench", "role": "volume", "variant": "benchVariation"},
       {"lift": "squat", "role": "light", "minTier": "elite"}
      ],
      "accessories": [
       {"pattern": "verticalPull", "sets": 3, "reps": [8, 12]},
       {"pattern": "lateralDelt", "sets": 3, "reps": [12, 20]},
       {"pattern": "elbowFlexion", "sets": 3, "reps": [10, 15]}
      ]
     }
    ],
    "5": [
     {
      "day": 0,
      "label": "Squat heavy / Bench medium",
      "sessions": [{"lift": "squat", "role": "heavy"}, {"lift": "bench", "role": "medium"}],
      "accessories": [
       {"pattern": "horizontalPull", "sets": 4, "reps": [8, 12]},
       {"pattern": "kneeFlexion", "sets": 3, "reps": [10, 15]},
       {"pattern": "hipExtension", "sets": 3, "reps": [8, 12], "countsAs": "hinge"}
      ]
     },
     {
      "day": 1,
      "label": "Bench heavy / Squat light",
      "sessions": [{"lift": "bench", "role": "heavy"}, {"lift": "squat", "role": "light"}],
      "accessories": [{"pattern": "verticalPull", "sets": 4, "reps": [6, 10]}, {"pattern": "elbowExtension", "sets": 3, "reps": [10, 15]}]
     },
     {
      "day": 2,
      "label": "Deadlift heavy",
      "sessions": [{"lift": "deadlift", "role": "heavy"}, {"lift": "bench", "role": "light", "minTier": "advanced"}],
      "accessories": [
       {"pattern": "horizontalPull", "sets": 3, "reps": [8, 12]},
       {"pattern": "coreAntiExtension", "sets": 3, "reps": [8, 12]}
      ]
     },
     {
      "day": 4,
      "label": "Squat medium / Bench medium / Press",
      "sessions": [
       {"lift": "squat", "role": "medium", "minTier": "advanced"},
       {"lift": "squat", "role": "volume", "variant": "squatVariation", "maxTier": "intermediate"},
       {"lift": "bench", "role": "medium"},
       {"lift": "ohp", "role": "medium"}
      ],
      "accessories": [{"pattern": "lateralDelt", "sets": 3, "reps": [12, 20]}, {"pattern": "horizontalPull", "sets": 3, "reps": [8, 12]}]
     },
     {
      "day": 5,
      "label": "Bench variation / Hinge variation",
      "sessions": [
       {"lift": "bench", "role": "volume", "variant": "benchVariation"},
       {"lift": "deadlift", "role": "volume", "variant": "hingeVariation", "minTier": "advanced"}
      ],
      "accessories": [
       {"pattern": "verticalPull", "sets": 3, "reps": [8, 12]},
       {"pattern": "elbowFlexion", "sets": 3, "reps": [10, 15]},
       {"pattern": "rearDelt", "sets": 2, "reps": [12, 20]}
      ]
     }
    ],
    "6": [
     {
      "day": 0,
      "label": "Squat heavy / Bench medium",
      "sessions": [{"lift": "squat", "role": "heavy"}, {"lift": "bench", "role": "medium"}],
      "accessories": [{"pattern": "horizontalPull", "sets": 4, "reps": [8, 12]}]
     },
     {
      "day": 1,
      "label": "Bench heavy / Squat light",
      "sessions": [{"lift": "bench", "role": "heavy"}, {"lift": "squat", "role": "light"}],
      "accessories": [{"pattern": "verticalPull", "sets": 4, "reps": [6, 10]}, {"pattern": "elbowExtension", "sets": 3, "reps": [10, 15]}]
     },
     {
      "day": 2,
      "label": "Deadlift heavy / Bench light",
      "sessions": [{"lift": "deadlift", "role": "heavy"}, {"lift": "bench", "role": "light"}],
      "accessories": [
       {"pattern": "horizontalPull", "sets": 3, "reps": [8, 12]},
       {"pattern": "coreAntiExtension", "sets": 3, "reps": [8, 12]}
      ]
     },
     {
      "day": 3,
      "label": "Bench medium / Squat light / Press",
      "sessions": [{"lift": "bench", "role": "medium"}, {"lift": "squat", "role": "light"}, {"lift": "ohp", "role": "medium"}],
      "accessories": [{"pattern": "lateralDelt", "sets": 3, "reps": [12, 20]}, {"pattern": "rearDelt", "sets": 2, "reps": [12, 20]}]
     },
     {
      "day": 4,
      "label": "Squat medium / Bench variation",
      "sessions": [{"lift": "squat", "role": "medium"}, {"lift": "bench", "role": "volume", "variant": "benchVariation"}],
      "accessories": [{"pattern": "horizontalPull", "sets": 3, "reps": [8, 12]}, {"pattern": "kneeFlexion", "sets": 3, "reps": [10, 15]}]
     },
     {
      "day": 5,
      "label": "Hinge variation / Bench light",
      "sessions": [
       {"lift": "deadlift", "role": "volume", "variant": "hingeVariation"},
       {"lift": "bench", "role": "light", "minTier": "elite"}
      ],
      "accessories": [{"pattern": "verticalPull", "sets": 3, "reps": [8, 12]}, {"pattern": "elbowFlexion", "sets": 3, "reps": [10, 15]}]
     }
    ],
    "7": "Use the 6-day template for days 0-5, then add day 6 from extraDay7.",
    "extraDay7": {
     "day": 6,
     "label": "Recovery / GPP",
     "sessions": [],
     "accessories": [
      {"pattern": "carry", "sets": 3, "reps": [30, 40], "unit": "m"},
      {"pattern": "coreFlexion", "sets": 3, "reps": [10, 15]},
      {"pattern": "rearDelt", "sets": 2, "reps": [15, 25]},
      {"pattern": "elbowFlexion", "sets": 2, "reps": [12, 20]}
     ]
    }
   }
  },
  "strengthHypertrophy": {
   "name": "Strength + Hypertrophy",
   "mainLifts": {
    "squat": "Back squat",
    "bench": "Bench press (touch-and-go allowed)",
    "deadlift": "Deadlift (conventional or sumo)",
    "ohp": "Overhead press"
   },
   "daysPerWeek": {
    "beginner": {"min": 2, "max": 4, "default": 3},
    "intermediate": {"min": 3, "max": 5, "default": 4},
    "advanced": {"min": 3, "max": 6, "default": 4},
    "elite": {"min": 4, "max": 7, "default": 5, "note": "7 = the 6-day template plus an accessory-only day"}
   },
   "blocksByTier": {
    "beginner": {"heavy": "shLinearT1", "volume": "linearT2", "lifts": ["squat", "bench", "deadlift", "ohp"]},
    "intermediate": {"all": "shWeekly"},
    "advanced": {"all": "shBlock"},
    "elite": {"all": "shElite"}
   },
   "templatesBeginner": {
    "2": [
     {
      "day": 0,
      "label": "Full body A",
      "sessions": [{"lift": "squat", "role": "heavy"}, {"lift": "bench", "role": "heavy"}],
      "accessories": [
       {"pattern": "horizontalPull", "sets": 3, "reps": [8, 12]},
       {"pattern": "lateralDelt", "sets": 2, "reps": [12, 20]},
       {"pattern": "elbowFlexion", "sets": 2, "reps": [10, 15]},
       {"pattern": "kneeFlexion", "sets": 2, "reps": [10, 15]}
      ]
     },
     {
      "day": 3,
      "label": "Full body B",
      "sessions": [{"lift": "deadlift", "role": "heavy"}, {"lift": "ohp", "role": "heavy"}],
      "accessories": [
       {"pattern": "verticalPull", "sets": 3, "reps": [8, 12]},
       {"pattern": "kneeDominantUnilateral", "sets": 2, "reps": [8, 12]},
       {"pattern": "chestIsolation", "sets": 2, "reps": [10, 15]},
       {"pattern": "elbowExtension", "sets": 2, "reps": [10, 15]}
      ]
     }
    ],
    "3": [
     {
      "day": 0,
      "label": "Full body A",
      "sessions": [{"lift": "squat", "role": "heavy"}, {"lift": "bench", "role": "volume"}],
      "accessories": [
       {"pattern": "horizontalPull", "sets": 3, "reps": [8, 12]},
       {"pattern": "lateralDelt", "sets": 3, "reps": [12, 20]},
       {"pattern": "elbowFlexion", "sets": 2, "reps": [10, 15]}
      ]
     },
     {
      "day": 2,
      "label": "Full body B",
      "sessions": [{"lift": "deadlift", "role": "heavy"}, {"lift": "ohp", "role": "heavy"}],
      "accessories": [
       {"pattern": "verticalPull", "sets": 3, "reps": [8, 12]},
       {"pattern": "kneeDominantUnilateral", "sets": 2, "reps": [8, 12]},
       {"pattern": "elbowExtension", "sets": 2, "reps": [10, 15]}
      ]
     },
     {
      "day": 4,
      "label": "Full body C",
      "sessions": [{"lift": "bench", "role": "heavy"}, {"lift": "squat", "role": "volume"}],
      "accessories": [
       {"pattern": "horizontalPull", "sets": 3, "reps": [8, 12]},
       {"pattern": "kneeFlexion", "sets": 3, "reps": [10, 15]},
       {"pattern": "calf", "sets": 3, "reps": [10, 15]}
      ]
     }
    ],
    "4": [
     {
      "day": 0,
      "label": "Lower A",
      "sessions": [{"lift": "squat", "role": "heavy"}, {"lift": "deadlift", "role": "volume", "variant": "hingeVariation"}],
      "accessories": [
       {"pattern": "kneeFlexion", "sets": 3, "reps": [10, 15]},
       {"pattern": "calf", "sets": 3, "reps": [10, 15]},
       {"pattern": "coreAntiExtension", "sets": 2, "reps": [8, 12]}
      ]
     },
     {
      "day": 1,
      "label": "Upper A",
      "sessions": [{"lift": "bench", "role": "heavy"}, {"lift": "ohp", "role": "volume"}],
      "accessories": [
       {"pattern": "horizontalPull", "sets": 3, "reps": [8, 12]},
       {"pattern": "verticalPull", "sets": 3, "reps": [8, 12]},
       {"pattern": "elbowExtension", "sets": 2, "reps": [10, 15]}
      ]
     },
     {
      "day": 3,
      "label": "Lower B",
      "sessions": [{"lift": "deadlift", "role": "heavy"}, {"lift": "squat", "role": "volume"}],
      "accessories": [{"pattern": "kneeExtension", "sets": 3, "reps": [10, 15]}, {"pattern": "calf", "sets": 3, "reps": [10, 15]}]
     },
     {
      "day": 4,
      "label": "Upper B",
      "sessions": [{"lift": "ohp", "role": "heavy"}, {"lift": "bench", "role": "volume"}],
      "accessories": [
       {"pattern": "verticalPull", "sets": 3, "reps": [8, 12]},
       {"pattern": "horizontalPull", "sets": 3, "reps": [8, 12]},
       {"pattern": "lateralDelt", "sets": 3, "reps": [12, 20]},
       {"pattern": "elbowFlexion", "sets": 2, "reps": [10, 15]}
      ]
     }
    ]
   },
   "templates": {
    "3": [
     {
      "day": 0,
      "label": "Full body - squat focus",
      "sessions": [{"lift": "squat", "role": "heavy"}, {"lift": "bench", "role": "volume"}],
      "accessories": [
       {"pattern": "horizontalPull", "sets": 3, "reps": [8, 12]},
       {"pattern": "lateralDelt", "sets": 3, "reps": [12, 20]},
       {"pattern": "elbowFlexion", "sets": 3, "reps": [10, 15]}
      ]
     },
     {
      "day": 2,
      "label": "Full body - hinge + press",
      "sessions": [{"lift": "deadlift", "role": "heavy"}, {"lift": "ohp", "role": "medium"}],
      "accessories": [
       {"pattern": "verticalPull", "sets": 4, "reps": [8, 12]},
       {"pattern": "kneeDominantUnilateral", "sets": 3, "reps": [8, 12]},
       {"pattern": "elbowExtension", "sets": 3, "reps": [10, 15]}
      ]
     },
     {
      "day": 4,
      "label": "Full body - bench focus",
      "sessions": [{"lift": "bench", "role": "heavy"}, {"lift": "squat", "role": "volume"}],
      "accessories": [
       {"pattern": "horizontalPull", "sets": 3, "reps": [8, 12]},
       {"pattern": "kneeFlexion", "sets": 3, "reps": [10, 15]},
       {"pattern": "rearDelt", "sets": 2, "reps": [12, 20]},
       {"pattern": "calf", "sets": 3, "reps": [10, 15]}
      ]
     }
    ],
    "4": [
     {
      "day": 0,
      "label": "Lower - strength",
      "sessions": [{"lift": "squat", "role": "heavy"}, {"lift": "deadlift", "role": "volume", "variant": "hingeVariation"}],
      "accessories": [
       {"pattern": "kneeFlexion", "sets": 3, "reps": [10, 15]},
       {"pattern": "calf", "sets": 3, "reps": [10, 15]},
       {"pattern": "coreAntiExtension", "sets": 3, "reps": [8, 12]}
      ]
     },
     {
      "day": 1,
      "label": "Upper - strength",
      "sessions": [{"lift": "bench", "role": "heavy"}, {"lift": "ohp", "role": "medium"}],
      "accessories": [
       {"pattern": "horizontalPull", "sets": 4, "reps": [6, 10], "stress": 2},
       {"pattern": "verticalPull", "sets": 3, "reps": [6, 10]},
       {"pattern": "elbowFlexion", "sets": 3, "reps": [8, 12]}
      ]
     },
     {
      "day": 3,
      "label": "Lower - hypertrophy",
      "sessions": [{"lift": "deadlift", "role": "heavy"}, {"lift": "squat", "role": "volume", "variant": "squatVariation"}],
      "accessories": [
       {"pattern": "kneeExtension", "sets": 3, "reps": [10, 15]},
       {"pattern": "kneeFlexion", "sets": 3, "reps": [10, 15]},
       {"pattern": "calf", "sets": 3, "reps": [10, 15]}
      ]
     },
     {
      "day": 4,
      "label": "Upper - hypertrophy",
      "sessions": [{"lift": "bench", "role": "volume", "variant": "benchVariation"}, {"lift": "ohp", "role": "volume"}],
      "accessories": [
       {"pattern": "verticalPull", "sets": 3, "reps": [8, 12]},
       {"pattern": "horizontalPull", "sets": 3, "reps": [10, 15]},
       {"pattern": "lateralDelt", "sets": 4, "reps": [12, 20]},
       {"pattern": "elbowExtension", "sets": 3, "reps": [10, 15]},
       {"pattern": "elbowFlexion", "sets": 2, "reps": [10, 15]}
      ]
     }
    ],
    "5": [
     {
      "day": 0,
      "label": "Lower - strength",
      "sessions": [{"lift": "squat", "role": "heavy"}, {"lift": "deadlift", "role": "volume", "variant": "hingeVariation"}],
      "accessories": [{"pattern": "kneeFlexion", "sets": 3, "reps": [10, 15]}, {"pattern": "calf", "sets": 3, "reps": [10, 15]}]
     },
     {
      "day": 1,
      "label": "Upper - strength",
      "sessions": [{"lift": "bench", "role": "heavy"}, {"lift": "ohp", "role": "medium"}],
      "accessories": [
       {"pattern": "horizontalPull", "sets": 3, "reps": [6, 10]},
       {"pattern": "verticalPull", "sets": 3, "reps": [6, 10]},
       {"pattern": "elbowExtension", "sets": 3, "reps": [10, 15]}
      ]
     },
     {
      "day": 2,
      "label": "Deadlift + Pull",
      "sessions": [{"lift": "deadlift", "role": "heavy"}],
      "accessories": [
       {"pattern": "verticalPull", "sets": 3, "reps": [8, 12]},
       {"pattern": "horizontalPull", "sets": 3, "reps": [8, 12], "stress": 2},
       {"pattern": "rearDelt", "sets": 3, "reps": [12, 20]},
       {"pattern": "elbowFlexion", "sets": 3, "reps": [10, 15]}
      ]
     },
     {
      "day": 4,
      "label": "Push - hypertrophy",
      "sessions": [{"lift": "bench", "role": "volume", "variant": "benchVariation"}, {"lift": "ohp", "role": "volume"}],
      "accessories": [
       {"pattern": "chestIsolation", "sets": 3, "reps": [10, 15]},
       {"pattern": "lateralDelt", "sets": 4, "reps": [12, 20]},
       {"pattern": "elbowExtension", "sets": 3, "reps": [10, 15]}
      ]
     },
     {
      "day": 5,
      "label": "Legs - hypertrophy",
      "sessions": [{"lift": "squat", "role": "volume", "variant": "squatVariation"}],
      "accessories": [
       {"pattern": "kneeDominantUnilateral", "sets": 3, "reps": [8, 12]},
       {"pattern": "kneeExtension", "sets": 3, "reps": [10, 15]},
       {"pattern": "kneeFlexion", "sets": 3, "reps": [10, 15]},
       {"pattern": "hipExtension", "sets": 3, "reps": [8, 12]},
       {"pattern": "calf", "sets": 3, "reps": [10, 15]}
      ]
     }
    ],
    "6": [
     {
      "day": 0,
      "label": "Legs - strength",
      "sessions": [{"lift": "squat", "role": "heavy"}, {"lift": "deadlift", "role": "volume", "variant": "hingeVariation"}],
      "accessories": [{"pattern": "kneeFlexion", "sets": 3, "reps": [10, 15]}, {"pattern": "calf", "sets": 3, "reps": [10, 15]}]
     },
     {
      "day": 1,
      "label": "Push - strength",
      "sessions": [{"lift": "bench", "role": "heavy"}, {"lift": "ohp", "role": "medium"}],
      "accessories": [
       {"pattern": "chestIsolation", "sets": 2, "reps": [10, 15]},
       {"pattern": "lateralDelt", "sets": 3, "reps": [12, 20]},
       {"pattern": "elbowExtension", "sets": 3, "reps": [8, 12]}
      ]
     },
     {
      "day": 2,
      "label": "Pull - strength",
      "sessions": [],
      "accessories": [
       {"pattern": "horizontalPull", "sets": 4, "reps": [6, 10], "stress": 2},
       {"pattern": "verticalPull", "sets": 4, "reps": [6, 10], "stress": 2},
       {"pattern": "rearDelt", "sets": 3, "reps": [12, 20]},
       {"pattern": "elbowFlexion", "sets": 3, "reps": [8, 12]}
      ]
     },
     {
      "day": 3,
      "label": "Legs - deadlift + volume",
      "sessions": [{"lift": "deadlift", "role": "heavy"}, {"lift": "squat", "role": "volume", "variant": "squatVariation"}],
      "accessories": [{"pattern": "kneeExtension", "sets": 3, "reps": [10, 15]}, {"pattern": "calf", "sets": 3, "reps": [10, 15]}]
     },
     {
      "day": 4,
      "label": "Push - hypertrophy",
      "sessions": [{"lift": "bench", "role": "volume", "variant": "benchVariation"}, {"lift": "ohp", "role": "volume"}],
      "accessories": [
       {"pattern": "chestIsolation", "sets": 3, "reps": [10, 15]},
       {"pattern": "lateralDelt", "sets": 4, "reps": [12, 20]},
       {"pattern": "elbowExtension", "sets": 3, "reps": [10, 15]}
      ]
     },
     {
      "day": 5,
      "label": "Pull - hypertrophy",
      "sessions": [{"lift": "squat", "role": "light", "minTier": "elite"}],
      "accessories": [
       {"pattern": "verticalPull", "sets": 3, "reps": [10, 15]},
       {"pattern": "horizontalPull", "sets": 3, "reps": [10, 15]},
       {"pattern": "rearDelt", "sets": 3, "reps": [15, 25]},
       {"pattern": "elbowFlexion", "sets": 3, "reps": [10, 15]},
       {"pattern": "hipExtension", "sets": 3, "reps": [8, 12]}
      ]
     }
    ],
    "7": "Use the 6-day template for days 0-5, then add day 6 from extraDay7.",
    "extraDay7": {
     "day": 6,
     "label": "Accessory / pump",
     "sessions": [],
     "accessories": [
      {"pattern": "lateralDelt", "sets": 3, "reps": [15, 25]},
      {"pattern": "elbowFlexion", "sets": 2, "reps": [12, 20]},
      {"pattern": "elbowExtension", "sets": 2, "reps": [12, 20]},
      {"pattern": "coreFlexion", "sets": 3, "reps": [10, 15]}
     ]
    }
   }
  }
 },
 "blocks": {
  "linearT1": {
   "key": "linearT1",
   "label": "Linear Progression",
   "type": "barbell",
   "progression": "linear",
   "testType": "amrap",
   "lp": {
    "stages": [
     {"sets": 3, "reps": 5, "lastSetAmrap": true},
     {"sets": 4, "reps": 3, "lastSetAmrap": true},
     {"sets": 6, "reps": 2, "lastSetAmrap": true}
    ],
    "liftOverrides": {"deadlift": {"stages": [{"sets": 2, "reps": 5}, {"sets": 3, "reps": 3}, {"sets": 5, "reps": 2}]}},
    "startRir": 3,
    "increment": {"squat": [5, 2.5], "deadlift": [5, 2.5], "bench": [2.5, 1.25], "ohp": [2.5, 1.25]},
    "resetFactor": 0.9
   },
   "test": {"protocol": "amrap"}
  },
  "shLinearT1": {
   "key": "shLinearT1",
   "label": "Linear Progression (Strength + Size)",
   "type": "barbell",
   "progression": "linear",
   "testType": "amrap",
   "lp": {
    "stages": [
     {"sets": 3, "reps": 6, "lastSetAmrap": true},
     {"sets": 3, "reps": 5, "lastSetAmrap": true},
     {"sets": 4, "reps": 3, "lastSetAmrap": true}
    ],
    "liftOverrides": {"deadlift": {"stages": [{"sets": 2, "reps": 6}, {"sets": 2, "reps": 5}, {"sets": 3, "reps": 3}]}},
    "startRir": 3,
    "increment": {"squat": [5, 2.5], "deadlift": [5, 2.5], "bench": [2.5, 1.25], "ohp": [2.5, 1.25]},
    "resetFactor": 0.9
   },
   "test": {"protocol": "amrap"}
  },
  "linearT2": {
   "key": "linearT2",
   "label": "Linear Progression - volume",
   "type": "barbell",
   "progression": "linear",
   "lp": {
    "stages": [{"sets": 3, "reps": 10}, {"sets": 3, "reps": 8}, {"sets": 3, "reps": 6}],
    "startRir": 3,
    "increment": {"squat": [2.5, 2.5], "deadlift": [2.5, 2.5], "bench": [1.25, 1.25], "ohp": [1.25, 1.25]},
    "resetFactor": 0.9,
    "variantLoadFactor": "applies when the slot names a variant"
   }
  },
  "plWeekly": {
   "key": "plWeekly",
   "label": "Weekly Undulating (Heavy / Medium / Light)",
   "type": "barbell",
   "progression": "weekly",
   "testType": "e1rm",
   "phases": [
    {
     "kind": "accumulation",
     "sets": 4,
     "reps": 6,
     "rir": {"start": 3, "end": 2},
     "share": 2,
     "style": "Competition technique, same groove every rep"
    },
    {
     "kind": "strength",
     "sets": [4, 5],
     "reps": 4,
     "rir": {"start": 3, "end": 1.5},
     "share": 2,
     "style": "Brace hard, competition pause on bench"
    },
    {
     "kind": "intensification",
     "topSet": {"reps": 1, "rir": {"start": 2, "end": 2}},
     "sets": 4,
     "reps": 2,
     "rir": {"start": 2.5, "end": 1.5},
     "share": 1,
     "style": "Single at RPE 8, then doubles"
    }
   ],
   "liftOverrides": {"deadlift": {"setsDelta": -1}, "ohp": {"setsDelta": 0}},
   "volume": {"sets": 4, "reps": [6, 4], "rirStart": 3, "rirEnd": 2, "style": "Variation - loadFactor from the slot's variant"},
   "taper": {"heavy": {"topSet": {"reps": 1, "rir": 2}, "sets": 2, "reps": 2, "rir": 3}, "setsFactor": 0.5},
   "test": {"protocol": "e1rmTopSingle"}
  },
  "plBlock": {
   "key": "plBlock",
   "label": "Block: Accumulate / Transmute / Realise",
   "type": "barbell",
   "progression": "block",
   "testType": "e1rm",
   "phases": [
    {
     "kind": "accumulation",
     "topSet": {"reps": 5, "rir": {"start": 3, "end": 2}},
     "backoff": {"sets": [3, 4, 4], "reps": 5, "drop": 0.05},
     "share": 2,
     "style": "Top set, then back-offs at -5%"
    },
    {
     "kind": "transmutation",
     "topSet": {"reps": 3, "rir": {"start": 2.5, "end": 1.5}},
     "backoff": {"sets": [3, 4], "reps": 3, "drop": 0.05},
     "share": 2,
     "style": "Top triple, then back-offs at -5%"
    },
    {
     "kind": "realization",
     "topSet": {"reps": 1, "rir": {"start": 2, "end": 1}},
     "backoff": {"sets": 3, "reps": 2, "drop": 0.1},
     "share": 1,
     "style": "Top single RPE 8 -> 9, doubles at -10%"
    }
   ],
   "liftOverrides": {"deadlift": {"backoffSetsDelta": -1}},
   "volume": {"sets": [3, 4], "reps": [5, 3], "rirStart": 3, "rirEnd": 2},
   "taper": {"heavy": {"topSet": {"reps": 1, "rir": 2}, "backoff": {"sets": 2, "reps": 2, "drop": 0.1}}, "setsFactor": 0.5},
   "test": {"protocol": "e1rmTopSingle", "trueMaxWhen": "L >= 8 and 12+ weeks since the last true max"}
  },
  "plElite": {
   "key": "plElite",
   "label": "High-Frequency Block (RPE)",
   "type": "barbell",
   "progression": "block",
   "testType": "e1rm",
   "phases": [
    {
     "kind": "accumulation",
     "topSet": {"reps": 4, "rir": {"start": 3, "end": 2}},
     "backoff": {"sets": [4, 5, 5], "reps": 4, "drop": 0.06},
     "share": 2,
     "style": "Top set RPE 7-8, back-offs at -6%"
    },
    {
     "kind": "strength",
     "topSet": {"reps": 2, "rir": {"start": 2.5, "end": 1.5}},
     "backoff": {"sets": [4, 5], "reps": 3, "drop": 0.07},
     "share": 2,
     "style": "Top double, back-off triples"
    },
    {
     "kind": "peak",
     "topSet": {"reps": 1, "rir": {"start": 2, "end": 1}},
     "backoff": {"sets": 3, "reps": 1, "drop": 0.08},
     "share": 1,
     "style": "Top single RPE 8 -> 9, back-off singles"
    }
   ],
   "liftOverrides": {"deadlift": {"backoffSetsDelta": -2}},
   "volume": {"sets": [3, 4], "reps": [5, 3], "rirStart": 3, "rirEnd": 2},
   "taper": {
    "weeks": [
     {"setsFactor": 0.7, "heavy": {"topSet": {"reps": 1, "rir": 1.5}}},
     {"setsFactor": 0.5, "heavy": {"topSet": {"reps": 1, "rir": 2.5}}, "note": "opener, 5-7 days out"}
    ]
   },
   "test": {
    "protocol": "e1rmTopSingle",
    "trueMaxWhen": "meet date, or L >= 8 with T, and 12+ weeks since the last true max"
   }
  },
  "shWeekly": {
   "key": "shWeekly",
   "label": "Weekly Strength + Size",
   "type": "barbell",
   "progression": "weekly",
   "testType": "e1rm",
   "phases": [
    {
     "kind": "hypertrophy",
     "sets": 4,
     "reps": 6,
     "rir": {"start": 3, "end": 2},
     "share": 1,
     "style": "Controlled lowering, full range"
    },
    {
     "kind": "strength",
     "sets": 4,
     "reps": 5,
     "rir": {"start": 2.5, "end": 1.5},
     "share": 1,
     "style": "Same groove every rep"
    },
    {
     "kind": "intensification",
     "sets": 4,
     "reps": 4,
     "rir": {"start": 2.5, "end": 1.5},
     "share": 1,
     "style": "Heavier fours, stop 1-2 short of failure"
    }
   ],
   "liftOverrides": {"deadlift": {"setsDelta": -1}},
   "volume": {"sets": 3, "reps": [10, 8], "rirStart": 3, "rirEnd": 1},
   "test": {"protocol": "e1rmTopSingle", "variant": "top triple @ RPE 9"}
  },
  "shBlock": {
   "key": "shBlock",
   "label": "Hypertrophy / Strength Block",
   "type": "barbell",
   "progression": "block",
   "testType": "e1rm",
   "phases": [
    {
     "kind": "hypertrophy",
     "topSet": {"reps": 6, "rir": {"start": 2, "end": 1}},
     "backoff": {"sets": [3, 3, 4], "reps": 6, "drop": 0.05},
     "share": 2
    },
    {
     "kind": "strength",
     "topSet": {"reps": 4, "rir": {"start": 2, "end": 1}},
     "backoff": {"sets": 3, "reps": 4, "drop": 0.06},
     "share": 2
    },
    {
     "kind": "realization",
     "topSet": {"reps": 2, "rir": {"start": 2, "end": 1}},
     "backoff": {"sets": 2, "reps": 4, "drop": 0.1},
     "share": 1
    }
   ],
   "liftOverrides": {"deadlift": {"backoffSetsDelta": -1}},
   "volume": {"sets": [3, 4], "reps": [10, 8], "rirStart": 3, "rirEnd": 1},
   "accessoryRamp": {"startFactor": 0.8, "endFactor": 1.3, "perWave": true, "realizationFactor": 0.7},
   "taper": {"heavy": {"topSet": {"reps": 2, "rir": 2}, "backoff": {"sets": 1, "reps": 4, "drop": 0.12}}, "setsFactor": 0.5},
   "test": {"protocol": "e1rmTopSingle", "variant": "top triple @ RPE 9"}
  },
  "shElite": {
   "key": "shElite",
   "label": "Specialisation Block",
   "type": "barbell",
   "progression": "block",
   "testType": "e1rm",
   "inherits": "shBlock",
   "specialization": {
    "priorityMusclesMax": 2,
    "prioritySets": {"start": "MAV low end", "end": "MRV", "stepPerWeek": 2},
    "nonPriority": "MV/MEV: 4-8 sets",
    "rotateAfterBlocks": 2
   },
   "accessoryRamp": {"startFactor": 0.8, "endFactor": 1.4, "perWave": true, "realizationFactor": 0.7},
   "test": {"protocol": "e1rmTopSingle", "variant": "top triple @ RPE 9"}
  }
 },
 "frequencyPerMainLift": "Generated from the templates - see section B of the markdown."
}
```

---

## Sources

Papers (DOI or PubMed where retrieved):
- Amdi C, Spence AJ, Helms ER, McGuigan MR (2025). Exploring exercise specificity in powerlifting: a survey of powerlifters' training practices. PubMed 41166696.
- Androulakis-Korakakis P et al. (2021). The minimum effective training dose required for 1RM strength in powerlifters. Front Sports Act Living 3:713655. https://doi.org/10.3389/fspor.2021.713655
- Baz-Valle E et al. (2022). A systematic review of the effects of different resistance training volumes on muscle hypertrophy. J Hum Kinet 81:199-210. PubMed 35291645.
- Bell L et al. (2022). Coaches' perceptions, practices and experiences of deloading in strength and physique sports. Front Sports Act Living 4:1073223. https://doi.org/10.3389/fspor.2022.1073223
- Bell L et al. (2023). Integrating deloading into strength and physique sports training programmes: an international Delphi consensus approach. Sports Med Open 9:87. PMC10511399.
- Coleman M et al. (2024). Gaining more from doing less? The effects of a one-week deload period during supervised resistance training. PeerJ 12:e16777. https://doi.org/10.7717/peerj.16777
- Grgic J et al. (2018). Effect of resistance training frequency on gains in muscular strength: a systematic review and meta-analysis. Sports Med 48(5):1207-1220. PubMed 29470825.
- Grgic J et al. (2020). Test-retest reliability of the one-repetition maximum (1RM) strength assessment: a systematic review. Sports Med Open 6:31. https://doi.org/10.1186/s40798-020-00260-z
- Grgic J, Mikulic P (2017). Tapering practices of Croatian open-class powerlifting champions. J Strength Cond Res.
- Halperin I et al. (2022). Accuracy in predicting repetitions to task failure in resistance exercise: a scoping review and exploratory meta-analysis. Sports Med. PubMed 34542869.
- Helms ER et al. (2017). RPE and velocity relationships for the back squat, bench press, and deadlift in powerlifters. J Strength Cond Res 31(2):292-297. PubMed 27243918.
- Helms ER et al. (2018). RPE vs. percentage 1RM loading in periodized programs matched for sets and repetitions. Front Physiol 9:247. https://doi.org/10.3389/fphys.2018.00247
- Moran-Navarro R et al. (2017). Time course of recovery following resistance training leading or not to failure. Eur J Appl Physiol 117(12):2387-2399. https://doi.org/10.1007/s00421-017-3725-7
- Nuzzo JL, Pinto MD, Nosaka K, Steele J (2024). Maximal number of repetitions at percentages of the one repetition maximum: a meta-regression. Sports Med 54(2):303-321. https://doi.org/10.1007/s40279-023-01937-7 (full text via PubMed Central)
- Ormsbee MJ et al. (2019). Efficacy of the repetitions in reserve-based RPE for the bench press in experienced and novice benchers. J Strength Cond Res. (Figures via abstract summary.)
- Pelland JC, Remmert JF, Robinson ZP, Hinson SR, Zourdos MC (2026). The resistance training dose-response: meta-regressions exploring the effects of weekly volume and frequency on muscle hypertrophy and strength gain. Sports Med 56(2):481-505 (SportRxiv preprint 460).
- Plotkin D et al. (2022). Progressive overload without progressing load? PeerJ 10:e14142. PubMed 36199287.
- Pritchard HJ et al. (2016). Tapering practices of New Zealand's elite raw powerlifters. J Strength Cond Res 30(7):1796-1804. PubMed 26670988.
- Ralston GW et al. (2018). Weekly training frequency effects on strength gain: a meta-analysis. Sports Med Open 4:36. https://doi.org/10.1186/s40798-018-0149-9
- Ratamess NA et al. / ACSM (2009). Progression models in resistance training for healthy adults. Med Sci Sports Exerc 41(3):687-708. PubMed 19204579. Replaced by the 2026 stand below; its beginner loading advice is still used here.
- Currier BS et al. / ACSM (2026). Resistance training prescription position stand. Med Sci Sports Exerc 58(4):851-872. [doi:10.1249/MSS.0000000000003897](https://doi.org/10.1249/MSS.0000000000003897). Strength gains were best with loads of 80% of 1RM or more, a full range of motion, 2-3 sets, lifts done early in the session and at least 2 sessions a week; size with 10 or more sets a week. Training to failure, equipment type and periodisation did not consistently matter. Checked on 2026-12-30: nothing in it contradicts the programs here.
- Refalo MC et al. (2023). Influence of resistance training proximity-to-failure on skeletal muscle hypertrophy: a systematic review with meta-analysis. Sports Med 53(3):649-665. https://doi.org/10.1007/s40279-022-01784-y
- Refalo MC et al. (2024). Similar muscle hypertrophy following eight weeks of resistance training to momentary muscular failure or with repetitions-in-reserve in resistance-trained individuals. J Sports Sci 42(1):85-101. https://doi.org/10.1080/02640414.2024.2321021
- Robinson ZP et al. (2024). Exploring the dose-response relationship between estimated resistance training proximity to failure, strength gain, and muscle hypertrophy: a series of meta-regressions. Sports Med 54(9). https://doi.org/10.1007/s40279-024-02069-2
- Saric J et al. (2019). Resistance training frequencies of 3 and 6 times per week produce similar muscular adaptations in resistance-trained men. J Strength Cond Res 33(Suppl 1):S122-S129. https://doi.org/10.1519/JSC.0000000000002909
- Colquhoun RJ et al. (2018). Training volume, not frequency, indicative of maximal strength adaptations to resistance training. J Strength Cond Res 32(5):1207-1213. https://doi.org/10.1519/JSC.0000000000002414
- Schoenfeld BJ, Ogborn D, Krieger JW (2016). Effects of resistance training frequency on measures of muscle hypertrophy. Sports Med 46(11):1689-97. PubMed 27102172.
- Schoenfeld BJ, Ogborn D, Krieger JW (2017). Dose-response relationship between weekly resistance training volume and increases in muscle mass. J Sports Sci 35(11):1073-82.
- Schoenfeld BJ, Grgic J, Krieger J (2019). How many times per week should a muscle be trained to maximize muscle hypertrophy? J Sports Sci.
- Schoenfeld BJ et al. (2021). Loading recommendations for muscle strength, hypertrophy, and local endurance: a re-examination of the repetition continuum. Sports 9(2):32. PMC7927075.
- Travis SK, Mujika I, Gentles JA, Stone MH, Bazyler CD (2020). Tapering and peaking maximal strength for powerlifting performance: a review. Sports 8(9):125. https://doi.org/10.3390/sports8090125 (full text via PubMed Central)
- Zourdos MC et al. (2016). Novel resistance training-specific RPE scale measuring repetitions in reserve. J Strength Cond Res 30(1):267-275.
- Zourdos MC et al. (2021). Proximity to failure and total repetitions performed in a set influences accuracy of intraset RIR-based RPE. J Strength Cond Res 35(Suppl 1):S158-S165. https://doi.org/10.1519/JSC.0000000000002995

Coaches and programs:
- Tuchscherer M. The Reactive Training Manual (2008) and the RTS RPE chart. Chart values cross-checked against several reproductions; the primary was not reachable.
- Sheiko B., via secondary accounts: K. Cann, "What I have learned about programming from Sheiko" (robbwolf.com); powerliftingtowin.com review of routines #29-#32; JTS Russian strength seminar notes; liftvault.com Sheiko interview.
- Norwegian Powerlifting Federation programs by Dietmar Wolf (liftvault.com). G. Nuckols, "High frequency training for a bigger total" (strongerbyscience.com). M. Henselmans, "New training frequency study: 3x vs. 6x".
- Smith C.W. The Juggernaut Method 2.0 (wave structure via liftvault.com and arvo.guru summaries).
- Wendler J. 5/3/1 (2nd ed.); Rippetoe M, Baker A. Practical Programming for Strength Training (3rd ed.); Rippetoe M. Starting Strength; LeFever C. GZCLP.
- Nuckols G / Stronger by Science: program bundle (reps-to-failure and last-set-RIR templates).
- Israetel M / Renaissance Periodization: "Training volume landmarks for muscle growth" and the 2019 per-muscle guides (values via community compilation).
- Helms E, Morgan A, Valdez A. The Muscle and Strength Pyramid: Training (2nd ed.).
- NSCA Strength & Conditioning Journal (2022), transfer between lifts; Hammond A et al. (2019), PeerJ, hip thrust vs back squat specificity.
