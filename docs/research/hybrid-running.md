# Hybrid training (strength + running) and run pace maths

Research and spec for rebuilding `PROGRAMS.athlete` ("Hybrid Athlete") and the shared run/pace engine in `index.html`.
Written for the coder who turns it into data. Section E is the machine-readable version of everything in A-D.

**Certainty tags.** Every claim carries one:

- **[Certain]** means it was checked against a primary or near-primary source, or computed and verified here.
- **[Likely]** means it is supported by secondary sources or a consistent pattern across sources.
- **[Guessing]** means it is a design choice or an extrapolation with no direct evidence. Tune these freely.

**Verification done for this doc:**

- The pace formula was run in Node and Python and checked against Daniels' Table 5.2 (section D1).
- `distributeWeeks` was run on block lengths 4-12, both the current version and the proposed fix (D5).
- Every day template in E was machine-checked against every adjacency rule in E. All templates pass with zero blocking violations.
- The current Hybrid Athlete week was checked against the same rules. It fails them (D4).

---

## Top findings

1. **The 45:00 "reproduces the published figures exactly" claim is false.** [Certain] Daniels' VDOT model puts a 45:00 10k at VDOT 45.3, which gives T ≈ 4:37/km and I ≈ 4:15/km. The app gives T 4:42 and I 4:20. Those are the paces for VDOT 44, a 10k of about 46:06. The easy range of 5:30-5:55 sits inside Daniels' range of about 5:21-6:01, so it is fine.
2. **Fixed second offsets are the real bug.** [Certain] The true gap between 10k pace and the training paces grows as runners get slower. For a 60:00 runner the app's interval pace is 16 s/km too slow, and its threshold pace is 9 s/km too slow. Replace the offsets with the Daniels-Gilbert VDOT formula. It takes about 15 lines (D1) and reproduces Daniels' table to within 1 s.
3. **Riegel 1.06 is acceptable for 5k↔10k↔half.** [Certain] It is within 0.6% of VDOT equivalence, about 3-15 s on a 10k. It should still be replaced by the same VDOT model so that conversion and paces agree. TT distances should be limited to 3-21.1 km. The "5k × 2.1" hint is about 30 s too slow; the right factor is about 2.08.
4. **The current week puts both key runs the day after heavy lower-body sessions, and has 4 consecutive hard days.** [Certain] This was checked against the rules in E. Lifting impairs running economy for up to about 48 h (Doma). Templates in C fix this by stacking key runs before lower days, or by keeping them 48 h after.
5. **The engine bug is real, and it also affects 4-phase strength blocks.** [Certain] A 4- or 5-week block never reaches the last run stage. A 6-week bench block never reaches its doubles phase in a 4-week block. Longer blocks pad the early stages. The fix has two parts:
   - Patch `distributeWeeks`: sample stages evenly and give leftover weeks to the later phases.
   - Replace stage lists for runs with parametric doses (minutes at pace, start → ceiling, ladders keyed to block progress), plus a build/cutback week plan.

---

## A. Elite practice summary

### A1. Concurrent training science (the "interference effect")

| Finding | Tag | Source |
|---|---|---|
| Endurance work added to strength training reduced gains in hypertrophy, strength and power. Power was hit hardest. Interference rose with endurance frequency and duration (r ≈ −0.26 to −0.75). Running interfered, cycling did not. | [Certain] (abstract-level) | Wilson et al. 2012, *J Strength Cond Res* 26(8):2293-2307, PMID 22002517 |
| An updated meta-analysis found no interference for maximal strength (SMD −0.06) or whole-muscle hypertrophy (SMD −0.01). Explosive strength was attenuated (SMD −0.28, p = 0.007), more so when both were done in the same session (p = 0.043) than when sessions were ≥ 3 h apart (n.s.). Maximal strength and hypertrophy results did not depend on running vs cycling, frequency, training status, or same-session/same-day/different-day. | [Certain] | Schumann et al. 2022, *Sports Med* 52:601-612 ([PubMed 34757594](https://pubmed.ncbi.nlm.nih.gov/34757594/), [PMC8891239](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC8891239/)) |
| At fibre level there is a small negative effect on hypertrophy (−0.23, p = 0.05). Type I fibre growth was blunted with running (SMD −0.81) but not with cycling. The authors call this preliminary. | [Certain] (finding), [Likely] (meaning) | Lundberg, Feuerbacher, Sünkeler, Schumann 2022, *Sports Med* 52:2391-2403 ([PMC9474354](https://pmc.ncbi.nlm.nih.gov/articles/PMC9474354)) |
| Lower-body maximal strength gains were impaired only in **trained** people, and only when both were done in the **same session** (ES −0.66). No impairment when separated by > 2 h. No impairment in untrained or moderately trained people. | [Certain] | Petré et al. 2021, *Sports Med* ([PMC8053170](https://pmc.ncbi.nlm.nih.gov/articles/PMC8053170)) |
| Within one session, resistance before endurance gave +6.91% more lower-body dynamic strength. Order made no difference to hypertrophy, static strength, VO2max or body fat. | [Certain] | Eddens et al. 2018, *Sports Med* 48:177-188 ([PubMed 28917030](https://pubmed.ncbi.nlm.nih.gov/28917030/)); Murlasits et al. 2018, *J Sports Sci* ([PubMed 28783467](https://pubmed.ncbi.nlm.nih.gov/28783467/)), lower-body 1RM +3.96 kg strength-first |
| With 0 h between sessions, bench and half-squat gains were smaller than with 6 h or 24 h. The VO2peak gain was largest with 24 h. The authors advise ≥ 6 h between "contradictory" sessions. | [Certain] (abstract) | Robineau et al. 2016, *J Strength Cond Res* ([PubMed 25546450](https://pubmed.ncbi.nlm.nih.gov/25546450/)) |
| HIIT + resistance training did not reduce hypertrophy or upper-body strength, but did reduce lower-body strength (ES −0.248). The authors suggest running-based HIIT and longer gaps between modes. | [Certain] | Sabag et al. 2018, *J Sports Sci* 36:2472-2483 ([PubMed 29658408](https://pubmed.ncbi.nlm.nih.gov/29658408/)) |
| The reverse direction: a resistance session lowers the quality of a later endurance session, through soreness, worse economy and lower glycogen. Running economy stayed impaired for up to 48 h after lower-body resistance bouts. | [Certain] (review claim); [Likely] (exact magnitude) | Doma, Deakin & Bentley 2017, *Sports Med* (doi 10.1007/s40279-017-0758-3); Doma et al. 2017 *APNM*; Doma et al. 2019 *Sports Med Open* ([JCU](https://researchonline.jcu.edu.au/58904/1/Doma-s40798-019-0195-y.pdf)) |
| Strength training helps running. Heavy, explosive and plyometric work 2-3×/week improved running economy by 2-8% without hurting body composition. Loads ≥ 80% 1RM help most at faster speeds; plyometrics help at ≤ 12 km/h. | [Certain] | Blagrove et al. 2018, *Sports Med* 48:1117-1149 ([Springer](https://link.springer.com/article/10.1007/s40279-017-0835-7)); 2024 meta-analysis on running economy by strength method ([PMC11052887](https://pmc.ncbi.nlm.nih.gov/articles/PMC11052887)) |
| Heavy or explosive strength training improves running economy and speed at VO2max in trained runners. Most interventions lasted only 8-12 weeks. | [Certain] | Rønnestad & Mujika 2014, *Scand J Med Sci Sports* ([PubMed 23914932](https://pubmed.ncbi.nlm.nih.gov/23914932/)) |

**What the app should do with this:**

- **Explosive work** (cleans, jumps):
  - Put it first in a session. [Likely]
  - Never put it later in the same day as a hard run. [Likely]
  - Keep it ≥ 24 h, preferably ≥ 48 h, after VO2max-type sessions. [Guessing on the 48 h figure]
- **Heavy lower-body lifting:**
  - Keep it ≥ 48 h before a key run, or put it later on the same day as the key run. [Likely]
  - For trained athletes, keep ≥ 3 h, ideally 6 h, between a run and a heavy lower lift on the same day. [Likely]
  - Same-session pairing is fine for beginners. [Likely] (Petré: no interference in untrained people)
- **Extra aerobic volume:** for advanced and elite athletes, prefer bike, ski or row. [Likely] Running was the worse modality in Wilson and Lundberg. Schumann found no modality effect on whole-muscle outcomes, so this is a hedge, not a rule.
- **Eccentric-heavy volume work** (slow 3 s lowering, heavy RDLs): avoid it in the 48 h before a key run. [Likely] Muscle damage is one of Doma's mechanisms. Note that the app's `frontSquatPause.volume` and `benchPaused.volume` use "3s lowering". This matters for the squat block only.

### A2. Running programming models

**FIRST (Run Less, Run Faster), Furman Institute**

- Three key runs a week: track repeats (400-1600 m around 5k pace or faster), a tempo run, and a long run. [Certain] ([Furman](https://www.furman.edu/first/services-training-programs/); [coachtherun guide](https://coachtherun.com/running-training/guides/run-less-run-faster/))
- Two cross-training sessions a week, two rest days, and **no easy runs**. [Certain]
- FIRST long runs are prescribed at "long tempo" pace, not easy pace. [Likely]
- Furman studies ran 2003-2005. Reported gains of about 4.8% VO2max and 4.4% lactate threshold are second-hand. [Likely]
- The app's run blocks are "FIRST-shaped" (I + T + long) but use Daniels E for the long run and have no cross-training slot. [Certain]

**Daniels' Running Formula (4th ed., Human Kinetics 2021)**

- Paces E/M/T/I/R come from VDOT, using the Daniels-Gilbert oxygen-cost and drop-off equations. [Certain]
- Paces from Table 5.2 at VDOT 51: E 4:52-5:29, M 4:27, T 4:11, I 3:51/km, R 86 s/400 m. [Certain] (via study notes of the 4th ed. ([knowt](https://test.knowt.com/note/a382dd53-8a7c-4d42-9c7a-b0ccb6e6aa80/part-2-Jack-Daniels-Running-Formula---)); my formula reproduces them exactly)
- Quality caps per session: T ≤ 10% of weekly mileage, I ≤ min(10 km, 8%), R ≤ min(8 km, 5%). [Likely] Sources disagree on per-session vs weekly scope ([Goodreads notes](https://www.goodreads.com/notes/20762026-daniels-running-formula/77147819-adrian-gonzalez?page=3)).
- Mileage rule: hold a new mileage for 3-4 weeks before increasing. Add at most about 1 mile (1.6 km) per weekly session, capped at 10 miles. [Likely] ([RunnersConnect](https://runnersconnect.net/?p=6471))
- Train at current fitness, not goal fitness. [Likely] (core Daniels principle; the app already does this)

**80/20 and polarized (Seiler; Fitzgerald)**

- About 75-80% of training is low intensity (≤ VT1, about ≤ 2 mM lactate), with 15-20% high. [Certain] ([Stöggl & Sperlich 2015, Front Physiol](https://www.frontiersin.org/articles/10.3389/fphys.2015.00295/full))
- Polarized training beat other distributions for VO2peak only, and mostly in interventions shorter than 12 weeks. It did not beat them on performance surrogates. [Certain] (Oliveira, Boppre & Fonseca 2024, *Sports Med* 54:2071-2095, [PMC11329428](https://pmc.ncbi.nlm.nih.gov/articles/PMC11329428/))
- An individual-participant network meta-analysis found that **recreational athletes did better with pyramidal and competitive athletes with polarized**. [Likely] (Rosenblat et al. 2025, *Sports Med*, as reported in search)
- Highly trained distance runners mostly train pyramidally, shifting toward polarized near competition. [Certain] (*IJSPP* 2022 systematic review, [PubMed 35418513](https://pubmed.ncbi.nlm.nih.gov/35418513/))
- This is the basis for the tier TIDs in B. [Guessing on the exact mapping]

**Norwegian "singles" / sub-threshold (James Copeland, "sirpoc", LetsRun)**

- 2-3 controlled sub-threshold interval sessions a week, no VO2max work, everything else easy, plus a long run. [Likely] ([Marathon Handbook](https://marathonhandbook.com/norwegian-singles-training/); [Polar](https://www.polar.com/en/guide/sub-threshold-training); [LetsRun](https://www.letsrun.com/forum/flat_read.php?thread=14164303))
- Sub-threshold makes up about 20-25% of weekly running time. "Sub-threshold is a state, not a pace" (about 80-87% HRmax). [Likely]
- The rep formats (3, 6 and 10 min, i.e. 10×3', 5-6×6', 3×10') are community practice. [Likely] The pace anchors (15k to HM pace) are [Guessing].
- Critics note most amateurs gain more from volume and consistency than from the details of this system. [Likely]

**Pfitzinger (Faster Road Racing)**

- Three 12-week 8k-10k schedules: 30→42, 45→57 and 60→76 mi/week, which is about 48→68, 72→92 and 97→122 km. [Certain] ([Human Kinetics excerpt](https://us.humankinetics.com/blogs/excerpt/training-for-an-8k-or-10k-race))
- These are pure-runner volumes and far above what a hybrid athlete can absorb. [Likely]

**Hal Higdon 10k**

- Intermediate: about 5 runs/week, about 3 h/week, longest run about 63 min. [Likely]
- Advanced: about 6 runs, about 4 h/week. [Likely] (TrainingPeaks listings)

**Hybrid volume heuristic**

- "In hybrid training you may only need 20-40 miles/week (32-64 km) of running, substituting low-impact aerobic work." [Likely] (expert quote, [Yahoo/Men's Health](https://uk.style.yahoo.com/hybrid-training-changed-fitness-landscape-150900892.html))

### A3. Weekly ramp rates and injury

- The "10% rule" did not reduce injuries. A 13-week graded plan had 20.8% injured vs 20.3% for a standard 8-week plan (n = 532 novices, P = .90). [Certain] (Buist et al. 2008, *Am J Sports Med* 36:33-39 ([RUG](https://research.rug.nl/en/publications/no-effect-of-a-graded-training-program-on-the-number-of-running-r/)))
- Novices who increased weekly distance by > 30% over 2 weeks had more distance-related injuries than those under 10%: HR 1.59, 95% CI 0.96-2.66, a trend that was not significant. [Certain] (Nielsen et al. 2014, *JOSPT* ([AAU](https://vbn.aau.dk/da/publications/excessive-progression-in-weekly-running-distance-and-risk-of-runn)))
- **Single-session spikes matter more than weekly ramps.** [Certain] (Frandsen et al. 2025, *BJSM* 59:1203-1210, 5,205 runners ([PMC12421110](https://pmc.ncbi.nlm.nih.gov/articles/PMC12421110)))
  - A run > 10% longer than the longest run in the last 30 days raised the overuse-injury rate.
  - +64% for spikes of 10-30%, +52% for 30-100%, and ×2.28 for > 100%.
- The acute:chronic workload ratio has weak predictive value. Its "sweet spot" should not drive the engine. [Certain] (Impellizzeri et al. 2020, [PMC7534938](https://pmc.ncbi.nlm.nih.gov/articles/PMC7534938))

**Engine rule** (E: `spikeGuard`, `weeklyGuard`):

- Cap any single run at 1.10 × the longest logged run in the last 30 days.
- Warn above +15%/week.
- Clamp at +30% over 2 weeks.
- Long-run growth is capped at +10%/week and +10 min/week.

[Likely] for the caps, [Guessing] for the exact warning threshold.

### A4. Elite hybrid athletes and coaches

**Nick Bare (BPN)**

- *Hybrid Athlete 1.0* (Playbook) runs:
  - Mon push strength + run
  - Tue pull strength + run
  - Wed lower strength
  - Thu run + mobility
  - Fri upper hypertrophy
  - Sat run
  - Sun off

  That is 6 days, about 4 runs, 4 lifts, and **lower body on a day with no run**. [Likely] ([Playbook](https://my.playbookapp.io/nick-bare/programs/hybrid-athlete-10/953))
- His free 16-week plan has about 5 lifts and 4 runs a week, Mon-Sat with Sunday off. Most days are two-a-days: run AM, lift PM. Lifts are set by RPE and runs by effort zone. It has one midweek speed run and a Saturday long run. [Likely] ([LiftVault](https://liftvault.com/programs/running/nick-bare-16-week-hybrid-training-program-spreadsheet/))

**Fergus Crawley**

- Intensity peaks early in the week and volume late: heavy squats and hard running first, long easy sessions at the weekend. [Likely] ([TrainingPeaks CoachCast](https://trainingpeaks.com/coach-blog/hybrid-athlete-fergus-crawley-concurrent-training))
- In a 2024 marathon block his first session of the day was heavy lower-body work. [Likely] ([BarBend](https://barbend.com/full-day-of-training-for-sub-3-hour-marathon))
- He prescribes three run types for 5k training. [Likely]
- No official "Hybrid Performance Method" template was found. [Certain that none was found]

**Hunter McIntyre (3× HYROX world champion)**

- In peak preparation: about 6 h gym and 10-14 h cardio a week, with periodization that alternates endurance-focused and strength-focused blocks. [Likely] ([Wikipedia](https://en.wikipedia.org/wiki/Hunter_McIntyre_(athlete)))
- His "Ultimate Engine" program runs a 4-week wave where week 1 is hardest and week 3 longest, with about 6 days/week. Bike work is mandatory and not to be swapped for running. [Likely] ([Strivee](https://train.strivee.app/program/BTMa4OjE1GDPZw6RCtpt))
- An undated week shows strength plus a 60-75' easy run on Monday, and hard 90' plus easy 90' runs on Tuesday. [Guessing that this is current] ([Men's Fitness UK](https://mensfitness.co.uk/fitness/hunter-mcintyre))
- No McIntyre book called "Hybrid Athlete Handbook" could be found. [Certain that none was found]

**Alex Viada (Complete Human Performance)**

- Wrote *The Hybrid Athlete* (2015) and *The Ultimate Hybrid Athlete* (Victory Belt, 2025). [Certain] ([PRH](https://penguinrandomhouse.com/books/772863/the-ultimate-hybrid-athlete-by-viada-alex))
- Interview and podcast themes [Likely] ([Rox Lyfe](https://roxlyfe.com/alex-viada/); [Art of Manliness #1099](https://www.artofmanliness.com/health-fitness/fitness/podcast-1099-strong-conditioned-and-ready-for-anything-how-to-become-a-hybrid-athlete/); [coachweb](https://www.coachweb.com/exercises/4524/how-to-be-fast-and-strong-at-the-same-time)):
  - Judge each session by whether residual fatigue stops it from delivering its intended stimulus.
  - Order within a day: skill and power → heavy lifting → easy aerobic. Separate a reversed order by 6-8 h.
  - Group sessions that create the same kind of fatigue on the same day.
  - Train each muscle about every 3 days.
  - Long run at the weekend.
  - Alternate heavy and volume lower days.
  - Use a broad-jump test to spot residual fatigue.

**Other HYROX pros**

- Alexander Rončević: 20-25 h/week, twice a day. Lucy Procter: running is about 40-50% of training hours. [Likely] ([Red Bull](https://www.redbull.com/us-en/hyrox-pros-running-lifting-training-tips))

**Consensus pattern across practitioners** [Likely]:

1. 5-7 training days, with two-a-days once volume is high.
2. Lower-body strength either on its own day, ≥ 48 h before key runs, or stacked on the same day as hard running with the run first and hours between.
3. One long run at the weekend.
4. 3-5 runs/week for most hybrid athletes, mostly easy.
5. Block-to-block emphasis shifts (strength-focus vs endurance-focus) at the top level.

**Specific to this program's gap** [Likely]: nobody publishes a 3-quality-run FIRST week on top of 4-5 lifting days.

### A5. Principles the spec is built on

| # | Principle | Tag |
|---|---|---|
| P1 | Paces come from current VDOT, from a time trial or race. Goal only sets G pace and TT pacing advice. | [Certain] (Daniels) |
| P2 | No key run within 48 h after heavy or eccentric lower work, unless the run comes first on the same day. | [Likely] |
| P3 | Explosive work goes first, and never later in the same day as a run. Keep it ≥ 24-48 h after VO2max sessions. | [Likely] |
| P4 | Same-day pairs: ≥ 3 h apart (minimum), 6 h recommended. In one session: strength first if strength is the priority, run first if the run is the priority. Upper-body lifting pairs freely with runs. | [Likely] |
| P5 | Low-volume tiers train pyramidally with 2 quality sessions at most. High tiers go pyramidal → polarized across a block. | [Likely] |
| P6 | Progress doses (minutes at pace), not stage lists. Cap single-run spikes at +10%. Cut back after ≤ 3 build weeks. | [Likely] / [Guessing] for 3 |
| P7 | Extra aerobic work for advanced and elite goes on the bike or ski. | [Likely] |
| P8 | Strength in run-emphasis blocks is maintained with fewer sets at the same RIR, not lighter loads. | [Likely] (Rønnestad & Mujika: heavy loads drive economy gains) |

---

## B. Per tier

### B0. Tier assignment

The app asks for these at onboarding. All of them are editable later.

| Tier | Typical profile | Tag |
|---|---|---|
| Beginner | < 12 months consistent training, or a 10k slower than 55:00, or can't yet run 30 min continuously | [Guessing] |
| Intermediate | 1-3 years, 10k 43:00-55:00 | [Guessing] |
| Advanced | 3+ years, 10k 38:00-45:00, comfortable with Olympic lifts | [Guessing] |
| Elite/Pro | 5+ years, 10k < 38:00, or competes in HYROX Pro or elite hybrid events | [Guessing] |

**Lift and run tiers can differ.** A strong lifter who is new to running is common. Store `tierStrength` and `tierRun` separately, and let the program tier = the lower of the two for day-count limits. [Guessing] This is an open question for the coordinator.

### B1. Tier table (10k goal; see B2 for 5k/half)

| | Beginner | Intermediate | Advanced | Elite/Pro |
|---|---|---|---|---|
| **How it progresses** | Linear. Add load at a fixed RIR. Run minutes grow weekly. One quality type. | 3:1 waves. RIR curve per block. Run doses step up and rep length climbs a ladder. | Daily undulating (heavy / speed / volume in the week). Strength-, run- or balanced-emphasis blocks. Sub-threshold option. Doubles. | Emphasis blocks: develop one quality, maintain the other. TID pyramidal → polarized. Double-threshold days. Bike for extra aerobic volume. |
| **Strength sessions/week** | 2-3 full-body | 3-4 | 3-5 | 3-5 (2-3 in run-emphasis blocks) |
| **Each pattern / week** | 2 (moderate + light) | 2 (heavy + volume or light) | 2-3 (heavy, speed, volume) | 2 (heavy, low volume) |
| **RIR, heavy work** | 3 → 2, never below 2 | 3.5 → 1 (app's current curves) | 3 → 0.5 | 2.5 → 0.5 |
| **Strength test** | 5RM → estimated 1RM | heavy single (as now) | 1RM | 1RM. Staggered from the TT in run-emphasis blocks |
| **Olympic lifts** | No. Use jumps and med-ball (`lowerPower`) | Yes (technique-first) | Yes | Yes |
| **Runs/week** | 3 | 3-4 | 4-6 | 5-9 (doubles) |
| **Weekly km (derived)** | about 12 → 25 | about 25 → 42 | about 35 → 60 | about 50 → 90 |
| **Quality sessions** | 1 (tempoLite fartlek; intervals from block 2) + strides | 2 (I + T), long run easy with a short T finish late in the block | 2 (I + T) or 2 sub-T; T/M finish | 2-3 (incl. double sub-T), M/H finish |
| **Intensity distribution** | pyramidal, ≥ 85% easy by time | pyramidal, ≤ 30% quality by time | pyramidal → polarized, ≤ 25% | pyramidal → polarized, ≤ 20% |
| **Long run start → ceiling** | 30 → 60 min | 50 → 80 | 60 → 95 | 75 → 110 |
| **Cutback** | after ≤ 3 builds: run ×0.75, long ×0.8, −1 set, +1 RIR | same | run ×0.7 | run ×0.7 |
| **Time trial** | 5 km | goal distance (10 km for a half goal) | goal distance | race result preferred |

**Tags for the table:**

- Strength frequency and RIR: [Likely]. The general principle is about 2×/week per muscle (Viada: "every 3 days"). The RIR bands are [Guessing], but they are consistent with the app's existing curves.
- Run frequency and volume: [Likely]. They are bracketed by FIRST at 3 runs, Higdon at 5-6, Pfitzinger at 48+ km, and the hybrid heuristic of 32-64 km. The exact numbers are [Guessing].
- Intensity distribution: [Likely] per Rosenblat 2025 and the *IJSPP* 2022 review. The share caps are [Guessing].
- Example generator output for an intermediate 10k runner peaks at 27-29% quality time (B3). This is why the intermediate cap is 30% rather than "80/20". With only 3-4 runs a week, two quality sessions cannot sit under 20% by time. [Certain] (computed)

### B2. Goal distance (make it selectable: 5k / 10k / half)

Make the goal **editable**: distance plus time. Default 10k 45:00 to preserve current behaviour. [Certain] (it is hardcoded at line 515 today)

| Goal | Weekly volume | Long-run ceiling | Quality bias | TT | Tag |
|---|---|---|---|---|---|
| 5k | ×0.85 | −10 min | I, plus R reps in the second half of the block | 5 km | [Likely] |
| 10k | ×1.0 | as tier | I + T | 10 km (beginner 5 km) | [Likely] |
| Half | ×1.2 | +30 min (intermediate 110, advanced 125, elite 140) | T, H, M. Intervals every other week | 10 km (predict the half from VDOT) | [Likely] |

The half goal requires the intermediate tier or above and ≥ 3 runs/week. [Guessing] A 21 km TT every block is too costly for a hybrid. VDOT predicts the half from a 10k well, and Riegel is well calibrated up to the half (Vickers & Vertosick 2016). [Likely]

**Goal validation:**

- Warn, but do not block, if the goal's VDOT is more than {beginner 6, intermediate 4, advanced 3, elite 2} points above the current VDOT. [Guessing]
- Show "goal VDOT" next to "current VDOT".

### B3. How a 4-12 week block runs

**Week plan** (same algorithm for every tier):

- `W = blockWeeks − 1` working weeks, then a test week.
- Insert the fewest cutback weeks (C) so that no run of build weeks (B) exceeds `M = 3`.
- The final run may be `M + 1`, because the test week is itself a deload.
- Leftover build weeks go to the later runs, so the block peaks late.

[Guessing] for M = 3. [Likely] for 3:1 being standard practice.

| Block | Weeks | Block | Weeks |
|---|---|---|---|
| 4 | B B B │ T | 9 | B B B C B B B B │ T |
| 5 | B B B B │ T | 10 | B B C B B C B B B │ T |
| 6 | B B C B B │ T | 11 | B B C B B B C B B B │ T |
| 7 | B B C B B B │ T | 12 | B B B C B B B C B B B │ T |
| 8 | B B B C B B B │ T | | |

[Certain] (output of the verified function in D5)

**Stage scaling.** Run sessions stop being 5 fixed stages and become **doses**:

- Each dose (minutes at a named pace) starts at the tier's start value and steps up once per build week toward the tier's ceiling.
- The long run grows by `min(+10%, +10 min)`, floored to 5 min.
- The **form** comes from a ladder keyed to block progress `p = buildIndex/(builds−1)`. Form means things like rep length 3 → 4 → 5 min, or cruise reps 5 → 8 → 10 min.

Short blocks still reach their peak form. Long blocks extend the peak dose until it hits the ceiling, then hold, while the long-run finish keeps progressing. Long blocks no longer repeat the early stages. [Guessing] for the design; [Likely] that time-based dosing suits slow runners (Daniels uses 3-5 min I reps).

**Rep distances** are computed from the runner's own I pace, rounded to 200 m. A 45:00 runner gets 800/1000/1200 m. A 60:00 runner gets 600/800 m for the same 3-4 min reps. [Certain] (computed)

**Cutback weeks:**

- Run doses ×0.75 (advanced and elite ×0.7). Long run ×0.8. Same rep form as the previous build week.
- Strength: −1 set and +1 RIR, and the RIR curve does not advance.

[Guessing] for the factors; [Likely] for the practice.

**Carry-over between blocks:**

- The next block starts at max(tier start, 85% of the previous peak), if the gap is ≤ 28 days.
- First block: long-run start = min(tier start, 1.1 × the user's longest run in the last 30 days). This follows the Frandsen 10% spike rule.

[Guessing] for 85%; [Likely] for the spike rule.

**Example generator output.** Intermediate, 10k 45:00 (VDOT 45.3), 4 runs/week with one 35-min easy run. The 3-day and 4-day templates with the finish placement rule produce exactly this. [Certain] (computed by the prototype; km and % are estimates from paces)

*6-week block*

| Wk | Type | Long run | Intervals @ I | Threshold @ T | ~km | Quality % time |
|---|---|---|---|---|---|---|
| 1 | build | 50 min | 4 × 800 m | 3 × 5 min | 30 | 17% |
| 2 | build | 55 min | 5 × 800 m | 4 × 5 min | 33 | 20% |
| 3 | cutback | 44 min | 4 × 800 m | 14 min total | 28 | 16% |
| 4 | build | 60 min (last 10 @ T) | 4 × 1000 m | 3 × 8 min | 35 | 26% |
| 5 | build | 65 min (last 15 @ T) | 4 × 1200 m | 2 × 10 min | 36 | 27% |
| 6 | test | 10k TT | sharpener | – | – | – |

*12-week block*

| Wk | Type | Long run | Intervals | Threshold | ~km |
|---|---|---|---|---|---|
| 1-3 | B B B | 50 / 55 / 60 | 4×800, 5×800, 5×800 | 3×5, 4×5, 4×5 | 30 → 34 |
| 4 | C | 48 | 4×800 | 14 min | 29 |
| 5-7 | B B B | 65 / 70 / 75 (last 10 @ T) | 5×1000, 5×1000, 6×1000 | 3×8, 3×8, 4×8 | 37 → 42 |
| 8 | C | 60 | 4×1000 | 22 min | 34 |
| 9-11 | B B B | 80 / 80 / 80 (last 12-15 @ T) | 5×1200 ×3 | 3×10 ×3 | 43 |
| 12 | test | 10k TT | | | |

**4-week block:**

- Long 50/55/60; intervals 4×800 → 4×1000 → 4×1200; threshold 3×5 → 2×8 → 2×10.
- Every stage form is reached, which the current engine cannot do.

### B4. Test week and protocol

**Running (all tiers):**

- Easy runs ×0.7. [Guessing]
- One sharpener 2-3 days before the TT: 4-6 × 400 m @ I, full recovery. No threshold session within 2 days. The TT replaces the long run. [Likely] (standard taper practice)
- Warm-up: 15 min easy + 4 strides. Advanced and elite add 2 × 1 min @ T. [Likely]
- **Pacing:**
  - Run the first km at the **current-fitness equivalent pace** for the TT distance (from VDOT), then hold or speed up.
  - Show goal pace for reference only.
  - Today's test text says "Goal pace {G}", which invites a blow-up when the goal is well ahead of current fitness.

  [Likely]
- Course: track or a flat, measured route. Log heat, wind and hills. [Likely]
- **Accepted TT distances are 3-21.1 km.** Anything outside that is logged as a normal run and does not change paces. [Likely]
- If the new VDOT is more than 1.5 below the current one, ask whether conditions or health were unusual before lowering paces. [Guessing]

**Strength:**

- Beginners: 5RM. Everyone else: the current heavy-single protocol. Non-test lifting stays light (RIR ≥ 6), as the app does now. [Likely]

**Spacing:**

- Lower-body maxes ≥ 3 days before or after the TT (R7/R7b).
- Upper-body maxes on any other day than the TT.
- Default for 6 days: Wed lower, Thu upper, Sun TT. The current Wed/Thu/Sat layout already satisfies the 3-day rule. [Likely]

**Elite in run-emphasis blocks:** test strength in the following week, or skip it. [Guessing]

---

## C. Days per week

### C1. Min and max per tier

| Tier | Min | Max | Why | Tag |
|---|---|---|---|---|
| Beginner | 3 | 5 | 3 runs (FIRST minimum for 10k progress) plus 2 strength stimuli can't fit in 2 days without stacking everything. Above 5 days adds injury exposure without adding stimulus at this level. Beginners keep ≥ 2 full rest days. | [Likely] |
| Intermediate | 3 | 6 | 3 days works by pairing a run with a lift each day. 6 days needs ≥ 1 rest day. | [Likely] |
| Advanced | 4 | 7 | 4-5 runs plus 3-4 lifts need ≥ 4 days without excessive stacking. 7 days requires a recovery-only day (bike or ≤ 40 min easy). | [Likely] |
| Elite | 5 | 7 | 6-9 runs plus 3-4 lifts need ≥ 5 days with doubles. All published elite hybrid weeks are 6-7 days. | [Likely] (Bare, McIntyre, Rončević) |

2 days/week is not offered for the hybrid program. Two sessions cannot develop both qualities. [Likely] This could be a separate "maintenance" program.

### C2. Session fatigue tags

| Tag | Means |
|---|---|
| `heavyLower` | Squat or hinge at RIR ≤ 2 or ≥ 80% 1RM |
| `volumeLower` | Lower-body hypertrophy or eccentric-heavy work (DOMS risk) |
| `lightLower` | Single-leg, calves, carries at RIR ≥ 3 |
| `explosive` | Olympic lifts, jumps, sprints |
| `explosiveLight` | Low-dose jumps or med-ball throws |
| `heavyUpper` / `volumeUpper` | Upper-body strength / hypertrophy |
| `keyRunHard` | VO2max intervals, R reps |
| `keyRunThreshold` | T or sub-T, tempoLite, long run with a finish |
| `longRun` | The week's longest run |
| `easyRun` | E pace |
| `strides` | Short fast relaxed reps |
| `aerobicLowImpact` | Bike, ski, row |
| `timeTrial` | All-out run test |
| `testLowerMax` / `testUpperMax` | Strength tests |
| `recovery` | Mobility, trunk, walking |

Tags attach to **session types** (E `sessionTypes`). Strength blocks also declare tags per role via the new `fatigueTags` field, so a "light" front-squat day is not treated as `heavyLower`. [Guessing] for the design.

### C3. Adjacency and ordering rules

`gap` = calendar days from session A to a later session B. 0 means the same day, with B later.

| ID | If A… | …then B | Block if gap < | Warn if gap < | Why / source | Tag |
|---|---|---|---|---|---|---|
| R1 | heavyLower, volumeLower, testLowerMax | keyRunHard, keyRunThreshold, timeTrial | beg/int 2, adv/elite 1 | 2 | Running economy impaired up to about 48 h (Doma) | [Likely] |
| R2 | key/long run, TT | heavyLower, volumeLower (same day) | – | < 3 h (not for beginners); recommend 6 h | Petré, Schumann, Robineau | [Likely] |
| R3 | keyRunHard, timeTrial | explosive | 1 | 2 | Explosive strength is the casualty (Schumann) | [Likely] |
| R3b | keyRunThreshold, longRun | explosive | 1 (no power work after a run on the same day) | – | Schumann; Eddens | [Likely] |
| R4 | keyRunHard / Threshold | keyRunHard / Threshold | beg/int 2, adv 1, elite 0 | adv 2, elite 1 | FIRST and Daniels space quality days. Elite double threshold allowed (2 × sub-T on the same day, ≥ 4 h apart). | [Likely] |
| R5 | heavyLower | heavyLower | 1 | 2 | About 48-72 h between hard exposures of a pattern | [Likely] |
| R6 | heavyLower, volumeLower | longRun | 1 | 2 | Long run on sore legs. Allowed as deliberate pre-fatigue for advanced athletes. | [Likely] |
| R7 / R7b | testLowerMax ↔ timeTrial (either order) | | 2 | 3 | Arrive fresh for both | [Likely] |
| R7c | testUpperMax | timeTrial | 1 | – | Separate days | [Guessing] |
| R8 | weekly | max consecutive hard days: beg/int 2, adv/elite 3 | | | Hard-easy principle | [Likely] |
| R9 | weekly | full rest days ≥ beg 2, int 1. Advanced/elite need ≥ 1 recovery-only day. | | | | [Guessing] |
| R10 | daily | bouts/day: beginner 1, others 2. Doubles ≥ 3 h apart (6 h recommended). | | | Robineau, Schumann | [Likely] |
| R11 | within a session | explosive → heavy lifts → key run → volume lifts → easy run | | | Eddens, Murlasits, Viada | [Likely] |

**Finish placement:**

- A long-run T/M/H finish is only prescribed when the next day has no key run.
- Otherwise the finish minutes are dropped (beginner, intermediate) or folded into the week's threshold dose (advanced, elite).
- Without this, every template with a Sunday long run and a Monday key run violates R4.

[Certain] (validator); [Guessing] for the fold-in policy.

**When the user rearranges days:**

1. Re-run the validator on the new weekday mapping.
2. Refuse `block` violations and name the rule ("Intervals can't be the day after heavy squats - move one of them").
3. Show `warn` violations and allow them.
4. Suggest the nearest valid arrangement by trying the rotations of the template. [Guessing]

### C4. Templates for every allowed day count

Notation: `+` = same visit (in order). `AM | PM` = separate visits, ≥ 3 h apart (6 h recommended). Default weekdays shown; the user can move them. Every row was validated against R1-R10 for every tier listed: **0 blocking violations**. [Certain]

**3 days** (beginner, intermediate). 3 runs.

| Mon | Wed | Sat |
|---|---|---|
| Full-body A: power (jumps; intermediate may use clean) → squat heavy → hinge medium → push → pull + **easy run 20-35'** | **Key run** (alternating I/T weekly; beginner: tempoLite) + upper volume + light lower | **Long run** + trunk |

**4 days** (beginner, intermediate, advanced). 3 runs (advanced 4).

| Mon | Wed | Fri | Sun |
|---|---|---|---|
| Lower full: clean → squat heavy → hinge medium → single-leg (advanced: AM easy run + strides \| PM lift) | **Intervals** + upper heavy | **Threshold** + upper volume + light lower | **Long run** |

Beginner variant: Mon full-body A · Wed tempoLite + upper A · Fri full-body B + easy run · Sun long.

**5 days** (all tiers). Intermediate 3 runs, advanced 4, elite 7.

| Mon | Tue | Thu | Fri | Sun |
|---|---|---|---|---|
| **Intervals** + upper heavy | Lower A: squat heavy, single-leg, hamstring (advanced/elite: AM easy run \| PM lift) | **Threshold** + upper volume (elite: AM sub-T \| PM sub-T + upper) | Lower B: clean (speed) → deadlift heavy → single-leg → carry (elite: AM easy \| PM lift) | **Long run** |

Beginner variant: Mon easy + strides · Tue full-body A · Thu tempoLite · Fri full-body B · Sun long. Elite also gets a PM easy run on Monday.

**6 days** (intermediate, advanced, elite). 4 / 5 / 7 runs. Saturday rest.

| Mon | Tue | Wed | Thu | Fri | Sun |
|---|---|---|---|---|---|
| **Intervals** + upper heavy | Lower A: squat heavy (adv/elite: AM easy \| PM lift) | Power + upper volume: clean → bench volume → pull-up volume → med-ball + easy run | **Threshold** + trunk (elite: double sub-T) | Lower B: deadlift heavy → front squat volume (RIR 3) → carries (elite: AM easy \| PM lift) | **Long run** |

**7 days** (advanced, elite). 6 / 8 runs.

| Mon | Tue | Wed | Thu | Fri | Sat | Sun |
|---|---|---|---|---|---|---|
| AM **intervals** \| PM lower A (no explosive) | AM easy \| PM upper heavy | AM easy + strides \| PM power + upper volume | AM **threshold** \| PM trunk (elite: AM sub-T \| PM sub-T) | AM easy \| PM lower B volume | Recovery only: bike 45-60' or ≤ 40' easy | **Long run** |

**Why this shape:**

- Key runs come either the day **before** a lower day or **2 days after** one.
- Explosive work lands ≥ 2 days after intervals, or the day after a threshold run.
- The weekend long run is ≥ 2 days after the last heavy lower session.

This is the "intensity early, volume late" shape (Crawley) and the "group similar fatigue" approach (Viada), expressed as rules. [Likely]

---

## D. Audit of the current hybrid program and pace maths

### D1. Pace maths vs Daniels

Daniels-Gilbert model, computed here (the code below). E = 63-73% of VDOT, T = 88%, I = 97.5%, R = I − 6 s/400 m, M and H = predicted race pace. At VDOT 51 this gives E 4:52-5:29, M 4:27, T 4:11, I 3:51, R 3:36 (86 s/400). That matches Daniels' Table 5.2, 4th ed., to the second (R ±1 s). [Certain]

| 10k | VDOT | Daniels E | M | HMP | **T** | **I** | R | App E (P+60..85) | **App T (P+12)** | **App I (P−10)** | T error | I error |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 35:00 | 60.7 | 4:14-4:46 | 3:50 | 3:40 | 3:38 | 3:21 | 3:06 | 4:30-4:55 | 3:42 | 3:20 | +4 s slow | −1 |
| 40:00 | 51.9 | 4:48-5:24 | 4:23 | 4:12 | 4:07 | 3:48 | 3:33 | 5:00-5:25 | 4:12 | 3:50 | +5 | +2 |
| **45:00** | **45.3** | **5:21-6:01** | **4:55** | **4:44** | **4:37** | **4:15** | **4:00** | 5:30-5:55 | **4:42** | **4:20** | **+5** | **+5** |
| 50:00 | 40.0 | 5:55-6:38 | 5:26 | 5:15 | 5:05 | 4:41 | 4:26 | 6:00-6:25 | 5:12 | 4:50 | +7 | +9 |
| 55:00 | 35.8 | 6:27-7:15 | 5:58 | 5:47 | 5:34 | 5:08 | 4:53 | 6:30-6:55 | 5:42 | 5:20 | +8 | +12 |
| 60:00 | 32.3 | 7:00-7:50 | 6:29 | 6:18 | 6:03 | 5:34 | 5:19 | 7:00-7:25 | 6:12 | 5:50 | +9 | +16 |

[Certain] (computed; spot-checked against Table 5.2 at VDOT 51 and against an independent computed table, [GitHub](https://github.com/PatrickWiloak/proper-distance-running-training-guidance/blob/main/reference/vdot-and-pace-tables.md), at VDOT 30/50/60: T 10:18, 6:51 and 5:54 /mi)

**Verdict on the 45:00 claim** (comment at lines 1222-1225): **does not hold.**

- 4:20 / 4:42 are the I/T paces for **VDOT 44 (10k ≈ 46:06)**, not for 45:00. [Certain]
- The error is small at 45:00 but grows with slower 10k times. Pace offsets from P actually vary:

| 10k | T − P | I − P | E − P |
|---|---|---|---|
| 35:00 | +8 s | −9 s | +44..+76 |
| 60:00 | +3 s | −26 s | +60..+110 |

- The easy band is always inside Daniels' range, just narrower, so it is harmless. [Certain]

**Replacement** (verified in Node; drop-in for `runPaces`):

```js
// Daniels-Gilbert VDOT model
const vo2Cost = v => -4.60 + 0.182258*v + 0.000104*v*v;                    // v m/min
const fracMax = t => 0.8 + 0.1894393*Math.exp(-0.012778*t) + 0.2989558*Math.exp(-0.1932605*t); // t min
function vdotFromRace(meters, sec){ const t = sec/60; return vo2Cost(meters/t) / fracMax(t); }
function speedAtVo2(vo2){ const a = 0.000104, b = 0.182258, c = -4.60 - vo2; return (-b + Math.sqrt(b*b - 4*a*c)) / (2*a); }
const paceAt = (vdot, f) => 60000 / speedAtVo2(vdot*f);                     // s/km
function raceTime(vdot, meters){ let lo = 60, hi = 36000;                    // bisection, s
  for(let i = 0; i < 60; i++){ const mid = (lo+hi)/2; if(vdotFromRace(meters, mid) > vdot) lo = mid; else hi = mid; }
  return (lo+hi)/2; }
function trainingPaces(vdot){ const I = paceAt(vdot, 0.975);
  return { E:[paceAt(vdot,0.73), paceAt(vdot,0.63)], M: raceTime(vdot,42195)/42.195,
           H: raceTime(vdot,21097.5)/21.0975, T: paceAt(vdot,0.88), I, R: I - 15 }; }
```

**Formula or lookup table?**

- **Use the formula.** [Likely] It is continuous (no interpolation), about 15 lines, and covers 5k/10k/half/any distance in one model. It also makes race conversion and paces agree.
- Ship the reference table in E (VDOT 30-70) as **unit-test fixtures**.
- Below VDOT 30 (10k slower than about 63:48) the formula extrapolates past Daniels' tables. Show paces as "estimated" and lead with effort cues. [Likely]
- Store `STATE.runVdot` and its source. Derive `run10k` for display. Migrate the existing `run10k` with `vdotFromRace(10000, run10k)`. [Guessing]

### D2. Riegel 1.06 (`tenKEquivalent`, line 1258)

10k predicted by Riegel vs the VDOT equivalent. [Certain] (computed)

| VDOT | 5k | → 10k (VDOT) | → 10k (Riegel) | Δ | Half | → 10k (Riegel) | Δ |
|---|---|---|---|---|---|---|---|
| 30 | 30:41 | 1:03:49 | 1:03:58 | +9 s | 2:21:17 | 1:04:02 | +13 s |
| 40 | 24:06 | 50:01 | 50:15 | +14 s | 1:50:54 | 50:16 | +15 s |
| 45 | 21:49 | 45:13 | 45:28 | +15 s | 1:40:14 | 45:26 | +12 s |
| 50 | 19:56 | 41:20 | 41:34 | +14 s | 1:31:31 | 41:29 | +9 s |
| 60 | 17:03 | 35:22 | 35:32 | +11 s | 1:18:09 | 35:25 | +3 s |

- Daniels' implied exponent is 1.052-1.057 for 5k↔10k and 1.062-1.067 for half↔10k. [Certain]
- Riegel with 1.06 is therefore within about 0.5% in both directions. That is fine. [Certain]
- Vickers & Vertosick 2016 (n = 2,303 recreational runners) found Riegel well calibrated up to the half, but badly underestimating marathon times. [Certain] ([MSKCC](https://synapse.mskcc.org/synapse/works/101585))
- **Recommendation:** use `raceTime(vdotFromRace(m, s), 10000)` so that conversions and paces come from one model. Accept TT distances of 3-21.1 km only. [Likely]
- **The current problem is the missing distance guard.** `logRun` (lines 1548-1565) converts any distance, so a 1 km "test" at 3:30 becomes a 40:10 10k. [Certain]

**Hint text, line 2232:** "a 5k time × 2.1 works as an estimate". The VDOT ratio is 2.07-2.08 and Riegel's is 2.085. ×2.1 overstates the 10k by about 25-37 s, which gives slightly slow paces. Use ×2.08, or better, accept a 5k directly. [Certain]

### D3. Input validation

| Line | Current | Issue | Fix | Tag |
|---|---|---|---|---|
| 2469 | Run logs: 2:30-15:00/km | Fine for logging (it allows walk-runs). | Keep. | [Likely] |
| 2731 | 10k input 25:00-120:00 | 25:00 is VDOT ≈ 90, faster than the world record (26:11, about VDOT 85). 120:00 is VDOT ≈ 13, far outside the tables. | Accept a VDOT of 20-85 from any distance of 3-21.1 km. Flag < 30 as "estimated". | [Certain] for the VDOT values |
| 2231 | "Goal reached - set a new one in chat." | Goal is not editable. | Editable goal: distance + time. | [Certain] |

### D4. The current Hybrid Athlete week (lines 504-579) against the rules

Tagged and run through the E validator (intermediate):

- **R1 blocked:**
  - Mon Lower A (clean + front squat heavy + RDL + Bulgarian split squat) → **Tue intervals** (1 day).
  - Wed Lower B (deadlift heavy + front squat volume) → **Thu tempo** (1 day).
  - Both key runs land in the 24-48 h window where running economy is impaired, after eccentric-heavy accessories (RDL, BSS). [Certain] (rule check); [Likely] (physiology)
- **R8 blocked:** Mon-Thu is 4 consecutive hard days, followed by an easy Friday. [Certain]
- **R3 warning:** Tue intervals → Wed cleans (1 day). [Certain]
- **The comment at 507-509 is right but incomplete.** It cites the Schumann finding (explosive strength is blunted mostly within a session). But "lower body on non-run days" moves the conflict to the next day instead of removing it. [Likely]

**Run doses** (estimated for a 45:00 runner from lines 358-386):

| Stage | Weekly km | Quality share of km |
|---|---|---|
| 1 | about 24 | 30% |
| 2 | about 28.5 | 32% |
| 3 | about 29 | 32% |
| 4 | about 33.5 | 43% |
| 5 | about 32 | 44% |

- The blurb's "22 to 31 km/week" is roughly right. [Certain] (computed)
- The plan is FIRST-style, with three quality runs a week on top of 4 lifting days. That is far from the pyramidal/80-20 distribution recommended for recreational athletes. [Likely]
- I volume per session is 4-6 km, or 15-18% of weekly km, against Daniels' ≤ 8%. [Likely]

**Other problems:**

- Long run 50 → 60 min (lines 382-383) is a **+20% single-session spike**. Frandsen 2025 links > 10% spikes to +64% overuse-injury rate. [Certain] (arithmetic); [Likely] (risk)
- `MIN/MAX_BLOCK_WEEKS = 5/10` (line 582) vs the required 4-12. [Certain]
- `goal10k: 45*60` hardcoded (line 515). `runPaces` G = goal/10 assumes a 10k (line 1245). `testKm` defaults to 10 (line 829). [Certain]
- The TT prescription paces off the goal (line 389). It should pace off current fitness (B4). [Likely]
- There is no cutback week inside the block. The test week is the only deload, which is acceptable up to about 5 working weeks. [Likely]
- `frontSquatPause.volume` uses "3s lowering" (line 274). That eccentric emphasis is applied on Wednesday, the day before the tempo run. [Likely] risk
- Positive: the test week spacing (Wed lower maxes → Sat TT = 3 days) and "key runs at least a day apart" both comply. [Certain]

### D5. The `distributeWeeks` / run-stage bug and the fix

**Current behaviour** (lines 189-202, used by `generateSkillWeeks` at 252-262). [Certain] (executed)

| Block | Working weeks | Allocation over 5 run stages | Result |
|---|---|---|---|
| 4 | 3 | [1,1,1,1,1] = 5 | stages 4-5 never prescribed |
| 5 | 4 | [1,1,1,1,1] = 5 | stage 5 (4×1.2 km, 75' long run) never prescribed |
| 6 | 5 | [1,1,1,1,1] | ok |
| 7 | 6 | [2,1,1,1,1] | extra week goes to stage **1** |
| 9 | 8 | [2,2,2,1,1] | early stages padded |
| 12 | 11 | [3,2,2,2,2] | stage 1 three times, peak twice |

**Causes:**

- Line 191 gives every phase ≥ 1 week.
- Lines 193-197 can't shrink below 1, so they `break` with `used > total`.
- Lines 198-200 hand the remainder to the largest share, and the stable sort breaks ties toward the **earliest** phase.
- The same bug truncates strength blocks with more phases than working weeks. Examples: `benchPaused` and `strictPressVolume` (4 phases) in a 4-week block, and `deadliftCluster` likewise. [Certain]

**Fix, part 1** (drop-in, verified):

```js
function distributeWeeks(phases, total){
  const n = phases.length;
  if (total <= 0) return phases.map(() => 0);
  if (total < n){                       // too few weeks: keep evenly spaced phases incl. first and last
    const keep = new Set(Array.from({length: total}, (_, k) => total === 1 ? n - 1 : Math.round(k*(n-1)/(total-1))));
    return phases.map((_, i) => keep.has(i) ? 1 : 0);
  }
  const shares = phases.map(p => p.share || 1), sum = shares.reduce((a, b) => a + b, 0);
  const spare = total - n, exact = shares.map(s => s/sum*spare);
  const alloc = exact.map(x => 1 + Math.floor(x));
  let left = total - alloc.reduce((a, b) => a + b, 0);
  const order = exact.map((x, i) => ({i, r: x - Math.floor(x)})).sort((a, b) => b.r - a.r || b.i - a.i); // ties -> LATER phase
  for (let k = 0; left > 0; k++, left--) alloc[order[k % n].i]++;
  return alloc;
}
```

Output for 5 equal stages:

| Block | Allocation |
|---|---|
| 4 | [1,0,1,0,1] |
| 5 | [1,1,0,1,1] |
| 6 | [1,1,1,1,1] |
| 7 | [1,1,1,1,2] |
| 8 | [1,1,1,2,2] |
| 9 | [1,1,2,2,2] |
| 10 | [1,2,2,2,2] |
| 11 | [2,2,2,2,2] |
| 12 | [2,2,2,2,3] |

[Certain] Callers already loop `for j < alloc[i]`, so zero-week phases are skipped safely. Honour an optional `phase.keep` if a coder wants a specific phase to survive.

**Fix, part 2 (recommended):**

- Run blocks drop `stages` in favour of the parametric format in E (`runProgressions`), on top of `buildWeekPlan`.
- Strength phases are distributed over **build** weeks only, and a cutback week repeats the previous phase at −1 set and +1 RIR.

```js
function buildWeekPlan(W, M = 3){          // W = blockWeeks - 1
  let c = 0;
  while ((W - c) > c*M + (M + 1)) c++;     // last run may be M+1: the test week follows
  const b = W - c, runs = c + 1, len = Array(runs).fill(Math.floor(b / runs));
  for (let i = 0; i < b % runs; i++) len[runs - 1 - i]++;   // remainder to the latest runs
  const plan = [];
  len.forEach((n, i) => { for (let k = 0; k < n; k++) plan.push("B"); if (i < runs - 1) plan.push("C"); });
  return plan;                             // e.g. W=7 -> B B B C B B B
}
```

`cyclePosition` and `sessionExercise` (lines 747-871) then need `weekPlan[weekInBlock-1]` to pick build, cutback or test. That is the only structural change. [Likely]

### D6. Line-referenced issue list

| # | Lines | Problem | Correct value / action | Source | Severity |
|---|---|---|---|---|---|
| 1 | 1222-1225, 1245 | Fixed offsets I = P−10, T = P+12 claimed to "reproduce" Daniels | VDOT formula (D1). At 45:00: T 4:37, I 4:15. At 60:00: T 6:03, I 5:34. | Daniels Table 5.2 | High for slower runners |
| 2 | 1245 | E = P+60..85 | E = 73%..63% VDOT (45:00: 5:21-6:01). The current band is harmless. | Daniels | Low |
| 3 | 1258, 1558, 1573 | Riegel on any distance | VDOT conversion. Only 3-21.1 km updates paces. | Riegel; Vickers 2016 | Medium |
| 4 | 2232 | "5k × 2.1" | × 2.08, or accept a 5k | computed | Low |
| 5 | 2731 | 10k 25-120 min | VDOT 20-85 from 3-21.1 km | computed | Low |
| 6 | 515, 1245, 2221-2231 | Goal hardcoded 45:00 10k | Editable `goal {distance, timeSec}`. G = time/km. | brief | High |
| 7 | 389 | TT paced at goal | Pace at current-equivalent, show goal for reference | Daniels principle | Medium |
| 8 | 189-202, 252-262 | Stages dropped or padded | D5 fix + parametric doses | executed | High |
| 9 | 582 | Blocks 5-10 weeks | 4-12, default 8 | brief | High |
| 10 | 382-383 | Long run +20% week 1 → 2 | +10%/week cap, floor to 5 min | Frandsen 2025 | Medium |
| 11 | 532-578 | Key runs the day after heavy lower; 4 hard days in a row | Templates in C4 | Doma; rules R1/R8 | High |
| 12 | 358-386 | 3 quality runs + 4-5 lifts; 30-44% quality by km | 2 quality + easy long run, cap by tier | Rosenblat 2025; *IJSPP* 2022 | Medium |
| 13 | 274 | "3s lowering" volume squats the day before tempo | `hybridTempo: true` (normal lowering) | Doma | Low |
| 14 | 175-181 comment | Says 5-10 weeks | Update with the new range | – | Trivial |

---

## E. JSON appendix (machine-readable spec)

Notes for the coder:

- It is valid JSON. It was parsed with Python's `json` and machine-checked: every template × tier passes the rules.
- `adjacencyRules.semantics` defines gap maths.
- `templates[n].tierVariants.overrideDays` replaces whole days for a tier.
- `runProgressions.*.doseMin` values are minutes at the named pace.
- `paces.referenceTable.rows` are unit-test fixtures: `[vdot, t5k, t10k, tHalf, Efast, Eslow, M, T, I, R]`, in seconds.
- New fields for blocks are listed in `strengthBlocks.newFields`.
- New STATE fields:
  - `runVdot`
  - `runVdotSource`
  - `runGoal` `{distance, timeSec}`
  - `runCarry` `{longMin, intervalMin, thresholdMin, endedAt}`
  - `runBaseline` `{longestRunLast30Min}`
  - `tierStrength`, `tierRun`
  - `daysPerWeek`
  - `dayMap`: weekday per template day
  - `emphasis`

```json
{
  "specVersion": "hybrid-running/1",
  "scope": "PROGRAMS.athlete (Hybrid Athlete) and the shared run/pace engine. Strength exercise choice is by movement-pattern slot; the substitution library (owned elsewhere) maps slots to lifts.",
  "conventions": {
    "times": "seconds; paces in seconds per km",
    "doses": "run doses are minutes at the named pace unless the key ends in Km",
    "progress": "p = buildIndex / (buildWeeks - 1), 0..1, counted over BUILD weeks only (cutbacks and the test week do not advance p); p = 1 when there is one build week",
    "tags": "every number here is a default the coder can tune; certainty tags for each are in the prose of hybrid-running.md"
  },

  "tiers": {
    "beginner": {
      "label": "Beginner",
      "entryHint": { "trainingAgeMonths": [0, 12], "tenKSlowerThanSec": 3300, "orCannotRun": "30 min continuously" },
      "progression": {
        "strength": "linear: add load when every working set ends at or above target RIR; fixed RIR band, no intensity wave",
        "run": "linear time: long and easy runs grow by minutes; one quality session (tempoLite) until block 2, then intervals unlock",
        "weekPlan": { "maxConsecutiveBuild": 3 }
      },
      "strength": { "sessionsPerWeek": [2, 3], "patternFrequencyPerWeek": 2, "rir": { "start": 3, "end": 2 }, "test": { "testType": "repMax", "testReps": 5 }, "olympicLifts": false, "powerSlot": "lowerPower (jumps, med-ball)" },
      "run": { "runsPerWeek": [3, 3], "qualitySessionsPerWeek": 1, "tid": "pyramidal", "maxQualityShareOfRunTime": 0.15, "doubles": false, "subThresholdMode": false },
      "cutback": { "runDoseFactor": 0.75, "longRunFactor": 0.8, "strengthSetsDelta": -1, "strengthRirDelta": 1 },
      "timeTrialKm": 5,
      "strengthTestStyle": "rep max (5RM) -> estimated 1RM"
    },
    "intermediate": {
      "label": "Intermediate",
      "entryHint": { "trainingAgeMonths": [12, 36], "tenKSec": [2580, 3300] },
      "progression": {
        "strength": "block periodisation: RIR curve per lift (app's existing rir.start -> rir.end), heavy + volume roles",
        "run": "3:1 waves; dose (minutes at pace) rises each build week; rep length ladders up across the block; long run gets a threshold finish in the last 40% of build weeks",
        "weekPlan": { "maxConsecutiveBuild": 3 }
      },
      "strength": { "sessionsPerWeek": [3, 4], "patternFrequencyPerWeek": 2, "rir": { "start": 3.5, "end": 1 }, "test": { "testType": "1rm" }, "olympicLifts": true },
      "run": { "runsPerWeek": [3, 4], "qualitySessionsPerWeek": 2, "tid": "pyramidal", "maxQualityShareOfRunTime": 0.30, "doubles": "optIn", "subThresholdMode": false },
      "cutback": { "runDoseFactor": 0.75, "longRunFactor": 0.8, "strengthSetsDelta": -1, "strengthRirDelta": 1 },
      "timeTrialKm": "goal distance (5 or 10); 10 for a half goal",
      "strengthTestStyle": "build to a heavy single (current app behaviour)"
    },
    "advanced": {
      "label": "Advanced",
      "entryHint": { "trainingAgeMonths": [36, null], "tenKSec": [2280, 2700] },
      "progression": {
        "strength": "daily undulating (heavy / speed / volume in the week) + block emphasis (strength | balanced | run) that scales strength sets",
        "run": "3:1 waves; two quality sessions or sub-threshold mode (2-3 sub-T sessions, no VO2max work); doubles allowed",
        "weekPlan": { "maxConsecutiveBuild": 3 }
      },
      "strength": { "sessionsPerWeek": [3, 5], "patternFrequencyPerWeek": 2, "rir": { "start": 3, "end": 0.5 }, "test": { "testType": "1rm" }, "olympicLifts": true },
      "run": { "runsPerWeek": [4, 5], "qualitySessionsPerWeek": 2, "tid": "pyramidal early block -> polarized late block", "maxQualityShareOfRunTime": 0.25, "doubles": true, "subThresholdMode": "optional" },
      "cutback": { "runDoseFactor": 0.7, "longRunFactor": 0.8, "strengthSetsDelta": -1, "strengthRirDelta": 1 },
      "timeTrialKm": "goal distance (5 or 10); 10 for a half goal",
      "strengthTestStyle": "1RM"
    },
    "elite": {
      "label": "Elite / Pro",
      "entryHint": { "trainingAgeMonths": [60, null], "tenKFasterThanSec": 2280, "orCompetes": "HYROX pro / elite hybrid" },
      "progression": {
        "strength": "emphasis blocks: strength-emphasis blocks develop, run-emphasis blocks maintain (2 heavy exposures, low volume, high intensity)",
        "run": "high volume with doubles; pyramidal -> polarized across the block; double-threshold days allowed; extra aerobic work on the bike",
        "weekPlan": { "maxConsecutiveBuild": 3 }
      },
      "strength": { "sessionsPerWeek": [3, 5], "patternFrequencyPerWeek": 2, "rir": { "start": 2.5, "end": 0.5 }, "test": { "testType": "1rm" }, "olympicLifts": true },
      "run": { "runsPerWeek": [5, 9], "qualitySessionsPerWeek": [2, 3], "tid": "pyramidal early block -> polarized late block", "maxQualityShareOfRunTime": 0.20, "doubles": true, "subThresholdMode": "optional" },
      "cutback": { "runDoseFactor": 0.7, "longRunFactor": 0.8, "strengthSetsDelta": -1, "strengthRirDelta": 1 },
      "timeTrialKm": "race result preferred; else goal distance TT (10 for a half goal)",
      "strengthTestStyle": "1RM; in run-emphasis blocks test on a different week from the TT"
    }
  },

  "emphasis": {
    "balanced": { "strengthSetsScale": 1.0, "runDoseScale": 1.0 },
    "strength": { "strengthSetsScale": 1.0, "runDoseScale": 0.8, "note": "run at maintenance: keep one quality session + long run" },
    "run": { "strengthSetsScale": 0.6, "runDoseScale": 1.0, "minSetsPerLift": 2, "note": "keep load (RIR), cut sets: strength is maintained with 1-2 heavy exposures a week" }
  },

  "goal": {
    "editable": true,
    "distances": {
      "5k":   { "meters": 5000,    "longRunCeilingDeltaMin": -10, "qualityBias": ["I", "R", "T"], "weeklyVolumeFactor": 0.85 },
      "10k":  { "meters": 10000,   "longRunCeilingDeltaMin": 0,   "qualityBias": ["I", "T"],      "weeklyVolumeFactor": 1.0 },
      "half": { "meters": 21097.5, "longRunCeilingDeltaMin": 30,  "qualityBias": ["T", "H", "M"], "weeklyVolumeFactor": 1.2, "minTier": "intermediate", "minRunsPerWeek": 3 }
    },
    "validation": {
      "goalVdotMaxAboveCurrent": { "beginner": 6, "intermediate": 4, "advanced": 3, "elite": 2 },
      "onExceed": "warn, do not block",
      "trainFrom": "current VDOT (paces), never goal VDOT; goal only sets G pace and TT pacing advice"
    },
    "default": { "distance": "10k", "timeSec": 2700 }
  },

  "dayCountLimits": {
    "beginner":     { "min": 3, "max": 5, "templates": [3, 4, 5] },
    "intermediate": { "min": 3, "max": 6, "templates": [3, 4, 5, 6] },
    "advanced":     { "min": 4, "max": 7, "templates": [4, 5, 6, 7] },
    "elite":        { "min": 5, "max": 7, "templates": [5, 6, 7] }
  },

  "fatigueTags": {
    "heavyLower":     "squat or hinge at RIR <= 2 or >= 80% 1RM, or high lower-body volume",
    "volumeLower":    "lower-body hypertrophy / eccentric-heavy work (DOMS risk)",
    "lightLower":     "single-leg, calves, carries, isometrics at RIR >= 3",
    "explosive":      "Olympic lifts, jumps, sprints - quality depends on freshness",
    "explosiveLight": "low-dose jumps / med-ball throws (beginner power slot, warm-up primers)",
    "heavyUpper":     "upper-body strength at RIR <= 2",
    "volumeUpper":    "upper-body hypertrophy",
    "keyRunHard":     "VO2max intervals, R reps, race-pace reps",
    "keyRunThreshold":"T or sub-T work, tempoLite, long run with a T/M/H finish",
    "longRun":        "longest run of the week (any pace)",
    "easyRun":        "E pace run",
    "strides":        "4-8 x 20 s fast relaxed with full recovery",
    "aerobicLowImpact":"bike / ski / row at E effort",
    "timeTrial":      "all-out run test",
    "testLowerMax":   "lower-body max or rep-max test",
    "testUpperMax":   "upper-body max or rep-max test",
    "recovery":       "mobility, trunk, walking"
  },

  "sessionTypes": {
    "fullBodyA":   { "kind": "strength", "tags": ["explosiveLight", "heavyLower", "heavyUpper"], "slots": [["lowerPower", "speed"], ["squat", "heavy"], ["hinge", "medium"], ["horizontalPush", "heavy"], ["verticalPull", "heavy"]], "note": "intermediate on 3 days: lowerPower slot may be olympicPull" },
    "fullBodyB":   { "kind": "strength", "tags": ["heavyLower", "heavyUpper"], "slots": [["hinge", "heavy"], ["verticalPush", "medium"], ["horizontalPull", "medium"], ["singleLeg", "accessory"], ["carry", "accessory"]] },
    "lowerFull":   { "kind": "strength", "tags": ["explosive", "heavyLower"], "slots": [["olympicPull", "heavy"], ["squat", "heavy"], ["hinge", "medium"], ["singleLeg", "accessory"], ["trunkAntiRotation", "accessory"]] },
    "lowerA":      { "kind": "strength", "tags": ["heavyLower"], "slots": [["squat", "heavy"], ["singleLeg", "accessory"], ["hamstringHinge", "accessory"], ["trunkAntiExtension", "accessory"]] },
    "lowerB":      { "kind": "strength", "tags": ["explosive", "heavyLower"], "slots": [["olympicPull", "speed"], ["hinge", "heavy"], ["singleLeg", "accessory"], ["carry", "accessory"]] },
    "lowerBVolume":{ "kind": "strength", "tags": ["heavyLower", "volumeLower"], "slots": [["hinge", "heavy"], ["squat", "volume"], ["carry", "accessory"], ["calf", "accessory"]] },
    "lowerLight":  { "kind": "strength", "tags": ["lightLower"], "slots": [["singleLeg", "light"], ["hamstringHinge", "light"], ["calf", "accessory"]] },
    "upperA":      { "kind": "strength", "tags": ["heavyUpper"], "slots": [["horizontalPush", "heavy"], ["verticalPull", "heavy"], ["horizontalPull", "accessory"], ["rotationalPower", "accessory"]] },
    "upperB":      { "kind": "strength", "tags": ["volumeUpper"], "slots": [["horizontalPush", "volume"], ["verticalPull", "volume"], ["shoulderAccessory", "accessory"], ["trunkAntiRotation", "accessory"]] },
    "powerUpperB": { "kind": "strength", "tags": ["explosive", "volumeUpper"], "slots": [["olympicPull", "heavy"], ["horizontalPush", "volume"], ["verticalPull", "volume"], ["rotationalPower", "accessory"]] },
    "trunkMobility": { "kind": "strength", "tags": ["recovery"], "slots": [["trunkAntiExtension", "accessory"], ["trunkAntiRotation", "accessory"], ["calf", "accessory"]] },
    "runIntervals":   { "kind": "run", "progression": "intervals",    "tags": ["keyRunHard"] },
    "runThreshold":   { "kind": "run", "progression": "threshold",    "tags": ["keyRunThreshold"] },
    "runSubThreshold":{ "kind": "run", "progression": "subThreshold", "tags": ["keyRunThreshold"] },
    "runTempoLite":   { "kind": "run", "progression": "tempoLite",    "tags": ["keyRunThreshold"] },
    "runKeyAlternating": { "kind": "run", "progression": "alternate intervals (odd build weeks) / threshold (even build weeks); beginners use tempoLite", "tags": ["keyRunHard"] },
    "runLong":        { "kind": "run", "progression": "longRun", "tags": ["longRun"], "tagsWhenFinish": ["longRun", "keyRunThreshold"] },
    "runEasy":        { "kind": "run", "progression": "easy", "tags": ["easyRun"] },
    "runEasyStrides": { "kind": "run", "progression": "easy", "strides": true, "tags": ["easyRun", "strides"] },
    "crossTrainAerobic": { "kind": "conditioning", "tags": ["aerobicLowImpact"], "detail": "bike/ski/row 30-75 min at E effort" },
    "timeTrial":      { "kind": "run", "progression": "timeTrial", "tags": ["timeTrial"] },
    "testLower":      { "kind": "test", "tags": ["testLowerMax"], "order": ["olympicPull", "squat", "hinge"] },
    "testUpper":      { "kind": "test", "tags": ["testUpperMax"], "order": ["horizontalPush", "verticalPull"] }
  },

  "adjacencyRules": {
    "semantics": "For every ordered pair (A then B) in the week, gapDays = calendar days from A's day to B's day (0 = same day, B later). blockIfGapBelow / warnIfGapBelow are in days. sameDayMinHours applies only when gapDays = 0. A rule with appliesTo lists the tiers it binds; absent = all tiers. The week wraps (Sunday -> Monday).",
    "rules": [
      { "id": "R1", "first": ["heavyLower", "volumeLower", "testLowerMax"], "then": ["keyRunHard", "keyRunThreshold", "timeTrial"], "blockIfGapBelow": { "beginner": 2, "intermediate": 2, "advanced": 1, "elite": 1 }, "warnIfGapBelow": 2, "why": "running economy and run quality are impaired for up to ~48 h after heavy or eccentric lower-body work", "src": ["Doma 2017", "Doma 2019"] },
      { "id": "R2", "first": ["keyRunHard", "keyRunThreshold", "longRun", "timeTrial"], "then": ["heavyLower", "volumeLower"], "sameDayMinHours": 3, "sameDayRecommendHours": 6, "severityBelowMin": { "beginner": "none", "default": "warn" }, "why": "same-session or <3 h gaps blunt strength gains in trained lifters; 6 h restores most of the response", "src": ["Petre 2021", "Schumann 2022", "Robineau 2016"] },
      { "id": "R3", "first": ["keyRunHard", "timeTrial"], "then": ["explosive"], "blockIfGapBelow": 1, "warnIfGapBelow": 2, "why": "explosive strength is the quality concurrent training blunts; do it fresh", "src": ["Schumann 2022"] },
      { "id": "R3b", "first": ["keyRunThreshold", "longRun"], "then": ["explosive"], "blockIfGapBelow": 1, "why": "never put power work after a run on the same day", "src": ["Schumann 2022", "Eddens 2018"] },
      { "id": "R4", "first": ["keyRunHard", "keyRunThreshold"], "then": ["keyRunHard", "keyRunThreshold"], "blockIfGapBelow": { "beginner": 2, "intermediate": 2, "advanced": 1, "elite": 0 }, "warnIfGapBelow": { "advanced": 2, "elite": 1 }, "exception": "elite: two runSubThreshold sessions may share a day (double threshold) if >= 4 h apart", "why": "FIRST/Daniels: quality days separated by easy days", "src": ["FIRST", "Daniels"] },
      { "id": "R5", "first": ["heavyLower"], "then": ["heavyLower"], "blockIfGapBelow": 1, "warnIfGapBelow": 2, "why": "~48-72 h between hard exposures of the same pattern", "src": ["Viada (podcast)", "general practice"] },
      { "id": "R6", "first": ["heavyLower", "volumeLower"], "then": ["longRun"], "blockIfGapBelow": 1, "warnIfGapBelow": 2, "why": "long run on DOMS-heavy legs raises run cost; acceptable for advanced athletes as deliberate pre-fatigue", "src": ["Doma 2017"] },
      { "id": "R7", "first": ["testLowerMax"], "then": ["timeTrial"], "blockIfGapBelow": 2, "warnIfGapBelow": 3, "why": "arrive at the TT without residual lower-body fatigue", "src": ["Doma 2017"] },
      { "id": "R7b", "first": ["timeTrial"], "then": ["testLowerMax"], "blockIfGapBelow": 2, "warnIfGapBelow": 3, "why": "an all-out 10k leaves muscle damage for 2-3 days", "src": ["Doma 2017 (by analogy)"] },
      { "id": "R7c", "first": ["testUpperMax"], "then": ["timeTrial"], "blockIfGapBelow": 1, "why": "keep tests on separate days" },
      { "id": "R8", "type": "weekly", "maxConsecutiveHardDays": { "beginner": 2, "intermediate": 2, "advanced": 3, "elite": 3 }, "hardDayTags": ["keyRunHard", "keyRunThreshold", "heavyLower", "volumeLower", "timeTrial", "testLowerMax", "testUpperMax"], "severity": "block" },
      { "id": "R9", "type": "weekly", "fullRestDaysMin": { "beginner": 2, "intermediate": 1, "advanced": 0, "elite": 0 }, "recoveryOnlyDaysMin": { "advanced": 1, "elite": 1 }, "recoveryOnlyAllows": ["easyRun<=40min", "aerobicLowImpact", "recovery"], "severity": "block" },
      { "id": "R10", "type": "daily", "maxSessionsPerDay": { "beginner": 1, "intermediate": 2, "advanced": 2, "elite": 2 }, "doubleMinGapHours": 3, "doubleRecommendGapHours": 6, "severity": "block" },
      { "id": "R11", "type": "order", "withinSession": ["explosive", "explosiveLight", "heavyLower", "heavyUpper", "keyRunHard", "keyRunThreshold", "volumeLower", "volumeUpper", "lightLower", "easyRun", "recovery"], "exceptions": ["runIntervals or runThreshold may come before upperA/upperB in run-emphasis blocks", "R1 forbids heavyLower -> key run on the same day anyway"], "src": ["Eddens 2018", "Murlasits 2018"] }
    ]
  },

  "templates": {
    "notes": "Days are default weekdays; the user may move them, and every move is re-validated against adjacencyRules. bout 1 = first visit of the day, bout 2 = second visit (>= 3 h later, 6 h recommended). Parts with the same bout are done back to back in listed order. tierVariants.overrideDays replaces whole days for that tier.",
    "3": {
      "tiers": ["beginner", "intermediate"],
      "runsPerWeek": 3,
      "days": {
        "Mon": [ { "bout": 1, "type": "fullBodyA" }, { "bout": 1, "type": "runEasy", "note": "after lifting, 20-35 min" } ],
        "Wed": [ { "bout": 1, "type": "runKeyAlternating" }, { "bout": 1, "type": "upperB" }, { "bout": 1, "type": "lowerLight" } ],
        "Sat": [ { "bout": 1, "type": "runLong" }, { "bout": 1, "type": "trunkMobility" } ]
      },
      "tierVariants": {
        "beginner": { "replaceTypes": { "runKeyAlternating": "runTempoLite" } }
      }
    },
    "4": {
      "tiers": ["beginner", "intermediate", "advanced"],
      "runsPerWeek": { "beginner": 3, "intermediate": 3, "advanced": 4 },
      "days": {
        "Mon": [ { "bout": 1, "type": "lowerFull" } ],
        "Wed": [ { "bout": 1, "type": "runIntervals" }, { "bout": 1, "type": "upperA" } ],
        "Fri": [ { "bout": 1, "type": "runThreshold" }, { "bout": 1, "type": "upperB" }, { "bout": 1, "type": "lowerLight" } ],
        "Sun": [ { "bout": 1, "type": "runLong" } ]
      },
      "tierVariants": {
        "beginner": { "overrideDays": {
          "Mon": [ { "bout": 1, "type": "fullBodyA" } ],
          "Wed": [ { "bout": 1, "type": "runTempoLite" }, { "bout": 1, "type": "upperA" } ],
          "Fri": [ { "bout": 1, "type": "fullBodyB" }, { "bout": 1, "type": "runEasy" } ],
          "Sun": [ { "bout": 1, "type": "runLong" } ] } },
        "advanced": { "overrideDays": {
          "Mon": [ { "bout": 1, "type": "runEasyStrides" }, { "bout": 2, "type": "lowerFull" } ] } }
      }
    },
    "5": {
      "tiers": ["beginner", "intermediate", "advanced", "elite"],
      "runsPerWeek": { "beginner": 3, "intermediate": 3, "advanced": 4, "elite": 7 },
      "days": {
        "Mon": [ { "bout": 1, "type": "runIntervals" }, { "bout": 1, "type": "upperA" } ],
        "Tue": [ { "bout": 1, "type": "lowerA" } ],
        "Thu": [ { "bout": 1, "type": "runThreshold" }, { "bout": 1, "type": "upperB" } ],
        "Fri": [ { "bout": 1, "type": "lowerB" } ],
        "Sun": [ { "bout": 1, "type": "runLong" } ]
      },
      "tierVariants": {
        "beginner": { "overrideDays": {
          "Mon": [ { "bout": 1, "type": "runEasyStrides" } ],
          "Tue": [ { "bout": 1, "type": "fullBodyA" } ],
          "Thu": [ { "bout": 1, "type": "runTempoLite" } ],
          "Fri": [ { "bout": 1, "type": "fullBodyB" } ],
          "Sun": [ { "bout": 1, "type": "runLong" } ] } },
        "advanced": { "overrideDays": {
          "Tue": [ { "bout": 1, "type": "runEasy" }, { "bout": 2, "type": "lowerA" } ] } },
        "elite": { "overrideDays": {
          "Mon": [ { "bout": 1, "type": "runIntervals" }, { "bout": 1, "type": "upperA" }, { "bout": 2, "type": "runEasy" } ],
          "Tue": [ { "bout": 1, "type": "runEasy" }, { "bout": 2, "type": "lowerA" } ],
          "Thu": [ { "bout": 1, "type": "runSubThreshold" }, { "bout": 2, "type": "runSubThreshold" }, { "bout": 2, "type": "upperB" } ],
          "Fri": [ { "bout": 1, "type": "runEasy" }, { "bout": 2, "type": "lowerB" } ] } }
      }
    },
    "6": {
      "tiers": ["intermediate", "advanced", "elite"],
      "runsPerWeek": { "intermediate": 4, "advanced": 5, "elite": 7 },
      "days": {
        "Mon": [ { "bout": 1, "type": "runIntervals" }, { "bout": 1, "type": "upperA" } ],
        "Tue": [ { "bout": 1, "type": "lowerA" } ],
        "Wed": [ { "bout": 1, "type": "powerUpperB" }, { "bout": 1, "type": "runEasy", "note": "after lifting, or as a separate bout" } ],
        "Thu": [ { "bout": 1, "type": "runThreshold" }, { "bout": 1, "type": "trunkMobility" } ],
        "Fri": [ { "bout": 1, "type": "lowerBVolume" } ],
        "Sun": [ { "bout": 1, "type": "runLong" } ]
      },
      "tierVariants": {
        "advanced": { "overrideDays": {
          "Tue": [ { "bout": 1, "type": "runEasy" }, { "bout": 2, "type": "lowerA" } ] } },
        "elite": { "overrideDays": {
          "Tue": [ { "bout": 1, "type": "runEasy" }, { "bout": 2, "type": "lowerA" } ],
          "Thu": [ { "bout": 1, "type": "runSubThreshold" }, { "bout": 2, "type": "runSubThreshold" }, { "bout": 2, "type": "trunkMobility" } ],
          "Fri": [ { "bout": 1, "type": "runEasy" }, { "bout": 2, "type": "lowerBVolume" } ] } }
      }
    },
    "7": {
      "tiers": ["advanced", "elite"],
      "runsPerWeek": { "advanced": 6, "elite": 8 },
      "days": {
        "Mon": [ { "bout": 1, "type": "runIntervals" }, { "bout": 2, "type": "lowerA" } ],
        "Tue": [ { "bout": 1, "type": "runEasy" }, { "bout": 2, "type": "upperA" } ],
        "Wed": [ { "bout": 1, "type": "runEasyStrides" }, { "bout": 2, "type": "powerUpperB" } ],
        "Thu": [ { "bout": 1, "type": "runThreshold" }, { "bout": 2, "type": "trunkMobility" } ],
        "Fri": [ { "bout": 1, "type": "runEasy" }, { "bout": 2, "type": "lowerBVolume" } ],
        "Sat": [ { "bout": 1, "type": "crossTrainAerobic", "note": "recovery-only day: bike 45-60 min easy, or a 30-40 min easy run" } ],
        "Sun": [ { "bout": 1, "type": "runLong" } ]
      },
      "tierVariants": {
        "elite": { "overrideDays": {
          "Thu": [ { "bout": 1, "type": "runSubThreshold" }, { "bout": 2, "type": "runSubThreshold" }, { "bout": 2, "type": "trunkMobility" } ],
          "Sat": [ { "bout": 1, "type": "runEasy", "note": "<= 40 min" } ] } }
      }
    }
  },

  "weekPlan": {
    "blockWeeks": { "min": 4, "max": 12, "default": 8 },
    "algorithm": "W = blockWeeks - 1 working weeks, then 1 test week. M = tiers[tier].progression.weekPlan.maxConsecutiveBuild. c = 0; while ((W - c) > c*M + (M + 1)) c++. Split b = W - c build weeks into c + 1 runs as evenly as possible, remainder to the LATEST runs, with one cutback week between runs. The last run may hold M + 1 weeks because the test week is itself a deload.",
    "examplesM3": { "4": "BBB|T", "5": "BBBB|T", "6": "BB C BB|T", "7": "BB C BBB|T", "8": "BBB C BBB|T", "9": "BBB C BBBB|T", "10": "BB C BB C BBB|T", "11": "BB C BBB C BBB|T", "12": "BBB C BBB C BBB|T" },
    "strengthOnCutback": "sets + tiers[tier].cutback.strengthSetsDelta (min 2), RIR + strengthRirDelta; the RIR curve's position does not advance",
    "strengthPhaseIndex": "strength phases are spread over BUILD weeks only (distributeWeeks(phases, buildWeeks)); a cutback week repeats the previous build week's phase"
  },

  "runProgressions": {
    "common": {
      "warmupMin": 10,
      "cooldownMin": 10,
      "rounding": { "repDistanceM": 200, "longRunMin": 5 },
      "progress": "p = buildIndex / (buildWeeks - 1); doses step once per build week from start toward ceiling; rep-length ladders are picked by p so every block length reaches its peak form",
      "carryOver": "if the previous block ended <= 28 days ago: dose start = max(tier start, round(0.85 x previous block's last build dose)); long run start = max(tier start, floor5(0.85 x previous long-run peak)). Otherwise tier start.",
      "firstBlockBaseline": "ask 'longest run in the last 30 days (min)'; longRun.start = min(tier start, floor5(1.10 x answer)); if the answer is < 20 min, beginner tier with run-walk",
      "spikeGuard": "no single prescribed run longer than 1.10 x the longest run logged in the previous 30 days (when logs exist)",
      "weeklyGuard": "warn if planned weekly run minutes > 1.15 x the previous build week; clamp to <= 1.30 x the week two back",
      "qualityCap": "if (minutes at T, I, R, S + long-run finish) / weekly run minutes > tiers[tier].run.maxQualityShareOfRunTime, trim the long-run finish first, then the threshold dose, then intervals",
      "finishPlacement": "a long-run finish is prescribed only if the next calendar day has no keyRunHard or keyRunThreshold session; otherwise its minutes are dropped (beginner, intermediate) or added to that week's threshold or sub-threshold dose up to its ceiling (advanced, elite)",
      "cutback": "dose = previous build dose x tiers[tier].cutback.runDoseFactor; long run x longRunFactor; rep length = previous build week's",
      "goalScaling": "after computing a week, multiply easy-run and long-run minutes by goal.distances[goal].weeklyVolumeFactor ^ 0.5 (long-run ceiling uses longRunCeilingDeltaMin instead)"
    },
    "longRun": {
      "pace": "E",
      "start":   { "beginner": 30, "intermediate": 50, "advanced": 60, "elite": 75 },
      "ceiling": { "beginner": 60, "intermediate": 80, "advanced": 95, "elite": 110 },
      "growth": "next = min(ceiling + goalDelta, floor5(min(prev x 1.10, prev + 10)))",
      "finish": {
        "beginner": null,
        "intermediate": { "fromP": 0.6, "minMin": 10, "maxMin": 15 },
        "advanced": { "fromP": 0.5, "minMin": 10, "maxMin": 20 },
        "elite": { "fromP": 0.4, "minMin": 15, "maxMin": 30 }
      },
      "finishPace": { "5k": "T", "10k": "T", "half": "H" },
      "finishInterpolation": "linear from minMin to maxMin across the build weeks that qualify (p >= fromP)"
    },
    "intervals": {
      "pace": "I",
      "unlock": { "beginner": "block 2 onward, after one completed block and a logged time trial" },
      "doseMin": {
        "beginner":     { "start": 8,  "step": 2, "ceiling": 12 },
        "intermediate": { "start": 14, "step": 2, "ceiling": 24 },
        "advanced":     { "start": 16, "step": 2, "ceiling": 28 },
        "elite":        { "start": 18, "step": 2, "ceiling": 32 }
      },
      "repMinLadder": {
        "beginner":     [[0, 2], [0.5, 3]],
        "intermediate": [[0, 3], [0.34, 4], [0.67, 5]],
        "advanced":     [[0, 3], [0.34, 4], [0.67, 5]],
        "elite":        [[0, 3], [0.34, 4], [0.67, 5]]
      },
      "repDistance": "repM = round200(repMin x 60 / I x 1000); reps = max(3, round(doseMin x 60 / (repM / 1000 x I)))",
      "recovery": { "type": "jog", "ratioToRepTime": { "beginner": 1.0, "intermediate": 0.6, "advanced": 0.5, "elite": 0.5 }, "minSec": 60, "maxSec": 180 },
      "absoluteCapKm": 10,
      "goalBias": {
        "5k": "from p >= 0.6, every other interval session becomes R reps: 8-12 x 400 m @ R with equal-time jog",
        "half": "intervals every other build week; the other week runs a second threshold session"
      },
      "taper": "Sharpener: 10 min easy, 4-6 x 400 m @ I with full recovery, 10 min easy"
    },
    "threshold": {
      "pace": "T",
      "doseMin": {
        "intermediate": { "start": 15, "step": 3, "ceiling": 30 },
        "advanced":     { "start": 20, "step": 3, "ceiling": 40 },
        "elite":        { "start": 25, "step": 3, "ceiling": 45 }
      },
      "repMinLadder": {
        "intermediate": [[0, 5], [0.34, 8], [0.67, 10]],
        "advanced":     [[0, 6], [0.34, 10], [0.67, 15]],
        "elite":        [[0, 8], [0.34, 12], [0.67, 15]]
      },
      "reps": "max(1, round(doseMin / repMin)); render as one continuous tempo when p >= 0.67 and doseMin <= 20",
      "recovery": { "type": "jog", "secPerMinWork": 12 },
      "taper": "Short tempo: 10 min easy, 10 min @ T, 10 min easy"
    },
    "tempoLite": {
      "pace": "T effort: comfortably hard, a few words at a time",
      "tiers": ["beginner"],
      "doseMin": { "beginner": { "start": 6, "step": 2, "ceiling": 15 } },
      "repMinLadder": { "beginner": [[0, 1], [0.34, 2], [0.67, 3]] },
      "recovery": { "type": "walk or jog", "ratioToRepTime": 1.0 },
      "taper": "20 min easy with 4 strides"
    },
    "subThreshold": {
      "pace": "S: between T and H; start at H and never run faster than T",
      "tiers": ["advanced", "elite"],
      "enabledBy": "user toggle 'sub-threshold mode'; replaces runIntervals and runThreshold sessions with runSubThreshold",
      "doseMin": { "advanced": { "start": 24, "step": 3, "ceiling": 40 }, "elite": { "start": 30, "step": 3, "ceiling": 50 } },
      "formats": [
        { "name": "short",  "repMin": 3,  "restSec": 60, "paceHint": "T to T + 5 s/km" },
        { "name": "medium", "repMin": 6,  "restSec": 60, "paceHint": "midway between T and H" },
        { "name": "long",   "repMin": 10, "restSec": 90, "paceHint": "H" }
      ],
      "rotation": "the k-th sub-threshold session of the week uses formats[k % 3]",
      "weeklyCapShareOfRunTime": 0.25
    },
    "easy": {
      "pace": "E",
      "doseMin": {
        "beginner":     { "start": 20, "step": 5, "ceiling": 35 },
        "intermediate": { "start": 30, "step": 5, "ceiling": 45 },
        "advanced":     { "start": 35, "step": 5, "ceiling": 60 },
        "elite":        { "start": 40, "step": 5, "ceiling": 70 }
      },
      "strides": { "count": [4, 6], "sec": 20, "effort": "fast and relaxed (about R)", "recovery": "full walk back" },
      "doubleRunMin": { "elite": [25, 40] }
    },
    "timeTrial": {
      "distanceKm": "tiers[tier].timeTrialKm",
      "warmup": "15 min easy + 4 strides (advanced/elite add 2 x 1 min @ T)",
      "pacing": "first km at the CURRENT equivalent pace for that distance (raceTime(vdot, m) / km); hold or speed up from halfway. Goal pace is shown for reference only.",
      "acceptDistanceKm": [3, 21.0975],
      "outsideRange": "log as a normal run; do not change paces",
      "conditions": "track or a flat measured route; record heat/wind/hills in notes",
      "onResult": "newVdot = vdotFromRace(m, sec). If newVdot < currentVdot - 1.5, ask whether conditions or health were unusual before lowering paces."
    },
    "weeklyKmReference": {
      "note": "derived, not an input: km = sum(minutes / pace). For checking the generator and showing the user.",
      "10k": { "beginner": [12, 25], "intermediate": [25, 42], "advanced": [35, 60], "elite": [50, 90] },
      "5k": "x 0.85",
      "half": "x 1.2"
    }
  },

  "testWeek": {
    "layoutRule": "lower maxes >= 3 days before the TT or >= 3 days after it (R7, R7b); upper maxes on any other day",
    "defaults": {
      "3": { "Mon": ["testLower", "testUpper"], "Sat": ["timeTrial"] },
      "4": { "Mon": ["testLower"], "Wed": ["testUpper"], "Sun": ["timeTrial"] },
      "5": { "Tue": ["testLower"], "Thu": ["testUpper"], "Sun": ["timeTrial"] },
      "6": { "Wed": ["testLower"], "Thu": ["testUpper"], "Sun": ["timeTrial"] },
      "7": { "Wed": ["testLower"], "Thu": ["testUpper"], "Sun": ["timeTrial"] }
    },
    "otherRuns": "easy runs x 0.7; one sharpener 2-3 days before the TT; no long run (the TT replaces it); no threshold session within 2 days of the TT",
    "otherStrength": "non-test lifting light (RIR >= 6), as the app does now",
    "beginner": "5 km TT and 5RM tests",
    "eliteRunEmphasis": "test strength in the week after the TT (staggered) or skip strength tests in run-emphasis blocks"
  },
  "paces": {
    "model": "Daniels-Gilbert VDOT (Daniels' Running Formula)",
    "vo2Cost": "-4.60 + 0.182258*v + 0.000104*v^2  (ml/kg/min; v in m/min)",
    "fractionOfMax": "0.8 + 0.1894393*exp(-0.012778*t) + 0.2989558*exp(-0.1932605*t)  (t = race minutes)",
    "vdotFromRace": "vo2Cost(meters / t) / fractionOfMax(t)",
    "paceAtFraction": "v = (-0.182258 + sqrt(0.182258^2 + 4*0.000104*(4.60 + vdot*f))) / (2*0.000104); pace = 60000 / v (s/km)",
    "raceTime": "bisection on t such that vdotFromRace(meters, t) = vdot",
    "fractions": { "Efast": 0.73, "Eslow": 0.63, "T": 0.88, "I": 0.975 },
    "derived": {
      "M": "raceTime(vdot, 42195) / 42.195",
      "H": "raceTime(vdot, 21097.5) / 21.0975",
      "R": "I - 15 (6 s per 400 m faster than I)",
      "S": "range [T, H]",
      "G": "goal.timeSec / goal km"
    },
    "calibration": "At VDOT 51 this reproduces Daniels' Running Formula 4th ed. Table 5.2 (E 4:52-5:29, M 4:27, T 4:11, I 3:51 per km; R 86 s/400 m) to within 1 s",
    "validVdot": { "tabled": [30, 85], "acceptInput": [20, 85], "below30": "formula extrapolation: show paces marked 'estimated' and lead with effort cues" },
    "storage": "STATE.runVdot plus STATE.runVdotSource {meters, sec, date, isTimeTrial}; run10k becomes derived = raceTime(runVdot, 10000)",
    "migration": "existing STATE.run10k -> runVdot = vdotFromRace(10000, run10k)",
    "referenceTable": {
      "columns": ["vdot", "t5k", "t10k", "tHalf", "Efast", "Eslow", "M", "T", "I", "R"],
      "units": "race times in s; paces in s/km; computed with the formula above (use as unit-test fixtures)",
      "rows": [
        [30, 1841, 3829, 8477, 444, 497, 412, 384, 354, 339],
        [31, 1791, 3725, 8250, 433, 485, 401, 374, 345, 330],
        [32, 1745, 3627, 8035, 423, 474, 391, 365, 337, 322],
        [33, 1700, 3534, 7831, 413, 463, 382, 356, 328, 313],
        [34, 1658, 3445, 7637, 403, 452, 373, 348, 321, 306],
        [35, 1619, 3362, 7453, 394, 442, 364, 340, 313, 298],
        [36, 1581, 3282, 7278, 386, 433, 356, 332, 306, 291],
        [37, 1545, 3207, 7111, 377, 423, 348, 325, 300, 285],
        [38, 1510, 3135, 6951, 369, 415, 341, 318, 293, 278],
        [39, 1478, 3066, 6799, 362, 406, 333, 312, 287, 272],
        [40, 1446, 3001, 6654, 355, 398, 327, 306, 281, 266],
        [41, 1416, 2938, 6515, 348, 391, 320, 300, 276, 261],
        [42, 1388, 2878, 6382, 341, 384, 314, 294, 270, 255],
        [43, 1360, 2821, 6254, 335, 376, 308, 288, 265, 250],
        [44, 1334, 2766, 6132, 329, 370, 302, 283, 260, 245],
        [45, 1309, 2713, 6014, 323, 363, 296, 278, 256, 241],
        [46, 1284, 2663, 5901, 317, 357, 291, 273, 251, 236],
        [47, 1261, 2614, 5793, 312, 351, 286, 268, 247, 232],
        [48, 1238, 2568, 5688, 307, 345, 281, 264, 243, 228],
        [49, 1217, 2523, 5588, 302, 339, 276, 259, 239, 224],
        [50, 1196, 2480, 5491, 297, 334, 271, 255, 235, 220],
        [51, 1176, 2438, 5398, 292, 329, 267, 251, 231, 216],
        [52, 1157, 2398, 5308, 288, 324, 262, 247, 228, 213],
        [53, 1138, 2359, 5221, 283, 319, 258, 243, 224, 209],
        [54, 1120, 2322, 5137, 279, 314, 254, 240, 221, 206],
        [55, 1102, 2286, 5056, 275, 309, 250, 236, 217, 202],
        [56, 1085, 2251, 4978, 271, 305, 246, 233, 214, 199],
        [57, 1069, 2217, 4902, 267, 301, 243, 229, 211, 196],
        [58, 1053, 2184, 4828, 263, 297, 239, 226, 208, 193],
        [59, 1038, 2153, 4757, 260, 292, 236, 223, 205, 190],
        [60, 1023, 2122, 4689, 256, 289, 232, 220, 203, 188],
        [61, 1008, 2092, 4622, 253, 285, 229, 217, 200, 185],
        [62, 994, 2063, 4557, 249, 281, 226, 214, 197, 182],
        [63, 981, 2035, 4494, 246, 277, 223, 212, 195, 180],
        [64, 967, 2008, 4434, 243, 274, 220, 209, 192, 177],
        [65, 955, 1982, 4374, 240, 270, 217, 206, 190, 175],
        [66, 942, 1956, 4317, 237, 267, 214, 204, 188, 173],
        [67, 930, 1932, 4261, 234, 264, 211, 201, 185, 170],
        [68, 918, 1907, 4207, 231, 261, 209, 199, 183, 168],
        [69, 907, 1884, 4154, 229, 258, 206, 197, 181, 166],
        [70, 896, 1861, 4103, 226, 255, 204, 194, 179, 164]

      ]
    }
  },

  "strengthBlocks": {
    "newFields": {
      "pattern": "movement-pattern slot the block fills; the substitution library maps pattern -> lift",
      "fatigueTags": "role -> fatigue tags given to the day when this block is prescribed in that role",
      "tierOverrides": "per-tier replacement of rir / phases / volume / test / testType / testReps",
      "cutback": "{ setsDelta, rirDelta } applied on cutback weeks",
      "emphasisScale": "multiplier on sets by block emphasis (strength | balanced | run), min 2 sets",
      "phases[].keep": "optional; phase survives when a short block has fewer build weeks than phases (fixed distributeWeeks keeps first and last by default)",
      "hybridTempo": "true = the volume role uses a normal 2 s lowering, not slow eccentrics, when a key run falls within 48 h"
    },
    "blocks": {
      "hybridSquat": {
        "key": "hybridSquat", "label": "Hybrid Squat Strength", "type": "barbell", "pattern": "squat", "lift": "frontSquat", "name": "Front Squat", "testType": "1rm",
        "rir": { "start": 3.5, "end": 1 },
        "volume": { "sets": 3, "reps": [8, 6], "rirStart": 3, "rirEnd": 2, "style": "Controlled 2 s lowering - no slow eccentrics in run weeks" },
        "phases": [
          { "sets": 4, "reps": 6, "share": 2, "style": "Smooth reps, upright torso" },
          { "sets": 4, "reps": 4, "share": 2, "style": "Drive hard out of the bottom" },
          { "sets": 3, "reps": 3, "share": 1, "keep": true, "style": "Triples - end the set if the elbows drop" }
        ],
        "test": { "sets": 1, "reps": 1, "pct": 0.95, "style": "Build to a max single" },
        "fatigueTags": { "heavy": ["heavyLower"], "medium": ["heavyLower"], "light": ["lightLower"], "volume": ["volumeLower"], "test": ["testLowerMax"] },
        "cutback": { "setsDelta": -1, "rirDelta": 1 },
        "emphasisScale": { "strength": 1.0, "balanced": 1.0, "run": 0.6 },
        "hybridTempo": true,
        "tierOverrides": {
          "beginner": { "testType": "repMax", "testReps": 5, "rir": { "start": 3, "end": 2 },
            "phases": [ { "sets": 3, "reps": 8, "share": 1, "style": "Own the bottom position" }, { "sets": 3, "reps": 6, "share": 1, "style": "Same depth every rep" }, { "sets": 3, "reps": 5, "share": 1, "keep": true, "style": "Add load when all sets feel like 2 left" } ],
            "test": { "sets": 1, "reps": 5, "pct": 0.85, "style": "Heaviest clean set of 5 - stop with 1 rep left" } },
          "advanced": { "rir": { "start": 3, "end": 0.5 },
            "phases": [ { "sets": 4, "reps": 5, "share": 2, "style": "Fast out of the hole" }, { "sets": 5, "reps": 3, "share": 2, "style": "Heavy triples" }, { "sets": 4, "reps": 2, "share": 1, "keep": true, "style": "Doubles at the top of the block" } ] },
          "elite": { "rir": { "start": 2.5, "end": 0.5 },
            "phases": [ { "sets": 4, "reps": 4, "share": 1, "style": "Crisp fours" }, { "sets": 5, "reps": 3, "share": 2, "style": "Heavy triples, full rest" }, { "sets": 4, "reps": 2, "share": 1, "style": "Doubles" }, { "sets": 3, "reps": 1, "share": 1, "keep": true, "style": "Singles at RIR 1" } ] }
        }
      },
      "hybridHinge": {
        "key": "hybridHinge", "label": "Hybrid Hinge Strength", "type": "barbell", "pattern": "hinge", "lift": "deadlift", "name": "Deadlift", "testType": "1rm",
        "rir": { "start": 4, "end": 1 },
        "phases": [
          { "sets": 4, "reps": 5, "share": 2, "style": "Dead stop each rep" },
          { "sets": 5, "reps": 3, "share": 2, "style": "Triples, reset between reps" },
          { "sets": 3, "reps": 2, "share": 1, "keep": true, "style": "Doubles - full brace" }
        ],
        "test": { "sets": 1, "reps": 1, "pct": 0.95, "style": "Build to a max single" },
        "fatigueTags": { "heavy": ["heavyLower"], "medium": ["heavyLower"], "light": ["lightLower"], "volume": ["volumeLower"], "test": ["testLowerMax"] },
        "cutback": { "setsDelta": -1, "rirDelta": 1 },
        "emphasisScale": { "strength": 1.0, "balanced": 0.85, "run": 0.6 },
        "hybridTempo": true,
        "tierOverrides": {
          "beginner": { "testType": "repMax", "testReps": 5, "rir": { "start": 3, "end": 2 },
            "phases": [ { "sets": 3, "reps": 8, "share": 1, "style": "Hips back, flat back" }, { "sets": 3, "reps": 6, "share": 1, "style": "Same setup every rep" }, { "sets": 3, "reps": 5, "share": 1, "keep": true, "style": "Add load when all sets feel like 2 left" } ],
            "test": { "sets": 1, "reps": 5, "pct": 0.85, "style": "Heaviest clean set of 5 - stop with 1 rep left" } },
          "advanced": { "rir": { "start": 3.5, "end": 0.5 },
            "phases": [ { "sets": 4, "reps": 4, "share": 2, "style": "Dead stop" }, { "sets": 5, "reps": 2, "share": 2, "style": "Cluster doubles, 20 s between reps" }, { "sets": 3, "reps": 1, "share": 1, "keep": true, "style": "Singles" } ] },
          "elite": { "rir": { "start": 3, "end": 0.5 },
            "phases": [ { "sets": 4, "reps": 3, "share": 2, "style": "Heavy triples" }, { "sets": 5, "reps": 2, "share": 2, "style": "Doubles" }, { "sets": 3, "reps": 1, "share": 1, "keep": true, "style": "Singles" } ] }
        }
      },
      "hybridOlympicPull": {
        "key": "hybridOlympicPull", "label": "Power: Technique to Heavy Singles", "type": "barbell", "pattern": "olympicPull", "lift": "clean", "name": "Clean", "testType": "1rm",
        "phases": [
          { "sets": 5, "reps": 3, "pctStart": 0.70, "pctEnd": 0.75, "share": 2, "style": "Fast elbows, solid front rack" },
          { "sets": 6, "reps": 2, "pctStart": 0.78, "pctEnd": 0.82, "share": 2, "style": "Doubles - finish the pull" },
          { "sets": 5, "reps": 1, "pctStart": 0.88, "pctEnd": 0.90, "share": 1, "keep": true, "style": "Singles - only what you catch cleanly" }
        ],
        "test": { "sets": 1, "reps": 1, "pct": 0.95, "style": "Work up in singles to a max clean" },
        "fatigueTags": { "heavy": ["explosive"], "medium": ["explosive"], "light": ["explosiveLight"], "test": ["explosive", "testLowerMax"] },
        "cutback": { "setsDelta": -1, "pctDelta": -0.05 },
        "emphasisScale": { "strength": 1.0, "balanced": 1.0, "run": 0.8 },
        "tierOverrides": {
          "beginner": { "pattern": "lowerPower", "type": "skill", "note": "no Olympic lifts: box jumps 3 x 5 + med-ball scoop toss 3 x 5 per side; no test" },
          "elite": { "phases": [ { "sets": 5, "reps": 2, "pctStart": 0.75, "pctEnd": 0.80, "share": 2, "style": "Doubles, crisp" }, { "sets": 6, "reps": 1, "pctStart": 0.85, "pctEnd": 0.88, "share": 2, "style": "Singles" }, { "sets": 4, "reps": 1, "pctStart": 0.90, "pctEnd": 0.93, "share": 1, "keep": true, "style": "Heavy singles" } ] }
        }
      },
      "upperBlocks": {
        "note": "Reuse BLOCKS.benchPaused (pattern horizontalPush) and BLOCKS.weightedPullup (pattern verticalPull). Add fatigueTags { heavy: [heavyUpper], medium: [heavyUpper], volume: [volumeUpper], light: [], test: [testUpperMax] }, cutback { setsDelta: -1, rirDelta: 1 }, emphasisScale { strength: 1, balanced: 1, run: 0.75 }, and the same beginner override pattern (repMax 5, RIR 3 -> 2)."
      }
    }
  }
}
```

---

## Open questions for the coordinator

1. **Separate tiers for lifting and running?**
   - Strong lifter, new runner is the most common hybrid user. The spec assumes `tierStrength` and `tierRun`, with day limits from the lower of the two.
   - Who owns the strength-tier definitions: me or the strength researcher? My strength numbers in B1 and E are placeholders consistent with the app's RIR curves.
2. **Should goal distance include 5k and half now, or 10k only at first?** The engine supports all three; the half adds the H pace and longer long runs.
3. **Emphasis blocks:**
   - Alternating strength-, run- and balanced-emphasis blocks is how top hybrid athletes periodize (McIntyre, Viada). It needs UI: a per-block selector.
   - Defer it, or ship "balanced" only?
4. **Two-a-days:** the app has no notion of AM/PM bouts. The 7-day template and the elite/advanced variants need it (`bout` field). Is that in scope for the UI agent?
5. **Cross-training:** FIRST and McIntyre both rely on bike work. Should `crossTrainAerobic` be a logged session type (minutes + RPE), or remain a WOD-log note as today?
6. **Day-rearranging UX:** block or warn? I recommend block for `block` rules and warn otherwise. A strict product owner might prefer warn-only.
7. **Explosive slot for beginners:** I've used jumps and med-ball (`lowerPower`) instead of cleans. The substitution-library owner should confirm the slot name.
