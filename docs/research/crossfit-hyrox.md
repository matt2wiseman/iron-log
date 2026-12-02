# CrossFit & Hyrox: research and program spec

Iron Log program rebuild, functional-fitness research (CrossFit and Hyrox). Written 2026-12-02.

**Confidence tags.** Every claim carries one of three tags:
- **[Certain]**: an official rulebook, a peer-reviewed paper, or the app's own code.
- **[Likely]**: several consistent secondary sources, or a primary source I saw only through search extracts.
- **[Guessing]**: my coaching judgement, or a design choice made to fit the app.

**How the research was done.**
- Fetching pages directly from hyrox.com and redbull.com was blocked in this session.
- Hyrox standards come from search extracts of the official 2026/27 rulebook PDFs at maintain.hyrox.com.
- Peer-reviewed papers came from PubMed. Each one is cited by DOI.
- Some athlete and coach details exist only in interviews and are tagged [Likely].

**Product decisions already made (from the coordinator).**
- CrossFit defaults to full programming with metcons, under the key `crossfit`. The class supplement is the alternative, under the key `crossfitClass`.
- Hyrox defaults to the Open division, and any division can be selected.
- A Hyrox race date is optional. Setting one switches the block to race-peaked, which adds a taper.

---

## Summary of what changes

1. **Hyrox is a running race with stations.** Running is about half of race time at every level.
   - Running made up ~50% of race time, and most of the 13-17 min that the top 100 improved by over seven seasons came from faster running (Rappelt 2026). [Certain]
   - Running intensity is submaximal and fades across the race (Gutiérrez-Hellín 2026). [Certain]
   - The current "CrossFit / Hyrox" program has no running and no Hyrox stations. [Certain]
2. **Progression is tier-driven, not just volume-driven.** [Likely]
   - Beginners: linear load progression and a rep-max test.
   - Intermediates: a reps-in-reserve wave and a 1RM test.
   - Advanced: undulating heavy/medium/light exposures, deloads and a taper.
   - Elite: strength kept under high conditioning volume (EMOM work, high/low days), with doubles.
   - Undulating periodisation beats linear only in trained lifters (Moesgaard 2022). [Certain]
3. **Fatigue tags replace "no back-to-back leg days".** [Guessing] (design)
   - 17 tags plus 16 adjacency rules, with severity set per tier.
   - Every default template for every allowed day count, program and tier passes its own rules. I checked this with a script.
4. **Blocks of 4-12 weeks need deload, taper and race weeks.** The app has none of these today. [Certain]
   - There is also a live bug: when a block has more phases than weeks, the peak phase is never shown. Section D7 covers it. [Certain]
5. **Elite practice converges on one pattern.** [Likely]
   - CrossFit: 5-6 training days with one low day.
   - Hyrox: high/low alternation and roughly 60-90 km of running a week (Wenisch, Rončević).
   - Hard sessions are stacked on the same day, with easy days in between.

---

## A. Elite practice summary

### A1. CrossFit

#### A1.1 How the main programs structure the week

| Program | Days and sessions | What it shows | Tag |
|---|---|---|---|
| CrossFit.com mainsite | 3 days on, 1 off, using a template that rotates M / G / W (metabolic, gymnastics, weightlifting). Glassman 2003 admitted it does not fit a 5-on/2-off working week. | The original template: single-modality days, then couplets, then triplets. | [Certain] |
| HWPO (Mat Fraser) | "All HWPO tracks include 5 full training days per week, one low impact day and one full rest day." HWPO SWEAT is ~45 min a day; the 60-minute tracks are condensed versions of the flagship. The competitor-level track is reported at 3-4 h a day, 6 days a week. | The 5 + 1 low + 1 rest pattern, used here for the advanced 6-day template. | [Likely] (help center via search; 3-4 h from Men's Fitness) |
| Mayhem (Rich Froning) | 10 tracks: Compete, Burgener Strength, Aerobic Capacity, Masters, Mayhem 60/30, Scaled and others. Compete is listed at 6 training days with two sessions on some days. Burgener Strength runs 1.5-2.5 h, Aerobic Capacity 1 h, "What's Rich Doing" 2-4 h. | One weekly skeleton scaled by track: 30, 60 or scaled for classes, doubles for competitors. | [Likely] |
| CompTrain (Ben Bergeron; Cole Sager now leads coaching) | Bergeron's "three-headed monster": strength, skill and conditioning. One weekly template adapted per athlete. | Every week trains all three qualities. | [Likely] |
| PRVN (Shane Orr, Tia-Clair Toomey) | PRVN60: 5 training days plus a rest day on Thursday. Masters: 6 days, "similar to PRVN Compete". | A mid-week rest day. | [Likely] |
| Invictus Competition (CJ Martin) | 6 days a week, 60-90 min. Each day runs one or two strength progressions, then conditioning, then accessories. Cycles follow the season: more conditioning before the Open, more weightlifting and strength afterwards. | Strength cycles live inside conditioning weeks and always come first in the session. | [Likely] |
| Training Think Tank (Max El-Hag) | TTT Compete runs 5 days a week. The affiliate track runs in cycles that "rarely exceed eight weeks". | Blocks of 8 weeks or less. | [Likely] |
| Brute | Quarterfinal-level: one session a day, 5 days a week, at least 90 min. Semifinal-level (Brute Pro): two sessions a day, 5 days a week, ~5 h a day. | Competitor tiers differ by sessions per day, not by days per week. | [Likely] |
| Games athletes | Medeiros: three runs a week (zone 2 up to track intervals) and three 2-hour strength sessions, down from four. Toomey has filmed 13-hour training days. | Elites program strength as separate sessions within conditioning-heavy weeks. | [Likely] |

**What I could not get.** No source gave a full published Games-athlete week with every session, and none described the internal structure of TTT, PRVN Compete or CompTrain. The table reflects what each program states publicly. [Certain]

#### A1.2 Strength inside conditioning-heavy weeks
- Competitive programs put the strength progression first in the session and run conditioning afterwards (Invictus). [Likely]
- Lifting first is also what the evidence supports. Resistance-then-endurance order improved lower-body dynamic strength by about 7% compared with the reverse order (Eddens 2018, [DOI](https://doi.org/10.1007/s40279-017-0784-1)). [Certain]
- Concurrent training does not blunt maximal strength or muscle growth, but it does blunt explosive strength when both are done in the same session. Separating them by 3 h or more removes that effect (Schumann 2022, [DOI](https://doi.org/10.1007/s40279-021-01587-7)). [Certain]
- Running interferes with strength more than cycling does (Wilson 2012, [DOI](https://doi.org/10.1519/JSC.0b013e31823a3e2d)). [Certain]
- Strength cycles run 4-8 weeks inside longer seasons. Examples are TTT (8 weeks or less) and The Training Plan (4-week blocks inside 12-week cycles). [Likely]

#### A1.3 Gymnastics skill progressions
- CrossFit's own guidance is to master the strict pull-up before learning to kip. Coaches often use 3 strict pull-ups as the entry bar. [Likely]
- For butterfly chest-to-bar, the usual coaching bar is 10 strict pull-ups and 15 kipping chest-to-bar. [Guessing] (single coaching source)
- Bar muscle-up prerequisites from the CrossFit Open training plan: 3-5 strict chest-to-bar, 3-5 strict ring dips, and a 10 s straight-bar support. [Likely]
- Ring muscle-up: a strict chest-to-ring pull-up holding a false grip. CrossFit describes these numbers as guidelines, not hard prerequisites. [Likely]
- The spec turns these prerequisites into skill blocks with `graduate` rules. Section B and the `skillBlocks` key in the JSON have them. [Guessing] (design)

#### A1.4 How energy systems are distributed
- CrossFit's coaching material aims to "develop all three primary energy pathways" and treats Zone 2 as "a small part of our daily programming". [Likely]
- One coach estimates that conditioning-biased elites still do about an hour of Zone 2 a day in season, while class athletes get it mostly in warm-ups. [Guessing] (single coach)
- What predicts CrossFit performance (research):
  - Lower-body power (jump) and VO2max together explained 81% of the variance in Open 2019 performance (Martínez-Gómez 2020, [DOI](https://doi.org/10.3390/ijerph17103699)). [Certain]
  - Whole-body strength (the CrossFit Total) predicted Grace (R²=0.77) and Fran (R²=0.42) (Butcher 2015, [DOI](https://doi.org/10.2147/OAJSM.S88265)). [Certain]
  - No single parameter predicts performance across all workouts (Meier 2023 systematic review, [DOI](https://doi.org/10.3390/sports11060112)). [Certain]
- Recovery and injury (research):
  - Recovery after a CrossFit challenge takes 48-72 h (Martinho 2024 scoping review, [DOI](https://doi.org/10.1186/s13102-024-00986-3)). [Likely] (review-level)
  - The most injured areas are the shoulder (26%), spine (24%) and knee (18%) (Rodríguez 2022, [DOI](https://doi.org/10.1080/00913847.2020.1864675)). This is why gymnastics volume and heavy hinging get adjacency rules. [Certain]
- **What this means for the program.** Each week should include:
  - one short, glycolytic piece (under 8 min)
  - one or two medium pieces (8-15 min)
  - one long piece at a pace that could be held for 20-40 min
  - one threshold interval session on a machine
  - Zone 2 work at the elite tier

  This weekly mix is [Guessing], built from the sources above.

#### A1.5 Scaling: class members vs competitors
- **Same weekly skeleton, more volume per day.** The pattern is the same across programs: [Likely]
  - Mayhem: 30/60/scaled tracks vs Compete.
  - HWPO: SWEAT at 45 min vs the 60-minute and competitor tracks.
  - Brute: one session a day at Quarterfinal level vs two at Semifinal level.
  - TTT: Affiliate vs Compete.
- **Class versions:**
  - fit into 45-60 minutes
  - keep one strength or skill piece plus one metcon
  - scale movements (ring rows, banded pull-ups, single-unders) and loads

  [Likely]
- **Competitor versions add:**
  - a second session (aerobic, gymnastics or accessory)
  - heavier RX+ loads
  - competition-simulation days

  [Likely]

### A2. Hyrox

#### A2.1 Race format and standards (2026/27 rulebooks; loads unchanged from 2025/26)
The race is 8 × 1 km runs, each followed by one station in a fixed order. [Certain]

| # | Station | Distance / reps | Women (Open) | Men (Open) = Women Pro | Men Pro | Tag |
|---|---|---|---|---|---|---|
| 1 | SkiErg | 1000 m | n/a | n/a | n/a | [Certain] |
| 2 | Sled Push (load includes the sled) | 50 m = 4 × 12.5 m | 102 kg | 152 kg | 202 kg | [Certain] |
| 3 | Sled Pull (load includes the sled) | 50 m = 4 × 12.5 m | 78 kg | 103 kg | 153 kg | [Certain] |
| 4 | Burpee Broad Jumps | 80 m | n/a | n/a | n/a | [Certain] |
| 5 | Row | 1000 m | n/a | n/a | n/a | [Certain] |
| 6 | Farmers Carry (2 kettlebells) | 200 m | 2 × 16 kg | 2 × 24 kg | 2 × 32 kg | [Certain] |
| 7 | Sandbag Lunges | 100 m | 10 kg | 20 kg | 30 kg | [Certain] |
| 8 | Wall Balls | 100 reps | 4 kg, 2.70 m target | 6 kg; target 3.00 m for men, 2.70 m for Women Pro | 9 kg, 3.00 m | [Certain] |

**How divisions map to load sets:**
- Doubles Women uses the Women Open loads. Doubles Men and Doubles Mixed use the Men Open loads. Pro Doubles use the matching Pro loads. The 26/27 Doubles rulebook groups the "Pro (women) / Men / Mixed" loads together. [Certain]
- In mixed doubles, the wall-ball target follows the thrower's sex. [Likely]
- Relay teams have 4 athletes. Each runs 2 × 1 km and does the matching 2 stations; the order is fixed and the team chooses who does what. Women use the Women Open loads and men the Men Open loads. [Likely]
- A mixed relay team is 2 women and 2 men, each on their own sex's loads. [Likely] (inferred from per-athlete rules)

**Conflicts in the sources:**
- hyrox.com's marketing page describes the sleds as "2 × 25 m". The rulebook says 4 × 12.5 m, and the rulebook governs. [Certain]
- Some third-party guides say the Open women's wall balls were cut to 75 reps. The 26/27 rulebooks say 100 for every division. [Likely]

**New rules for 2026/27** (reported, not loads): skipping a station is a disqualification, chalk carried between stations is a 2-minute penalty, and sandbag drops are penalised. [Likely]

**Roxzone:**
- The Roxzone is the competition area. Results list a separate "Roxzone Time" for transitions between runs and stations, and it counts toward the finish time. [Likely]
- A lab study measured runs 1-8 plus the Roxzone at 8.70 km in total, so the transitions add roughly 0.7 km of running or walking (Gutiérrez-Hellín 2026). [Certain]

#### A2.2 Split times: elite vs age group

| Measure | Elite | Age group / Open | Tag |
|---|---|---|---|
| Finish time | Elite median finish in 2024/25: men 57:17, women 63:22, with the spread under 5% (Rappelt 2026, [DOI](https://doi.org/10.3389/fphys.2026.1847569)) | Open averages: men ~1:30-1:35, women ~1:38-1:50 (datasets disagree). HYROX's own FAQ gives ~1:30 for all finishers. | [Certain] elite / [Likely] Open |
| World records (reported) | Men Pro 51:59 (Rončević, Warsaw, April 2026); Women Pro 54:25 (Wietrzyk, Warsaw, April 2026). Sources conflict on older marks. | n/a | [Likely] |
| Run splits | Top Pro men average ~3:18/km. In a lab study of Pro men (mean finish 69:58), run 1 averaged 16.1 km/h (3:43/km) and run 8 13.6 km/h (4:25/km), about 84% of VT2 speed overall (Gutiérrez-Hellín 2026, [DOI](https://doi.org/10.1123/ijspp.2026-0098)) | Running ≈ 50-55% of finish time | [Certain] study / [Likely] other |
| SkiErg 1000 m | ~3:45 | Smallest elite-vs-average gap of any station | [Likely] |
| Sled Push 50 m | ~2:24 (Pro load) | Average ~2:43 (mixed divisions). Recreational Open simulation: 2:08 (Brandt 2025) | [Likely] / [Certain] |
| Sled Pull 50 m | ~3:20 (Pro load) | Average ~4:53; the largest gap of any station (~3 min) | [Likely] |
| Burpee Broad Jumps | ~2:36 | n/a | [Likely] |
| Row 1000 m | ~3:52 | Average ~4:49 | [Likely] |
| Farmers 200 m | ~1:19 | n/a | [Likely] |
| Sandbag Lunges | ~2:55 | n/a | [Likely] |
| Wall Balls 100 | ~3:55 | Average ~5:59, the slowest station. Heart rate, lactate and RPE all peak here (Brandt 2025) | [Likely] / [Certain] |
| Roxzone total | ~4:30 | ~7-8 min | [Likely] |

Elite station figures come from HyroxDataLab's top Pro finishers at the Stockholm World Championships 2026, so they are not world-record splits. [Likely]

#### A2.3 How elite athletes train

| Athlete | Volume and structure | Tag |
|---|---|---|
| Tim Wenisch (2025 world champion) | ~18-20 h a week and ~13 sessions: doubles Monday to Saturday, then a long run or ride on Sunday. Days alternate high and low; a high day pairs leg strength with a threshold run on heavy legs. Running capped at ~90 km a week (most weeks 65-80 km) plus up to ~40 km a week on ergs. | [Likely] |
| Alexander Rončević | 20-25 h a week, twice a day. Running ~50-70 km a week, with a long run of ~25 km or 2 h; earlier coaching had him at 80-90 km. His coach Tiago Lousa: "if you want to add two hours of training a week, you need to add eight hours of recovery". | [Likely] |
| Hunter McIntyre | Describes the sport as a 60:40 test of endurance and strength. His published week pairs strength with easy runs, has a hard run and an easy run on the same day, and includes long rides of 2-3.5 h. | [Likely] |
| Lauren Weeks | More than 20 h a week with very few days off. Almost all her running is easy (Zone 1-2); threshold was added later. Uses CrossFit-style general physical preparation. Her advice for everyone else: three runs a week (intervals, a long Zone 2 run, a compromised run). | [Likely] |
| Megan Jacoby | Runs 6 days a week. Lifts 4 times a week (heavy and dynamic upper, heavy and dynamic lower). Adds 1-2 CrossFit workouts and one Hyrox simulation a week, takes no rest days, and swaps runs for erg work on off days. | [Likely] |
| "Alexander Rød" | I found no Hyrox athlete by this name. The brief probably means Alexander Rončević (above). Ask the product owner to confirm. | [Likely] |

**Official programming:**
- HYROX 365 is Hyrox's training, coaching and education arm. It delivers programming through affiliated HYROX Training Clubs, which have their own gym tools. [Likely]
- **ROXFIT is not official.** Its App Store listing says it is independent and not affiliated with HYROX. The brief listed it as official, so treat it as a third-party app. [Likely]

**Research:**
- In a recreational Open simulation (86.5 min), faster finishes correlated with higher VO2max, more endurance training volume and lower body fat. The authors rate strength demands as "moderate to low" (Brandt 2025, [DOI](https://doi.org/10.3389/fphys.2025.1519240)). [Certain]
- Stations decided by strength reshuffle the rankings more among slower athletes (Rappelt 2026). So strength matters more for beginners than for elites. [Certain]
- Injuries are mostly overuse and lower-limb, with the knee most often injured. That supports capping running intensity on adjacent days (Chittenden 2026, [DOI](https://doi.org/10.3389/fspor.2026.1937574)). [Certain]
- Normative percentiles for every Hyrox segment are published (Fernández-Navarrete 2026, [DOI](https://doi.org/10.23736/S0022-4707.26.17926-2)). They are a good future source for tier thresholds. [Certain]

#### A2.4 What to program for Hyrox

**Weekly running volume by tier** (the JSON key `hyrox.weeklyRunKm`):

| Tier | km a week | Basis | Tag |
|---|---|---|---|
| Beginner | 15 → 25 | Coached beginner plans start ~20 km and peak at 30-35 km. I start lower for true novices. | [Likely] |
| Intermediate | 25 → 40 | A coached intermediate plan averages ~35 km and peaks at 40+. | [Likely] |
| Advanced | 40 → 60 | Pros report 50-70 km. | [Likely] |
| Elite | 60 → 90 | Wenisch 65-90 km, Rončević 50-70 km. | [Likely] |

Weekly increases are capped at 10%. [Guessing] (common coaching rule)

**Compromised running:**
- Runs at race pace alternated with stations, with short transitions. [Likely]
- Every coaching source recommends it at least once a week in a race build. [Likely]
- Each tier progresses:
  - from short runs (400-500 m) at reduced sled loads
  - to 1 km at race pace with full-volume stations
  - to half-simulations

  [Guessing] (progression design)

**Station-specific strength:**
- Beginners and intermediates gain most from it (Rappelt 2026). [Certain]
- Two strength sessions a week:
  - squat or lunge plus sleds
  - hinge or pull plus carries and wall balls

  [Likely]
- Elites keep 2-4 sessions a week (Jacoby lifts 4 times). [Likely]
- Sled loads progress from about 60% of race load (beginner) to 130-140% (elite overload). [Guessing]

**Threshold work:**
- Coaches treat threshold as the key quality for Hyrox. [Likely]
- Pro men raced at ~84% of VT2 speed, so threshold work sets the ceiling for race pace. [Certain]
- Planned threshold time per session: 12-24 min (beginner) up to 40-60 min (elite). [Guessing]

**Taper:**
- The best general taper is 2 weeks, with volume cut exponentially by 41-60% while intensity and frequency stay the same (Bosquet 2007 meta-analysis, [DOI](https://doi.org/10.1249/mss.0b013e31806010e0)). [Certain]
- Hyrox coaches use 1-3 weeks, and do the hardest session (a simulation or a hard compromised run) at least a week before the race. [Likely]
- The spec gives a 1-week taper (beginner), 2 weeks (intermediate and advanced), and 2-3 weeks (elite, in blocks of 10 weeks or more). Each count includes race week.

**Should Hyrox peak to a race date?**
- Yes, when one is set. Hyrox is a single fixed-format race done a few times a year, and tapering is well supported. [Likely]
- Without a date, run rolling blocks that end in a test week: a 5 km time trial plus a half or full simulation. [Guessing]
- When the race is more than 12 weeks away, run standard blocks until it is 12 weeks or less away, then start a race-peaked block whose length is the number of weeks left. [Guessing]

---

## B. Per tier and per program

### B0. Tiers change how training progresses, not just how much

| | Beginner | Intermediate | Advanced | Elite / Pro |
|---|---|---|---|---|
| Strength model | Linear: add 5 kg (lower) or 2.5 kg (upper) a week while all reps stay at 2+ reps in reserve; drop 10% after two misses. Upper body uses double progression (6-8 reps). Uses the existing `loadMode:"progression"`. | Reps-in-reserve wave: phases plus an `rir` curve from 4 to 1-0.5, one heavy and one light/volume exposure a week. This is the current BLOCKS model. | Undulating: heavy, medium and light roles over 2-3 exposures a week, RIR 3 → 0.5, deloads every 3-4 weeks, a taper week before tests. | Concurrent: RIR 2 → 0, heavy EMOM work (triples → doubles → singles plus a back-off set), a strength-endurance "volume" role, lower set counts in simulation weeks. |
| Conditioning model | Duration first: add time before pace; RPE cap of 7-8; scaled loads. | More time at threshold: 25 → 40 min per session; rotate time domains. | Block emphasis: aerobic/threshold, then race-pace or overload, then race-specific work and simulations. | High volume, high/low days, doubles, threshold-dominant, weekly simulation in season. |
| Skill model | Prerequisites (strict strength, positions) | Efficient cycling (kipping, double-unders) | High skill under fatigue (muscle-ups, handstand walks) | Volume under fatigue |
| Test style | 3RM/5RM; scaled benchmark; half simulation | 1RM; near-RX benchmark; half or full simulation | 1RM; RX benchmark for time; full simulation | 1RM where needed; competition simulation; race |
| Max loading weeks in a row | 6 | 4 | 4 | 3 |
| Default block length | 6 wks | 8 wks | 8 wks | 10 wks |

Tag for the whole table: [Guessing] (design), anchored in Moesgaard 2022 (undulation helps trained but not untrained lifters, [DOI](https://doi.org/10.1007/s40279-021-01636-1)) [Certain], and the deload consensus (Bell 2023, [DOI](https://doi.org/10.1186/s40798-023-00633-0)). The consensus defines deloading but gives no fixed frequency, so the frequencies above are my choice. [Certain]

**Entry criteria** for each tier are in the JSON under `tiers.*.entry`. Example: a CrossFit beginner has fewer than 3 strict pull-ups; a Hyrox beginner has no race or finishes slower than ~1:45. [Guessing]

### B1. How a 4-12 week block runs (both sports)

**Week codes:**
- **L**: loading week
- **D**: deload (sets × 0.6, reps in reserve +3 or %1RM × 0.88, conditioning volume × 0.6, no glycolytic work or simulations)
- **P**: taper (sets × 0.6, then × 0.45 in a second taper week; intensity unchanged)
- **T**: test week
- **R**: race week (about 40% of normal volume, nothing hard in the last 48 h)

**Placement algorithm** (JSON `lightWeekAlgorithm`):
1. Each tier caps loading weeks in a row: beginner 6, intermediate 4, advanced 4, elite 3.
2. The test week counts as light. So a block with no deload may run one loading week longer than the cap, straight into the test.
3. Advanced and elite get a taper week before a standard test when the block is 8 weeks or longer.
4. A race-peaked Hyrox block gets taper weeks by tier: beginner 0 (race week is the taper), intermediate and advanced 1, elite 1 (2 when the block is 10 weeks or longer).

[Guessing] (design), consistent with Bosquet 2007 and common 3:1 / 4:1 loading. [Likely]

**Standard blocks (end in a test week):**

| Weeks | Beginner | Intermediate | Advanced | Elite |
|---|---|---|---|---|
| 4 | LLLT | LLLT | LLLT | LLLT |
| 5 | LLLLT | LLLLT | LLLLT | LLLLT |
| 6 | LLLLLT | LLLLLT | LLLLLT | LLDLLT |
| 7 | LLLLLLT | LLLDLLT | LLLDLLT | LLLDLLT |
| 8 | LLLLLLLT | LLLDLLLT | LLLDLLPT | LLLDLLPT |
| 9 | LLLLDLLLT | LLLLDLLLT | LLLDLLLPT | LLLDLLLPT |
| 10 | LLLLDLLLLT | LLLLDLLLLT | LLLLDLLLPT | LLDLLDLLPT |
| 11 | LLLLLDLLLLT | LLLDLLLDLLT | LLLLDLLLLPT | LLLDLLDLLPT |
| 12 | LLLLLDLLLLLT | LLLDLLLDLLLT | LLLDLLLDLLPT | LLLDLLLDLLPT |

**Race-peaked Hyrox blocks (only when a race date is set):**

| Weeks | Beginner | Intermediate | Advanced | Elite |
|---|---|---|---|---|
| 4 | LLLR | LLPR | LLPR | LLPR |
| 5 | LLLLR | LLLPR | LLLPR | LLLPR |
| 6 | LLLLLR | LLLLPR | LLLLPR | LLDLPR |
| 7 | LLLLLLR | LLDLLPR | LLDLLPR | LLDLLPR |
| 8 | LLLLLLLR | LLLDLLPR | LLLDLLPR | LLLDLLPR |
| 9 | LLLLDLLLR | LLLDLLLPR | LLLDLLLPR | LLLDLLLPR |
| 10 | LLLLDLLLLR | LLLLDLLLPR | LLLLDLLLPR | LLLDLLLPPR |
| 11 | LLLLLDLLLLR | LLLLDLLLLPR | LLLLDLLLLPR | LLDLLDLLPPR |
| 12 | LLLLLDLLLLLR | LLLDLLLDLLPR | LLLDLLLDLLPR | LLLDLLDLLPPR |

**Changes to `generateWeeks` and `generateSkillWeeks`** (index.html lines 221 and 252). All [Guessing] (implementation design):
1. Look up the plan string. Count the L weeks.
2. If a block has more phases than L weeks, drop phases by the new `priority` field (highest number first) until they fit. Then call `distributeWeeks(phases, Lcount)`.
   - For skill, run and conditioning stages, sample evenly instead, always keeping the first and last stage.
   - This fixes the bug in D7.
3. Run the reps-in-reserve curve's `t` over L weeks only.
4. A D week copies the previous L row:
   - sets = max(2, round(sets × 0.6))
   - RIR + 3, or pct × 0.88 for blocks without an RIR curve
   - Skill and conditioning stages repeat the previous stage at half volume, or use the template's `deload` text.
5. A P week copies the last L row with sets × 0.6 (× 0.45 for a second P week) and the same RIR. Conditioning uses the template's `taper` text.
6. T works as it does today. R uses `hyxRaceWeek`.
7. Set `MIN_BLOCK_WEEKS = 4` and `MAX_BLOCK_WEEKS = 12` (line 582). `cyclePosition` should return the week type, so the UI can label deload and taper weeks.

### B2. CrossFit: full programming (default, key `crossfit`)

**Weekly structure.** Sessions are listed in order; Section C has the day-by-day templates.

| Tier | Recommended week | Session length | Tag |
|---|---|---|---|
| Beginner | 3 days (Mon/Wed/Fri): Squat + sprint metcon; Press + gymnastics EMOM; Hinge + long chipper. All metcons scaled and capped at RPE 7-8. | ~60 min | [Guessing] |
| Intermediate | 5 days on a 3-on, 1-off, 2-on, 1-off pattern: Squat + sprint; Engine intervals; Olympic + medium metcon; (off); Press + gymnastics; Hinge + long. | 60-75 min | [Guessing], modelled on CrossFit's 3/1 and HWPO's 5 days [Likely] |
| Advanced | 6 days, Thursday a low aerobic day (the HWPO pattern). Saturday alternates Hinge + long and Competition day. | 75-120 min | [Guessing] |
| Elite | 6-7 days plus 4-5 PM sessions (Zone 2, threshold, gymnastics, accessories). Sunday is recovery. | 3-5 h a day | [Likely], from Brute SF, Mayhem Compete and HWPO |

**Strength progression.** Program slots `squat`, `hinge`, `press`, `pull`, `oly1` and `oly2` map to blocks by tier (JSON `programs.crossfitSupplement.liftsByTier`, shared with full mode):
- **Beginner:**
  - `backSquatLinear`, `deadliftLinear`, `strictPressDouble`
  - pulling through the skill block `pullupStrict`
  - olympic lifts through `olyTechniqueBeginner` (PVC up to light power cleans)
- **Intermediate:**
  - squat rotates `frontSquatPause` ↔ `backSquatWave`; press rotates `strictPressVolume` ↔ `pushPressJerk`
  - `deadliftCluster`
  - `oly1` rotates `cleanTechnical` ↔ `snatchTechnical`
  - `weightedPullup` once the user has 5 strict pull-ups
  - squat appears twice a week: heavy on Monday, light on Olympic day
- **Advanced:** the same rotations with heavy, medium and light roles, plus `cleanJerkHeavy` and `snatchHeavy`.
- **Elite:** `squatConcurrent` (EMOM work, strength-endurance volume role); deadlift as maintenance only.

[Guessing] (design); exercise choice follows the CrossFit Total and Olympic-lift findings (Butcher 2015; Martínez-Gómez 2020). [Certain]

**Conditioning progression** (templates are in the JSON `conditioningTemplates`):

| Tier | Short (glycolytic) | Medium | Long | Engine | Zone 2 |
|---|---|---|---|---|---|
| Beginner | `cfSprintCouplet` 15-12-9, 8 min cap, sets of 5 or fewer, 1×/week | `cfMediumTriplet` 10 min at RPE 7 | `cfLongChipper` 3 rounds | `cfEngineIntervals` 4×3 min → 5×4 min | n/a |
| Intermediate | 21-15-9, 8 min cap, 1×/week | 12 min at RPE 8 | 4 rounds | 5×4 min → 5×6 min | `cfZone2Long` on the 6th day only |
| Advanced | 21-15-9, 6 min cap | 14 min | 5 rounds | 6×4 min → 3×12 min | 50-75 min on the low day |
| Elite | 5 min cap, unbroken, RX+ | 15 min, competition pace | 5 rounds, heavier | 8×4 min → 4×12 min (PM) | 60-90 min PM, 2-3×/week |

- Weekly glycolytic caps: 2 / 3 / 4 / 6 sessions for beginner / intermediate / advanced / elite.
- Metcons rotate movements rather than progress within a block. Engine and Zone 2 work progress by stage.
- [Guessing] (design), matching CrossFit's "all three pathways" [Likely] and 48-72 h recovery [Likely].

**Test week (T).** Map tests to the first three sessions of the user's layout:
1. Lower lifts (rep-max for beginners, 1RM for everyone else) plus a "lower" benchmark (Grace, Isabel or Diane), rotating.
2. Upper lifts plus max-unbroken skill tests.
3. An engine benchmark (Fran, Helen, Karen, Jackie, Annie, Cindy or Nancy), alternating with an engine test (2000 m row or 5 km run) block to block.

Other sessions in the test week run at deload volume. The JSON `crossfitBenchmarks` key lists the benchmarks. Benchmark definitions are [Certain]; the rotation rule is [Guessing].

**Block length:**
- 4-12 weeks, using the tables in B1.
- Default 8 weeks for intermediate and advanced, so they get one deload.
- Optionally peak to the CrossFit Open (late winter) for advanced and elite. Out of scope for now. [Guessing]

### B3. CrossFit: class supplement (alternative, key `crossfitClass`)

**Who it is for.** People doing 3-5 class WODs a week who want strength and skill on top. [Guessing]

**Weekly structure:**
- 2-5 supplement sessions of 35-45 min, ideally done before class or on a non-class day.
- A strength-before-conditioning order protects strength (Eddens 2018). [Certain]
- Recommended counts: 2 (beginner), 3 (intermediate), 4 (advanced and elite). Elites should normally be on full mode. [Guessing]

**Strength and skill progression.** Same block and skill mapping by tier as B2. There are no metcons; the only conditioning is Zone 2 in `cfsSkill`. [Guessing]

**Adjusting to the class WOD.** This is new and builds on the existing WOD parser.
1. After `api/parse-wod.js` returns movements, tag the WOD with fatigue tags using `wodAwareDowngrade.movementToTag`.
2. Count a movement only if the WOD has 30 or more reps of it, or a written load of 60% of the user's 1RM or more.
3. If the WOD shares a heavy region with today's supplement, the supplement's heavy role drops to medium. If the WOD is also long and glycolytic, it drops to light.

[Guessing] (design)

**Test week.** Lift tests and skill tests only. Benchmarks come from the class itself, logged in the WOD section. [Guessing]

### B4. Hyrox (key `hyrox`; Open division by default; race date optional)

**Weekly structure** (Section C has the day-by-day templates):

| Tier | Recommended week | Run km/week | Tag |
|---|---|---|---|
| Beginner | 3 days: Lower strength + sleds (Mon); Threshold run (Wed); Compromised circuit (Sat). Matches Lousa's "one endurance, one strength/technique, one Hyrox circuit". | 15 → 25 | [Likely] (structure) / [Guessing] (numbers) |
| Intermediate | 4 days: Strength A + sleds; Threshold; Strength B + compromised; Long run. Covers Weeks's interval + long + compromised. | 25 → 40 | [Guessing] |
| Advanced | 5 days: Strength A, Threshold, Strength B, Compromised (a simulation in sim weeks), Long run. The 6-day version adds an easy run with an erg PM session, and an intervals AM + Strength B PM day. | 40 → 60 | [Guessing] |
| Elite | 7 days, high/low with doubles (Wenisch model). Mon: threshold AM + strength A PM. Tue: easy run + erg. Wed: intervals + strength B. Thu: easy + recovery. Fri: compromised or simulation + erg flush. Sat: easy + strides. Sun: long run. | 60 → 90, plus 20-40 km erg | [Likely] (pattern) / [Guessing] (layout) |

**Strength progression:**
- `hyroxSquat` (front squat) and `hyroxHinge` (deadlift), tested as 5RMs, not 1RMs. Hyrox strength demands are moderate (Brandt 2025). [Likely]
- Beginners progress linearly. Intermediates use RIR 4 → 1.5, advanced RIR 3 → 1. Elites maintain, cutting sets by a quarter in simulation weeks. [Guessing]
- Station blocks (`hyxSledPush`, `hyxSledPull`, `hyxWallBalls`, `hyxFarmers`) progress load as a % of the user's division standard, via the `{L:sledPush@110%}` token. [Guessing]

**Conditioning progression:**
- Each running template has tier stages:
  - `hyxThreshold`: beginner 3×4 min → 2×12 min; elite 10×1 km → 4×4 km
  - `hyxIntervals`: race pace `{R}`, moving towards interval pace `{I}`
  - `hyxLongRun`
  - `hyxEasyRun`
  - `hyxCompromised`
  - `hyxErgThreshold`
- A new pace token `{R}` (Hyrox run pace) = goal time × 0.52 / 8 when the user has set a goal, otherwise threshold pace × 1.10. This comes from Pro men running at ~84% of VT2 speed including the Roxzone (~90% on the runs alone) and running being ~50% of race time. [Likely] (derived)

**Test week (T), when no race date is set:**
- Every tier does a 5 km time trial. It updates paces through the existing `tenKEquivalent` function (Riegel).
- Beginner and intermediate also do a half simulation (stations 5-8 need no sled).
- Advanced do a full simulation, unless a race is 3 weeks away or less.
- Elite do a full simulation or two half simulations.
- Lift tests are 5RMs.
- All [Guessing], consistent with the coaching sources. [Likely]

**Race week (R):**
- Day 1: 30 min easy plus 4 × 1 min at race pace.
- Day 3: 20 min easy, strides, 20 wall balls and 2 sled lengths at race load.
- Day before: rest.

[Likely] (taper sources)

---

## C. Days per week

### C1. Minimum and maximum days by program and tier

| Program | Beginner | Intermediate | Advanced | Elite | Recommended |
|---|---|---|---|---|---|
| CrossFit full (`crossfit`) | 2-4 | 3-5 | 4-6 | 5-7 (with doubles) | 3 / 5 / 6 / 6 |
| CrossFit class supplement (`crossfitClass`); counts supplement sessions only | 2-3 | 2-4 | 3-5 | 3-5 | 2 / 3 / 4 / 4 |
| Hyrox (`hyrox`) | 2-4 | 3-5 | 4-6 | 5-7 (with doubles) | 3 / 4 / 5 / 7 |

**Reasoning:**
- **Beginner maximum of 4, never 5.** A hard CrossFit session needs 48-72 h of recovery. Three non-consecutive days follows CrossFit's own 3-on/1-off logic. [Likely]
- **Beginner minimum of 2.** Two full-body days is the smallest week that still covers strength, skill and conditioning. A Hyrox finish needs about three well-structured sessions a week, ideally for 15-16 weeks (Lousa), so 2 days is a floor, not a recommendation. [Likely]
- **Intermediate CrossFit maximum of 5.** Above 5 days the template needs a low day, which only advanced athletes get. Intermediate Hyrox also stops at 5 days, holding one rest day. [Guessing]
- **Advanced maximum of 6.** HWPO's 5 full days plus 1 low-impact day; Mayhem Compete's 6 days. [Likely]
- **Elite up to 7 with doubles.** Jacoby takes no rest days; Wenisch's Sunday is a low-intensity long session; Brute Semifinal trains twice a day. A 7-day week must contain a recovery day (rule G3). [Likely]
- **Class supplement.** Class WODs sit on top of the supplement, so the cap is 5 supplement sessions and supplement days must not exceed class days + 1. [Guessing]

### C2. Default template for every allowed day count

Day names are only the default layout; the user can move sessions (C5). Each "+ PM" part applies to advanced and elite only. All [Guessing] (design). Every row passes the C4 rules for every tier allowed to use it; I checked this with a validation script.

**CrossFit full (`crossfit`):**

| Days | Mon | Tue | Wed | Thu | Fri | Sat | Sun |
|---|---|---|---|---|---|---|---|
| 2 | Full A: Squat + Press + medium metcon | | | Full B: Olympic + Hinge + long metcon | | | |
| 3 | Squat + Sprint | | Press + Gymnastics EMOM | | Hinge + Long chipper | | |
| 4 | Squat + Sprint | Engine intervals | | Press + Gymnastics | | Hinge + Long | |
| 5 | Squat + Sprint | Engine | Olympic + Medium metcon | | Press + Gymnastics | Hinge + Long | |
| 6 | Squat + Sprint | Engine | Olympic + Medium | Long aerobic + skill (low day) | Press + Gymnastics | Hinge + Long, alternating with Competition day | |
| 7 (elite) | Squat + Sprint, + PM Zone 2 | Engine, + PM gymnastics | Olympic + Medium, + PM Zone 2 | Long aerobic, + PM accessories | Press + Gymnastics, + PM threshold | Hinge + Long / Competition day | Recovery |

Elite on 5 or 6 days adds PM sessions on Monday, Tuesday and Friday, and on Wednesday too at 6 days (JSON `tierAdditions`).

**CrossFit class supplement (`crossfitClass`):**

| Days | Mon | Tue | Wed | Thu | Fri |
|---|---|---|---|---|---|
| 2 | Squat + Press | | | Olympic + Hinge | |
| 3 | Squat | | Hinge | | Olympic + Press |
| 4 | Squat | Press | | Olympic | Hinge |
| 5 | Squat | Press | Hinge | Skill + easy engine | Olympic |

**Hyrox (`hyrox`):**

| Days | Mon | Tue | Wed | Thu | Fri | Sat | Sun |
|---|---|---|---|---|---|---|---|
| 2 | Strength + Stations circuit | | | Run (threshold one week, long run the next) | | | |
| 3 | Lower strength + Sleds | | Threshold run | | | Compromised | |
| 4 | Lower strength + Sleds | | Threshold | | Strength B + Compromised | | Long run |
| 5 | Lower strength + Sleds | Threshold | | Strength B + Wall balls | | Compromised / Simulation | Long run |
| 6 | Lower strength + Sleds | Threshold | Easy run + PM easy erg | Intervals + PM Strength B | | Compromised / Simulation | Long run |
| 7 (elite) | Threshold + PM Strength A | Easy run + PM easy erg | Intervals + PM Strength B | Easy run + PM recovery | Compromised / Simulation + PM erg flush | Easy run + strides + PM recovery | Long run |

Elite 5-day and 6-day versions are in the JSON (`programs.hyrox.tierVariants.elite`). They keep the high days on Mon, Wed and Fri, with doubles.

### C3. Session fatigue tags

| Tag | Hard? | Applied when | Tag |
|---|---|---|---|
| `heavyLower` | yes | Main squat or lunge at RIR ≤ 2 or ≥ 80% 1RM | [Guessing] (thresholds) |
| `heavyHinge` | yes | Deadlift, clean pull or heavy RDL at RIR ≤ 2; heavy sled-pull volume | [Guessing] |
| `heavyUpper` | no | Press, jerk, bench or weighted pull-up at RIR ≤ 2 | [Guessing] |
| `olyHeavy` | yes | Snatch or clean & jerk ≥ 80% | [Guessing] |
| `sledHeavy` | yes | ≥ 4 × 50 m of sled at or above race load | [Guessing] |
| `highImpactRun` | yes | Running faster than threshold; jump or broad-jump volume | [Guessing] |
| `thresholdRun` | yes | ≥ 15 min of work at threshold or tempo | [Guessing] |
| `compromisedRun` | yes | Race-pace runs alternated with stations; implies `highImpactRun` and `glycolytic` | [Guessing] |
| `longRun` | no | Easy run ≥ 60 min | [Guessing] |
| `glycolytic` | yes | Near-max work lasting ~1-15 min | [Guessing] |
| `gymnasticsVolume` | no | More than ~50 kipping pull-ups, toes-to-bar, muscle-ups or HSPU | [Guessing] |
| `gripVolume` | no | Heavy carries, sled rope, high-rep hanging work | [Guessing] |
| `aerobicThreshold` | no | Low-impact threshold work (bike, row, ski) or mixed-modal at a 20+ min pace | [Guessing] |
| `aerobicEasy` | no | Zone 1-2 | [Guessing] |
| `raceSim` | yes | Hyrox half or full simulation, or a CrossFit competition day; implies `highImpactRun`, `glycolytic`, `sledHeavy` and `gripVolume` | [Guessing] |
| `test` | yes | Max-strength test or benchmark, with a region of lower, upper or engine | [Guessing] |
| `recovery` | no | Mobility, light skill work, Zone 1 | [Guessing] |

A session's tags can differ by tier (`tagsByTier`). For example, beginner Olympic days are technique work and carry no `olyHeavy` tag. "Legs every day" is allowed: only the specific combinations below are restricted. [Guessing]

### C4. Adjacency rules

Rules check consecutive calendar days in the user's layout. A rest day breaks adjacency, and Sunday wraps round to Monday. "block" means the layout cannot be saved; "warn" means a warning is shown; "–" means the rule does not apply to that tier.

| ID | Rule | Beg | Int | Adv | Elite | Why | Tag |
|---|---|---|---|---|---|---|---|
| R01 | heavyLower on consecutive days | block | block | warn | warn | 48-72 h recovery after heavy lower work | [Likely] / [Guessing] severity |
| R02 | heavyHinge on consecutive days | block | block | block | block | Spinal erectors and grip; spine is the 2nd most injured site in CrossFit | [Likely] |
| R03 | heavyLower ↔ heavyHinge on consecutive days | block | warn | – | – | Shared hip and knee extensors | [Guessing] |
| R04 | olyHeavy the day after heavyLower / heavyHinge / sledHeavy | warn | warn | warn | warn | Olympic lifts need speed | [Guessing] |
| R05 | highImpactRun on consecutive days | block | block | block | block | Overuse, knee and lower-leg injuries | [Likely] |
| R06 | highImpactRun ↔ thresholdRun on consecutive days | block | block | warn | – | Two quality runs back to back | [Guessing] |
| R07 | thresholdRun on consecutive days | block | warn | – | – | Back-to-back threshold is an elite tool | [Guessing] |
| R08 | Day before raceSim contains anything hard | block | block | block | block | Arrive fresh | [Likely] |
| R09 | Day after raceSim contains anything hard | block | block | warn | warn | Recovery | [Likely] |
| R10 | Day before a test contains heavy work for the tested region | block | block | block | block | Fresh for testing | [Likely] |
| R11 | Run of glycolytic days longer than 1 / 2 / 3 / 3 | block | block | warn | warn | Lactate fatigue; 48-72 h recovery | [Likely] |
| R12 | gymnasticsVolume on consecutive days | block | warn | – | – | Shoulder injuries are 26% of the CrossFit total | [Likely] |
| R13 | sledHeavy on consecutive days | warn | warn | warn | – | Calves and quads (sled work is concentric-only, so this is a soft rule) | [Guessing] |
| R14 | sledHeavy and heavyLower on adjacent days | warn | – | – | – | Put them on the same day instead | [Guessing] |
| R15 | gripVolume on consecutive days | warn | warn | – | – | Forearm fatigue | [Guessing] |
| R16 | heavyUpper on consecutive days | block | warn | warn | – | Same pressing muscles | [Guessing] |

**Global rules** (all [Guessing], with the patterns sourced in C1):
- **G1, maximum consecutive training days:**
  - full and Hyrox: 3 / 4 / 6 / 7
  - supplement: 3 / 4 / 5 / 5
- **G2, maximum consecutive hard days:**
  - CrossFit: 2 / 3 / 3 / 3
  - Hyrox: 1 / 2 / 2 / 2 (high/low alternation)
- **G3:** a 7-day week needs at least one day that is only `aerobicEasy` or `recovery`.
- **Weekly caps** are in the JSON `weeklyCaps`. Example: Hyrox `highImpactRun` (including compromised runs) is capped at 1 / 2 / 2 / 3.

**Same-day rules (doubles):**
- S1: only advanced and elite may have two parts in a day.
- S2: within a part, the order is strength, then skill, then conditioning (Eddens 2018). [Certain]
- S3: if a day stacks quality running with heavy legs, separate the two parts by at least 3 h (Schumann 2022). [Certain] Run first for Hyrox, lift first for CrossFit. [Guessing]
- S4: a simulation shares its day only with easy or recovery work.
- S5: two glycolytic parts in one day are allowed for elite only.

### C5. Rearranging days

**Store each user's layout:**
- `STATE.dayLayout[programKey] = { Monday: ["S1"], Wednesday: ["S2", "S2pm"], ... }`
- Each entry holds template session ids, not weekday names.

**Exercise ids must key on the session id, not the weekday:**
- Change `${programKey}:${sessionId}:${slot}`; today it is `${programKey}:${day}:${slot}` (line 591).
- Without this, moving a session to another day orphans its history.
- The WOD section stays keyed by weekday, which is fine.

**On every move:**
1. Rebuild the day tags, applying `tagsByTier` and `implies`.
2. Run R01-R16, G1-G3 and the weekly caps.
3. Show "warn" results inline, and refuse "block" results with the rule's `why` text.
4. Offer to swap with the nearest legal day.

All [Guessing] (design).

---

## D. Audit of the current `crossfit` program (index.html)

| # | Problem (line refs) | Fix | Source | Tag |
|---|---|---|---|---|
| D1 | One program serves two sports: `name:"CrossFit / Hyrox"` (422). Lines 420-453 contain no running, and no SkiErg, sled, burpee broad jump, wall ball or sandbag work. A Hyrox athlete gets nothing that is half of race time. | Split into `crossfit` (full, default), `crossfitClass` and `hyrox`. | Rappelt 2026; Brandt 2025 | [Certain] |
| D2 | Lift choice doesn't fit CrossFit. Bench (Tue, 427/436) and hip thrust (Wed, 428/438) are not tested in CrossFit. There are no Olympic lifts, overhead squat or gymnastics progressions. `cleanTechnical` (343) exists but isn't used here, and `hspuSkill` (391) is used by no program. | `liftsByTier` / `skillsByTier`: squat, hinge, press/jerk, clean, snatch and pull, plus skill blocks. | Butcher 2015; Martínez-Gómez 2020 | [Certain] (code) / [Likely] (choice) |
| D3 | Posterior chain hit four times a week on top of class WODs: RDL 4×8 Mon (434), hip thrust + single-leg RDL + split squat Wed (438-440), heavy deadlift + heavy farmers Fri (444-445). Saturday's complex then adds 30-40 deadlifts and 30-40 hang cleans (449). Heavy hinging Friday into Saturday breaks R02. | One heavy hinge day a week. Put barbell cycling (`cfBarbellCycling`) on a non-adjacent day, with % loads. | Rodríguez 2022 (spine 24% of injuries) | [Certain] (code) / [Likely] (risk) |
| D4 | Saturday conditioning (447-450) has no load, no score ("Log rounds / total time" while the round count is fixed at 6-8) and no progression. It is identical every week, including test weeks. | `cfBarbellCycling`: `{pct:lift@p}` loads, staged progression, deload and taper text. | Design | [Certain] (code) |
| D5 | The supplement never says where class fits. The "room for a CrossFit workout" note only fires for `kind:"light"` (1736), and every crossfit day is `kind:"strength"` (433-446). | `crossfitClass` session notes plus WOD-aware downgrading. | Eddens 2018 | [Certain] |
| D6 | There is no deload and no common light week. `generateWeeks` (221-248) has no deload. Staggered testing (`syncedTesting:false`, 424; 904-910) means one of five lifts is testing almost every week, so whole-body load never drops. The blurb (423) prescribes six days plus class, with no low day. | Light-week plans (B1). Synced testing for `crossfit` and `hyrox`; staggered testing kept only for `crossfitClass`, and only with deload weeks aligned. | Bell 2023; Bosquet 2007 | [Certain] (code) / [Likely] (fix) |
| D7 | **Bug: the last phase disappears.** `distributeWeeks` (189-202) gives every phase at least 1 week. If there are more phases than working weeks, it returns more weeks than asked and `cyclePosition` cuts the block off at the chosen length. I ran it: `benchPaused` at 4 weeks produces 5 rows (6,4,4,2,T). Any 5-stage run or skill block (`runIntervals` 355, `runTempo` 367, `runLong` 379, `hspuSkill` 391) at today's minimum of 5 weeks produces 5 stages plus a test, so the peak stage never shows. With a 4-week minimum this also hits every 4-phase barbell block (bench, strict press, deadlift). | The phase `priority` field. Even sampling for stages (B1 step 2). | Code | [Certain] |
| D8 | Block range is 5-10 (582). | 4-12. Also check that `seedProgramSlots`' stagger (`Math.min(i, total-2)`, 1022) and `avoidTestCollision` (981-996) still spread 5 lifts in 4-week blocks. With 3 working weeks there are only 3 offsets, so starts get pushed out. | Brief | [Certain] |
| D9 | Exercise and accessory ids include the weekday (591-592). Rearranging days would orphan logs. | Key on the template session id; migrate old ids through the default layout. | Code | [Certain] |
| D10 | **Migration hazard.** `migrateLegacy` hard-codes `PROGRAMS.crossfit.lifts[slot].block` (1067) for frontSquat, bench, hipThrust, ohp and deadlift (`LEGACY_DAY_SLOT`, 1047). If the new `crossfit` (full) drops `bench` or `hipThrust`, users with legacy weekday-keyed state hit a TypeError. Existing users' `slotState.crossfit` and logs also belong to the old supplement-style program. | Freeze the old lift map in the migration. Move existing `crossfit` state and logs to `crossfitClass`, which is like-for-like, or keep them read-only under history. Show a one-time "new CrossFit program" prompt. `DEFAULT_PROGRAM_KEY` (581) stays `crossfit`. | Code | [Certain] |
| D11 | The weighted pull-up accessory (437) is "4×7 added load" for everyone. Many class members can't do a strict pull-up. | Gate behind `pullupStrict`, which graduates at 3 strict, then `weightedPullup` at 5 strict. | CrossFit coaching guidance | [Likely] |
| D12 | `NO_WEIGHT_PATTERNS` (626-634) uses substring matching. "row" matches "throw" and "Renegade Row"; "run" matches "crunch". New movements would ask for a weight: jog, sprint, strides, rope climb, wall walk, L-sit, GHD, walking lunge. The Hyrox stations themselves are handled (ski, row, run, burpee/broad jump; sled, farmer, sandbag and wall ball are in FORCE, 637-638). | Add the words in `noWeightPatternAdditions` and match on word boundaries. | Code | [Certain] |
| D13 | For `loadMode:"progression"`, the test suggestion is 1RM + increment (1104-1106). That is wrong for the rep-max tests the beginner blocks need. | For rep-max tests in progression mode, suggest the last working weight plus 2 steps. | Code | [Certain] |
| D14 | Each lift gets one heavy exposure a week (433-446) and no medium or light exposure. That is fine for a class supplement, but trained lifters progress better with undulation. | Full mode: heavy plus light (intermediate), plus a medium role (advanced). | Moesgaard 2022 | [Certain] (paper) / [Guessing] (fit) |
| D15 | User-facing copy is out of date: blurb (423) and the cycle explainer (2117) describe "one focus lift per weekday". | Rewrite per program; mention deload, taper and race weeks. | n/a | [Certain] |

---

## E. JSON appendix (machine-readable spec)

**What the appendix contains.** It was generated by a script, parsed back to check it is valid JSON, and checked against its own rules: every default template for every allowed day count and tier passes R01-R16, G1-G3 and the weekly caps, with 0 blocking problems. Top-level keys:

**Settings and rules:**
- `productDecisions`: the coordinator's decisions above.
- `tiers`, `blockLength`, `weekTypes`, `lightWeekAlgorithm`, `lightWeekPlans`: Section B1.
- `fatigueTags`, `adjacencyRules`, `globalRules`, `sameDayRules`, `weeklyCaps`, `dayLimits`: Section C.

**Sessions and programs:**
- `sessionTypes`: every session, with `parts` (lift slot plus role, skill slot, conditioning template, or accessory slot), `tags`, `tagsByTier` and minutes.
  - Lift slots resolve through `programs.<p>.liftsByTier[tier]` to block keys.
  - Skill slots resolve through `skillsByTier`.
- `programs`:
  - `crossfitSupplement` is the class supplement, key `crossfitClass`.
  - `crossfitFull` is key `crossfit`, the default.
  - `hyrox`.
  - Each has templates for every allowed day count, by weekday, with optional `pm`.

**Blocks:**
- `strengthBlocks`: the app's phase format, plus new fields listed in `conventions.newBlockFields`:
  - `tiers`, `slot`, `priority`, `progression`, `tierOverrides`, `format`/`emomSec`, `lightWeeks`
  - Existing blocks are referenced with `existing:true` and `addPriorities`.
- `skillBlocks`: the stage format, plus `prereq` and `graduate`.

**Standards, templates and libraries:**
- `hyroxStandards`: stations, distances, load sets, divisions, formats, and elite and age-group pace reference.
- `crossfitLoads`: RX and per-tier loads, men/women, in kg.
- `paceKeys`: existing pace tokens and the new `{R}`.
- `conditioningTemplates`: text prescriptions with `{tokens}`; the stage lists per tier feed `distributeWeeks`. Also includes `deload`, `taper` and `test` text, and `rotation` for metcons that rotate movements.
- `crossfitBenchmarks`, `movementSlots` (names for the substitution library), `noWeightPatternAdditions`.

```json
{
  "specVersion": "2026-12-02",
  "conventions": {
    "weekdays": ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"],
    "weekCodes": {
      "L": "loading week (phases)",
      "D": "deload week",
      "P": "taper week (volume down, intensity kept)",
      "T": "test week (benchmarks / maxes)",
      "R": "race week (Hyrox race-peaked block)"
    },
    "tokens": {
      "{E} {T} {I} {G}": "existing pace tokens from the 10k time (index.html line 1242-1246)",
      "{R}": "NEW Hyrox race run pace per km. If a goal race time is set: goalSec * runShare / 8 (runShare default 0.52). Otherwise T * 1.10.",
      "{L:key}": "NEW load token: resolved from hyroxStandards (division) or crossfitLoads (tier + sex). '{L:sledPush@110%}' scales and rounds to 5 kg (sleds) / 2 kg (others)",
      "{pct:lift@0.6}": "NEW: 60% of the user's 1RM for that lift, rounded with round25()",
      "{mv:slot}": "NEW: movement name from the substitution library for that slot (other agent)",
      "other {name}": "template parameters, filled from the stage object of the user's tier"
    },
    "newBlockFields": {
      "tiers": "tiers the block is written for",
      "slot": "movement-pattern slot for the substitution library",
      "priority": "per phase: when a block has more phases than loading weeks, drop the highest priority number first (1 = always keep)",
      "progression": "per-tier progression model: {model:'linear'|'double'|'rirWave'|'undulating'|'concurrent', ...}",
      "tierOverrides": "per-tier replacement of rir / loadMode / progression / phases on the same block",
      "format": "per phase: 'straight' (default) | 'emom' | 'cluster' | 'touchAndGo'; with emomSec when format is 'emom'",
      "lightWeeks": "per block override of the global deload / taper factors",
      "graduate": "skill blocks: {metric, target, next} - when the test meets target the next block starts at the next cycle",
      "prereq": "skill blocks: text shown before the block starts",
      "rotation": "program lift entry: list of block keys cycled one per completed block"
    }
  },
  "tiers": {
    "beginner": {
      "label": "Beginner",
      "entry": {
        "crossfit": "Under ~12 months of consistent training, or scales most class WODs; fewer than 3 strict pull-ups; no reliable 1RM history.",
        "hyrox": "First Hyrox, or Open finish slower than ~1:45; 5 km slower than ~30:00; runs under 15 km a week."
      },
      "strengthModel": "linear",
      "conditioningModel": "durationFirst",
      "skillModel": "prerequisites",
      "testStyle": "repMax (3RM or 5RM), scaled benchmarks, half simulation",
      "maxConsecutiveLoadWeeks": 6,
      "defaultBlockWeeks": 6,
      "rirFloorOnWorkSets": 2
    },
    "intermediate": {
      "label": "Intermediate",
      "entry": {
        "crossfit": "1-3 years; RX or near-RX on most class WODs; kipping pull-ups, double-unders; 1RMs known.",
        "hyrox": "Has raced; Open finish ~1:15-1:45; 5 km ~22:00-30:00; runs 20-35 km a week."
      },
      "strengthModel": "rirWave",
      "conditioningModel": "thresholdTime",
      "skillModel": "cyclingEfficiency",
      "testStyle": "1RM, RX benchmarks, half or full simulation",
      "maxConsecutiveLoadWeeks": 4,
      "defaultBlockWeeks": 8,
      "rirFloorOnWorkSets": 1
    },
    "advanced": {
      "label": "Advanced",
      "entry": {
        "crossfit": "3+ years; competitive in the Open (top ~10-20%); muscle-ups, HSPU, heavy olympic lifts.",
        "hyrox": "Open sub-1:15 or racing Pro; 5 km under ~22:00; runs 35-55 km a week."
      },
      "strengthModel": "undulating",
      "conditioningModel": "blockEmphasis",
      "skillModel": "highSkillUnderFatigue",
      "testStyle": "1RM, RX benchmarks for time, full simulation",
      "maxConsecutiveLoadWeeks": 4,
      "defaultBlockWeeks": 8,
      "rirFloorOnWorkSets": 0.5
    },
    "elite": {
      "label": "Elite / Pro",
      "entry": {
        "crossfit": "Quarterfinal / Semifinal / Games-level athlete training 2+ sessions a day.",
        "hyrox": "Elite 15 or sub-60 (men) / sub-66 (women) Pro; trains 15-25 h a week."
      },
      "strengthModel": "concurrent",
      "conditioningModel": "highVolumeHighLow",
      "skillModel": "volumeUnderFatigue",
      "testStyle": "1RM where needed, competition simulations, race",
      "maxConsecutiveLoadWeeks": 3,
      "defaultBlockWeeks": 10,
      "rirFloorOnWorkSets": 0
    }
  },
  "blockLength": {"min":4,"max":12,"defaultByTier":{"beginner":6,"intermediate":8,"advanced":8,"elite":10}},
  "productDecisions": {
    "crossfitDefaultMode": "full (key 'crossfit'); 'crossfitClass' supplement is the alternative for people doing class WODs",
    "hyroxDefaultDivision": "Open (menOpen / womenOpen by sex); any division selectable",
    "hyroxRaceDate": "optional; when set, the block is race-peaked and gains a taper",
    "defaultProgramKey": "crossfit"
  },
  "weekTypes": {
    "L": {"description":"Normal loading week generated from phases; reps-in-reserve curve runs over L weeks only."},
    "D": {
      "description": "Deload: repeat the previous L week's reps with fewer sets and more reserve.",
      "setsFactor": 0.6,
      "rirAdd": 3,
      "pctFactor": 0.88,
      "conditioningVolumeFactor": 0.6,
      "runKmFactor": 0.7,
      "dropTags": ["glycolytic","raceSim","highImpactRun","compromisedRun"],
      "skillRule": "repeat the previous stage at half the sets"
    },
    "P": {
      "description": "Taper: keep the last L week's reps and intensity, cut volume.",
      "setsFactor": 0.6,
      "secondTaperWeekSetsFactor": 0.45,
      "rirAdd": 0,
      "conditioningVolumeFactor": 0.6,
      "runKmFactor": 0.6,
      "keepTags": ["thresholdRun","highImpactRun"],
      "dropTags": ["raceSim"],
      "rule": "Hardest session (simulation or hard compromised run) at least 7 days before the race."
    },
    "T": {
      "description": "Test week: existing behaviour (heavy session becomes the test, the rest go light). Conditioning: the template's test prescription; non-test conditioning at deload volume."
    },
    "R": {
      "description": "Race week (Hyrox): volume ~40% of a normal week, two short race-pace touches early in the week, nothing hard in the last 48 h."
    }
  },
  "lightWeekAlgorithm": {
    "maxConsecutiveLoadWeeks": {"beginner":6,"intermediate":4,"advanced":4,"elite":3},
    "taperWeeks": {
      "standard": "advanced and elite get 1 taper week (P) before the test when block >= 8 weeks; others 0",
      "racePeaked": {"beginner":0,"intermediate":1,"advanced":1,"elite":"1, or 2 when block >= 10 weeks"}
    },
    "steps": [
      "W = blockWeeks - 1 - taperWeeks",
      "find the smallest k (deloads) such that (W - k) <= cap * (k + 1), where cap = N + 1 when k == 0 and no taper, else N",
      "split the W - k loading weeks into k + 1 runs as evenly as possible, longer runs first",
      "sequence = run, D, run, D, ..., run, P x taperWeeks, T (or R)"
    ]
  },
  "lightWeekPlans": {
    "standard": {
      "beginner": {
        "4": "LLLT",
        "5": "LLLLT",
        "6": "LLLLLT",
        "7": "LLLLLLT",
        "8": "LLLLLLLT",
        "9": "LLLLDLLLT",
        "10": "LLLLDLLLLT",
        "11": "LLLLLDLLLLT",
        "12": "LLLLLDLLLLLT"
      },
      "intermediate": {
        "4": "LLLT",
        "5": "LLLLT",
        "6": "LLLLLT",
        "7": "LLLDLLT",
        "8": "LLLDLLLT",
        "9": "LLLLDLLLT",
        "10": "LLLLDLLLLT",
        "11": "LLLDLLLDLLT",
        "12": "LLLDLLLDLLLT"
      },
      "advanced": {
        "4": "LLLT",
        "5": "LLLLT",
        "6": "LLLLLT",
        "7": "LLLDLLT",
        "8": "LLLDLLPT",
        "9": "LLLDLLLPT",
        "10": "LLLLDLLLPT",
        "11": "LLLLDLLLLPT",
        "12": "LLLDLLLDLLPT"
      },
      "elite": {
        "4": "LLLT",
        "5": "LLLLT",
        "6": "LLDLLT",
        "7": "LLLDLLT",
        "8": "LLLDLLPT",
        "9": "LLLDLLLPT",
        "10": "LLDLLDLLPT",
        "11": "LLLDLLDLLPT",
        "12": "LLLDLLLDLLPT"
      }
    },
    "racePeaked": {
      "beginner": {
        "4": "LLLR",
        "5": "LLLLR",
        "6": "LLLLLR",
        "7": "LLLLLLR",
        "8": "LLLLLLLR",
        "9": "LLLLDLLLR",
        "10": "LLLLDLLLLR",
        "11": "LLLLLDLLLLR",
        "12": "LLLLLDLLLLLR"
      },
      "intermediate": {
        "4": "LLPR",
        "5": "LLLPR",
        "6": "LLLLPR",
        "7": "LLDLLPR",
        "8": "LLLDLLPR",
        "9": "LLLDLLLPR",
        "10": "LLLLDLLLPR",
        "11": "LLLLDLLLLPR",
        "12": "LLLDLLLDLLPR"
      },
      "advanced": {
        "4": "LLPR",
        "5": "LLLPR",
        "6": "LLLLPR",
        "7": "LLDLLPR",
        "8": "LLLDLLPR",
        "9": "LLLDLLLPR",
        "10": "LLLLDLLLPR",
        "11": "LLLLDLLLLPR",
        "12": "LLLDLLLDLLPR"
      },
      "elite": {
        "4": "LLPR",
        "5": "LLLPR",
        "6": "LLDLPR",
        "7": "LLDLLPR",
        "8": "LLLDLLPR",
        "9": "LLLDLLLPR",
        "10": "LLLDLLLPPR",
        "11": "LLDLLDLLPPR",
        "12": "LLLDLLDLLPPR"
      }
    }
  },
  "fatigueTags": {
    "heavyLower": {
      "hard": true,
      "region": "legs",
      "means": "Main squat / lunge pattern at RIR <= 2 or >= 80% 1RM; heavy sled push counts only if tagged sledHeavy."
    },
    "heavyHinge": {
      "hard": true,
      "region": "posteriorChain",
      "means": "Deadlift / clean pull / heavy RDL at RIR <= 2, or heavy sled pull volume."
    },
    "heavyUpper": {"hard":false,"region":"upper","means":"Press / jerk / bench / weighted pull-up at RIR <= 2."},
    "olyHeavy": {"hard":true,"region":"legs+cns","means":"Snatch or clean & jerk at >= 80%."},
    "sledHeavy": {"hard":true,"region":"legs","means":">= 4 x 50 m sled push or pull at or above race weight."},
    "highImpactRun": {
      "hard": true,
      "region": "legsImpact",
      "means": "Running faster than threshold (intervals, race pace repeats), hill sprints, burpee broad jump / box jump volume."
    },
    "thresholdRun": {"hard":true,"region":"legsImpact+aerobic","means":"Running at threshold / tempo for >= 15 min of work."},
    "compromisedRun": {
      "hard": true,
      "region": "legsImpact+systemic",
      "implies": ["highImpactRun","glycolytic"],
      "means": "Runs at race pace alternated with stations."
    },
    "longRun": {"hard":false,"region":"legsImpact","means":"Easy run >= 60 min (or >= 12 km)."},
    "glycolytic": {
      "hard": true,
      "region": "systemic",
      "means": "Near-maximal mixed-modal or interval work lasting ~1-15 min (lactate high)."
    },
    "gymnasticsVolume": {
      "hard": false,
      "region": "shouldersHands",
      "means": "> ~50 kipping/butterfly pull-ups, T2B, muscle-ups or HSPU in a session."
    },
    "gripVolume": {
      "hard": false,
      "region": "forearms",
      "means": "Heavy carries, sled-pull rope, high-rep hanging work, heavy deadlift volume."
    },
    "aerobicThreshold": {
      "hard": false,
      "region": "aerobic",
      "means": "Low-impact threshold work (bike, row, ski) or mixed-modal at a pace held for 20+ min."
    },
    "aerobicEasy": {"hard":false,"region":"aerobic","means":"Zone 1-2, conversational."},
    "raceSim": {
      "hard": true,
      "region": "everything",
      "implies": ["highImpactRun","glycolytic","sledHeavy","gripVolume"],
      "means": "Hyrox half/full simulation, or a CrossFit multi-event competition day."
    },
    "test": {
      "hard": true,
      "region": "byTest",
      "means": "Max-strength test or benchmark WOD; carries a region: lower | upper | engine."
    },
    "recovery": {"hard":false,"region":"none","means":"Mobility, skill practice at low volume, Zone 1 flush."}
  },
  "adjacencyRules": [
    {
      "id": "R01",
      "a": "heavyLower",
      "b": "heavyLower",
      "when": "consecutiveDays",
      "severity": {"beginner":"block","intermediate":"block","advanced":"warn","elite":"warn"},
      "why": "Neuromuscular recovery after heavy lower work takes 48-72 h. Legs can still train daily, just not heavy twice in a row."
    },
    {
      "id": "R02",
      "a": "heavyHinge",
      "b": "heavyHinge",
      "when": "consecutiveDays",
      "severity": {"beginner":"block","intermediate":"block","advanced":"block","elite":"block"},
      "why": "Spinal-erector and grip fatigue; spine is the 2nd most injured site in CrossFit."
    },
    {
      "id": "R03",
      "a": "heavyLower",
      "b": "heavyHinge",
      "when": "consecutiveDays",
      "severity": {"beginner":"block","intermediate":"warn","advanced":null,"elite":null},
      "why": "Shared hip/knee extensors."
    },
    {
      "id": "R04",
      "a": ["heavyLower","heavyHinge","sledHeavy"],
      "b": "olyHeavy",
      "when": "bAfterA",
      "severity": {"beginner":"warn","intermediate":"warn","advanced":"warn","elite":"warn"},
      "why": "Olympic lifts need speed; tired legs turn them into grinding pulls."
    },
    {
      "id": "R05",
      "a": "highImpactRun",
      "b": "highImpactRun",
      "when": "consecutiveDays",
      "severity": {"beginner":"block","intermediate":"block","advanced":"block","elite":"block"},
      "why": "Overuse injuries dominate in Hyrox (knee, lower leg)."
    },
    {
      "id": "R06",
      "a": "highImpactRun",
      "b": "thresholdRun",
      "when": "consecutiveDays",
      "severity": {"beginner":"block","intermediate":"block","advanced":"warn","elite":null},
      "why": "Two quality runs back to back; elite runners tolerate it."
    },
    {
      "id": "R07",
      "a": "thresholdRun",
      "b": "thresholdRun",
      "when": "consecutiveDays",
      "severity": {"beginner":"block","intermediate":"warn","advanced":null,"elite":null},
      "why": "Back-to-back threshold is an elite (Norwegian-style) tool, not a novice one."
    },
    {
      "id": "R08",
      "a": "raceSim",
      "b": ["heavyLower","heavyHinge","highImpactRun","thresholdRun","glycolytic","sledHeavy","raceSim","test"],
      "when": "bBeforeA",
      "severity": {"beginner":"block","intermediate":"block","advanced":"block","elite":"block"},
      "why": "Arrive at a simulation fresh."
    },
    {
      "id": "R09",
      "a": "raceSim",
      "b": ["heavyLower","heavyHinge","highImpactRun","thresholdRun","glycolytic","sledHeavy","raceSim","compromisedRun"],
      "when": "bAfterA",
      "severity": {"beginner":"block","intermediate":"block","advanced":"warn","elite":"warn"},
      "why": "The day after a simulation is easy or off."
    },
    {
      "id": "R10",
      "a": "test",
      "b": "sameRegionHeavy",
      "when": "bBeforeA",
      "severity": {"beginner":"block","intermediate":"block","advanced":"block","elite":"block"},
      "why": "No heavy work for the tested region the day before a test. lower: heavyLower/heavyHinge/sledHeavy/olyHeavy; upper: heavyUpper/gymnasticsVolume; engine: glycolytic/highImpactRun/thresholdRun/compromisedRun."
    },
    {
      "id": "R11",
      "a": "glycolytic",
      "b": "glycolytic",
      "when": "runOfConsecutiveDays",
      "maxRun": {"beginner":1,"intermediate":2,"advanced":3,"elite":3},
      "severity": {"beginner":"block","intermediate":"block","advanced":"warn","elite":"warn"},
      "why": "High-lactate days stack fatigue; CrossFit recovery after a hard WOD is 48-72 h."
    },
    {
      "id": "R12",
      "a": "gymnasticsVolume",
      "b": "gymnasticsVolume",
      "when": "consecutiveDays",
      "severity": {"beginner":"block","intermediate":"warn","advanced":null,"elite":null},
      "why": "Hands, elbows, shoulders; the shoulder is the most injured site in CrossFit (26%)."
    },
    {
      "id": "R13",
      "a": "sledHeavy",
      "b": "sledHeavy",
      "when": "consecutiveDays",
      "severity": {"beginner":"warn","intermediate":"warn","advanced":"warn","elite":null},
      "why": "Calf/quad fatigue; sleds are concentric-only so this is a soft rule."
    },
    {
      "id": "R14",
      "a": "sledHeavy",
      "b": "heavyLower",
      "when": "consecutiveDaysDifferentDay",
      "severity": {"beginner":"warn","intermediate":null,"advanced":null,"elite":null},
      "why": "Put them on the same day instead."
    },
    {
      "id": "R15",
      "a": "gripVolume",
      "b": "gripVolume",
      "when": "consecutiveDays",
      "severity": {"beginner":"warn","intermediate":"warn","advanced":null,"elite":null},
      "why": "Forearm fatigue carries into pull-ups, farmers and sled pulls."
    },
    {
      "id": "R16",
      "a": "heavyUpper",
      "b": "heavyUpper",
      "when": "consecutiveDays",
      "severity": {"beginner":"block","intermediate":"warn","advanced":"warn","elite":null},
      "why": "Same pressing muscles; fine for elite with undulating loads."
    }
  ],
  "globalRules": {
    "adjacencyWrapsWeek": true,
    "restDayBreaksAdjacency": true,
    "maxConsecutiveTrainingDays": {
      "crossfitSupplement": {"beginner":3,"intermediate":4,"advanced":5,"elite":5},
      "crossfitFull": {"beginner":3,"intermediate":4,"advanced":6,"elite":7},
      "hyrox": {"beginner":3,"intermediate":4,"advanced":6,"elite":7}
    },
    "maxConsecutiveHardDays": {
      "crossfitSupplement": {"beginner":2,"intermediate":3,"advanced":3,"elite":3},
      "crossfitFull": {"beginner":2,"intermediate":3,"advanced":3,"elite":3},
      "hyrox": {"beginner":1,"intermediate":2,"advanced":2,"elite":2}
    },
    "sevenDayWeeksNeedLowDay": "A 7-day week must contain at least one day whose tags are only aerobicEasy / recovery (block).",
    "hardDayDefinition": "a day is hard if any part carries a tag with hard:true"
  },
  "sameDayRules": [
    {"id":"S1","rule":"Two parts (AM/PM) on one day only for advanced and elite.","severity":"block"},
    {"id":"S2","rule":"Inside one part: strength, then skill, then conditioning.","severity":"fixedOrder"},
    {
      "id": "S3",
      "rule": "If a day stacks thresholdRun/highImpactRun with heavyLower/heavyHinge, separate the parts by >= 3 h. Hyrox: run first. CrossFit: strength first.",
      "severity": "warn"
    },
    {"id":"S4","rule":"raceSim shares its day only with aerobicEasy or recovery.","severity":"block"},
    {"id":"S5","rule":"Two glycolytic parts in one day: elite only.","severity":"block"}
  ],
  "weeklyCaps": {
    "glycolytic": {
      "crossfitSupplement": null,
      "crossfitFull": {"beginner":2,"intermediate":3,"advanced":4,"elite":6},
      "hyrox": {"beginner":1,"intermediate":2,"advanced":2,"elite":3}
    },
    "highImpactRun": {
      "crossfitFull": {"beginner":1,"intermediate":1,"advanced":2,"elite":2},
      "hyrox": {"beginner":1,"intermediate":2,"advanced":2,"elite":3}
    },
    "thresholdRun": {
      "crossfitFull": {"beginner":1,"intermediate":1,"advanced":1,"elite":2},
      "hyrox": {"beginner":1,"intermediate":2,"advanced":2,"elite":3}
    },
    "heavyLowerPlusHinge": {"all":{"beginner":2,"intermediate":3,"advanced":4,"elite":4}},
    "gymnasticsVolume": {
      "crossfitFull": {"beginner":1,"intermediate":2,"advanced":3,"elite":4},
      "crossfitSupplement": {"beginner":1,"intermediate":2,"advanced":2,"elite":3}
    },
    "raceSim": {
      "hyrox": {
        "beginner": "test week only",
        "intermediate": "1 half sim per 3 weeks",
        "advanced": "1 per 2 weeks (full sim max 1 per 4 weeks)",
        "elite": "1 per week"
      },
      "crossfitFull": {"beginner":0,"intermediate":0,"advanced":"1 per 2 weeks","elite":"1 per week"}
    },
    "countParts": "caps count parts (AM and PM separately)"
  },
  "dayLimits": {
    "crossfitSupplement": {
      "beginner": [2,3],
      "intermediate": [2,4],
      "advanced": [3,5],
      "elite": [3,5],
      "recommended": {"beginner":2,"intermediate":3,"advanced":4,"elite":4},
      "note": "Counts supplement sessions only. Class WODs come on top; supplementDays <= classDays + 1."
    },
    "crossfitFull": {
      "beginner": [2,4],
      "intermediate": [3,5],
      "advanced": [4,6],
      "elite": [5,7],
      "recommended": {"beginner":3,"intermediate":5,"advanced":6,"elite":6}
    },
    "hyrox": {
      "beginner": [2,4],
      "intermediate": [3,5],
      "advanced": [4,6],
      "elite": [5,7],
      "recommended": {"beginner":3,"intermediate":4,"advanced":5,"elite":7}
    }
  },
  "sessionTypes": {
    "cfsFullA": {
      "program": "crossfitSupplement",
      "label": "Squat + Press",
      "kind": "strength",
      "tags": ["heavyLower"],
      "minutes": [40,45],
      "parts": [
        {"type":"lift","lift":"squat","role":"heavy"},
        {"type":"lift","lift":"press","role":"medium"},
        {"type":"skill","skill":"pullSkill"}
      ],
      "note": "Do this before class if you can. If today's class WOD is squat-heavy, the squat drops to medium."
    },
    "cfsFullB": {
      "program": "crossfitSupplement",
      "label": "Hinge + Olympic",
      "kind": "strength",
      "tags": ["heavyHinge"],
      "tagsByTier": {
        "beginner": ["heavyHinge"],
        "intermediate": ["heavyHinge"],
        "advanced": ["heavyHinge","olyHeavy"],
        "elite": ["heavyHinge","olyHeavy"]
      },
      "minutes": [40,45],
      "parts": [
        {"type":"lift","lift":"oly1","role":"medium"},
        {"type":"lift","lift":"hinge","role":"heavy"},
        {"type":"skill","skill":"pushSkill"}
      ],
      "note": "Olympic lift first while fresh, then deadlifts."
    },
    "cfsSquat": {
      "program": "crossfitSupplement",
      "label": "Squat Day",
      "kind": "strength",
      "tags": ["heavyLower"],
      "minutes": [35,40],
      "parts": [
        {"type":"lift","lift":"squat","role":"heavy"},
        {"type":"skill","skill":"pullSkill"},
        {
          "type": "accessory",
          "slot": "core.antiExtension",
          "default": "Ab Wheel Rollout",
          "sets": 3,
          "reps": 8,
          "bodyweight": true
        }
      ]
    },
    "cfsPress": {
      "program": "crossfitSupplement",
      "label": "Press Day",
      "kind": "strength",
      "tags": ["heavyUpper"],
      "minutes": [35,40],
      "parts": [
        {"type":"lift","lift":"press","role":"heavy"},
        {"type":"lift","lift":"pull","role":"medium"},
        {"type":"skill","skill":"pushSkill"}
      ]
    },
    "cfsHinge": {
      "program": "crossfitSupplement",
      "label": "Hinge Day",
      "kind": "strength",
      "tags": ["heavyHinge","gripVolume"],
      "minutes": [35,40],
      "parts": [
        {"type":"lift","lift":"hinge","role":"heavy"},
        {"type":"accessory","slot":"hinge.rdl","default":"Straight Leg Deadlift (RDL)","sets":3,"reps":8},
        {"type":"skill","skill":"coreSkill"}
      ]
    },
    "cfsOly": {
      "program": "crossfitSupplement",
      "label": "Olympic Day",
      "kind": "strength",
      "tags": [],
      "tagsByTier": {"beginner":[],"intermediate":[],"advanced":["olyHeavy"],"elite":["olyHeavy"]},
      "minutes": [35,45],
      "parts": [
        {"type":"lift","lift":"oly1","role":"heavy"},
        {"type":"lift","lift":"oly2","role":"medium","tiers":["advanced","elite"]},
        {"type":"lift","lift":"squat","role":"light"},
        {"type":"skill","skill":"ropeSkill","tiers":["beginner","intermediate"]},
        {"type":"skill","skill":"muSkill","tiers":["advanced","elite"]}
      ]
    },
    "cfsOlyPress": {
      "program": "crossfitSupplement",
      "label": "Olympic + Press",
      "kind": "strength",
      "tags": ["heavyUpper"],
      "tagsByTier": {"advanced":["heavyUpper","olyHeavy"],"elite":["heavyUpper","olyHeavy"]},
      "minutes": [40,45],
      "parts": [
        {"type":"lift","lift":"oly1","role":"heavy"},
        {"type":"lift","lift":"press","role":"heavy"},
        {"type":"skill","skill":"pushSkill"}
      ]
    },
    "cfsSkill": {
      "program": "crossfitSupplement",
      "label": "Skill + Easy Engine",
      "kind": "easy",
      "tags": ["aerobicEasy","recovery"],
      "minutes": [30,40],
      "parts": [
        {"type":"skill","skill":"muSkill","tiers":["advanced","elite"]},
        {"type":"skill","skill":"pushSkill"},
        {"type":"conditioning","template":"cfZone2Long","scale":0.5}
      ]
    },
    "cffFullA": {
      "program": "crossfitFull",
      "label": "Squat + Press + Metcon",
      "kind": "big",
      "tags": ["heavyLower","glycolytic"],
      "minutes": [60,75],
      "parts": [
        {"type":"lift","lift":"squat","role":"heavy"},
        {"type":"lift","lift":"press","role":"medium"},
        {"type":"skill","skill":"pullSkill"},
        {"type":"conditioning","template":"cfMediumTriplet"}
      ]
    },
    "cffFullB": {
      "program": "crossfitFull",
      "label": "Hinge + Olympic + Long Metcon",
      "kind": "big",
      "tags": ["heavyHinge","aerobicThreshold","gripVolume"],
      "minutes": [60,75],
      "parts": [
        {"type":"lift","lift":"oly1","role":"medium"},
        {"type":"lift","lift":"hinge","role":"heavy"},
        {"type":"conditioning","template":"cfLongChipper"}
      ]
    },
    "cffSquatShort": {
      "program": "crossfitFull",
      "label": "Squat + Sprint",
      "kind": "big",
      "tags": ["heavyLower","glycolytic"],
      "minutes": [60,75],
      "parts": [
        {"type":"lift","lift":"squat","role":"heavy"},
        {"type":"skill","skill":"pullSkill"},
        {"type":"conditioning","template":"cfSprintCouplet"},
        {
          "type": "accessory",
          "slot": "core.antiExtension",
          "default": "Ab Wheel Rollout",
          "sets": 3,
          "reps": 8,
          "bodyweight": true
        }
      ]
    },
    "cffPressGym": {
      "program": "crossfitFull",
      "label": "Press + Gymnastics",
      "kind": "big",
      "tags": ["heavyUpper","gymnasticsVolume","glycolytic"],
      "minutes": [60,75],
      "parts": [
        {"type":"lift","lift":"press","role":"heavy"},
        {"type":"skill","skill":"pushSkill"},
        {"type":"conditioning","template":"cfGymnasticsEMOM"}
      ]
    },
    "cffEngine": {
      "program": "crossfitFull",
      "label": "Engine Intervals",
      "kind": "moderate",
      "tags": ["aerobicThreshold"],
      "minutes": [45,60],
      "parts": [
        {"type":"conditioning","template":"cfEngineIntervals"},
        {"type":"skill","skill":"coreSkill"},
        {"type":"accessory","slot":"pull.horizontal","default":"DB Row","sets":3,"reps":10,"perSide":true}
      ],
      "note": "Bike, row or ski. If you run it, it becomes thresholdRun for the rules."
    },
    "cffOlyMedium": {
      "program": "crossfitFull",
      "label": "Olympic + Metcon",
      "kind": "big",
      "tags": ["glycolytic"],
      "tagsByTier": {"advanced":["olyHeavy","glycolytic"],"elite":["olyHeavy","glycolytic","gymnasticsVolume"]},
      "minutes": [60,75],
      "parts": [
        {"type":"lift","lift":"oly1","role":"heavy"},
        {"type":"lift","lift":"oly2","role":"medium","tiers":["advanced","elite"]},
        {"type":"lift","lift":"squat","role":"light","tiers":["intermediate","advanced","elite"]},
        {"type":"skill","skill":"muSkill","tiers":["intermediate","advanced","elite"]},
        {"type":"conditioning","template":"cfMediumTriplet"}
      ]
    },
    "cffHingeLong": {
      "program": "crossfitFull",
      "label": "Hinge + Long Metcon",
      "kind": "big",
      "tags": ["heavyHinge","aerobicThreshold","gripVolume"],
      "minutes": [60,80],
      "parts": [
        {"type":"lift","lift":"hinge","role":"heavy"},
        {"type":"lift","lift":"press","role":"light","tiers":["advanced","elite"]},
        {"type":"conditioning","template":"cfLongChipper"}
      ]
    },
    "cffLongAerobic": {
      "program": "crossfitFull",
      "label": "Long Aerobic + Skill",
      "kind": "easy",
      "tags": ["aerobicEasy"],
      "minutes": [50,75],
      "parts": [{"type":"conditioning","template":"cfZone2Long"},{"type":"skill","skill":"ropeSkill"}],
      "note": "The low-impact day. Conversational effort only."
    },
    "cffRecovery": {
      "program": "crossfitFull",
      "label": "Recovery",
      "kind": "easy",
      "tags": ["recovery"],
      "minutes": [30,45],
      "parts": [
        {"type":"conditioning","template":"cfZone2Long","scale":0.5},
        {
          "type": "accessory",
          "slot": "mobility",
          "default": "Mobility flow",
          "sets": 1,
          "reps": 15,
          "repUnit": "min",
          "noEstimate": true
        }
      ]
    },
    "cffCompDay": {
      "program": "crossfitFull",
      "label": "Competition Day",
      "kind": "big",
      "tags": ["raceSim"],
      "tiers": ["advanced","elite"],
      "minutes": [90,150],
      "parts": [{"type":"conditioning","template":"cfCompSim"}],
      "note": "Replaces cffHingeLong every other week for advanced, weekly for elite in competition season."
    },
    "pmZone2": {
      "program": "crossfitFull",
      "label": "PM Engine (easy)",
      "kind": "easy",
      "tags": ["aerobicEasy"],
      "part": "PM",
      "tiers": ["advanced","elite"],
      "parts": [{"type":"conditioning","template":"cfZone2Long"}]
    },
    "pmThreshold": {
      "program": "crossfitFull",
      "label": "PM Threshold",
      "kind": "moderate",
      "tags": ["aerobicThreshold"],
      "part": "PM",
      "tiers": ["elite"],
      "parts": [{"type":"conditioning","template":"cfEngineIntervals"}]
    },
    "pmGymAccessory": {
      "program": "crossfitFull",
      "label": "PM Gymnastics",
      "kind": "easy",
      "tags": ["recovery"],
      "part": "PM",
      "tiers": ["advanced","elite"],
      "parts": [
        {"type":"skill","skill":"muSkill"},
        {"type":"skill","skill":"pushSkill"},
        {"type":"accessory","slot":"core.flexion","default":"GHD Sit-up","sets":3,"reps":15,"bodyweight":true}
      ]
    },
    "pmBodybuilding": {
      "program": "crossfitFull",
      "label": "PM Accessory",
      "kind": "easy",
      "tags": [],
      "part": "PM",
      "tiers": ["elite"],
      "parts": [
        {"type":"accessory","slot":"press.horizontal","default":"Incline DB Press","sets":3,"reps":10},
        {"type":"accessory","slot":"pull.horizontal","default":"Chest-supported Row","sets":3,"reps":10},
        {
          "type": "accessory",
          "slot": "legs.unilateral",
          "default": "Bulgarian Split Squat",
          "sets": 3,
          "reps": 8,
          "perSide": true
        }
      ]
    },
    "hyxHybrid": {
      "program": "hyrox",
      "label": "Strength + Stations",
      "kind": "big",
      "tags": ["heavyLower","compromisedRun"],
      "minutes": [60,75],
      "parts": [
        {"type":"lift","lift":"squat","role":"heavy"},
        {"type":"lift","lift":"pull","role":"medium"},
        {"type":"conditioning","template":"hyxCompromised"}
      ],
      "note": "Beginner 2-day only: strength first, then the station circuit."
    },
    "hyxRunMixed": {
      "program": "hyrox",
      "label": "Run",
      "kind": "moderate",
      "tags": ["thresholdRun"],
      "minutes": [35,60],
      "parts": [{"type":"conditioning","template":"hyxThreshold","alternateWeeksWith":"hyxLongRun"}],
      "note": "Odd weeks threshold, even weeks long easy run."
    },
    "hyxStrengthA": {
      "program": "hyrox",
      "label": "Lower Strength + Sleds",
      "kind": "big",
      "tags": ["heavyLower","sledHeavy"],
      "minutes": [60,75],
      "parts": [
        {"type":"lift","lift":"squat","role":"heavy"},
        {"type":"accessory","slot":"lunge.loaded","default":"Sandbag Walking Lunge","sets":3,"reps":20,"repUnit":"m"},
        {"type":"conditioning","template":"hyxSledPush"},
        {"type":"conditioning","template":"hyxSledPull"},
        {
          "type": "accessory",
          "slot": "core.antiRotation",
          "default": "Pallof Press",
          "sets": 3,
          "reps": 10,
          "perSide": true,
          "noEstimate": true
        }
      ]
    },
    "hyxStrengthB": {
      "program": "hyrox",
      "label": "Hinge, Pull + Wall Balls",
      "kind": "big",
      "tags": ["heavyHinge","heavyUpper","gripVolume"],
      "minutes": [60,75],
      "parts": [
        {"type":"lift","lift":"hinge","role":"heavy"},
        {"type":"lift","lift":"pull","role":"heavy"},
        {"type":"lift","lift":"press","role":"medium"},
        {"type":"conditioning","template":"hyxWallBalls"},
        {"type":"conditioning","template":"hyxFarmers"}
      ]
    },
    "hyxStrengthBCompromised": {
      "program": "hyrox",
      "label": "Strength + Compromised Run",
      "kind": "big",
      "tags": ["heavyHinge","heavyUpper","gripVolume","compromisedRun"],
      "minutes": [75,90],
      "parts": [
        {"type":"lift","lift":"hinge","role":"heavy"},
        {"type":"lift","lift":"pull","role":"medium"},
        {"type":"conditioning","template":"hyxCompromised"}
      ]
    },
    "hyxThreshold": {
      "program": "hyrox",
      "label": "Threshold Run",
      "kind": "moderate",
      "tags": ["thresholdRun"],
      "minutes": [45,75],
      "parts": [{"type":"conditioning","template":"hyxThreshold"}]
    },
    "hyxIntervals": {
      "program": "hyrox",
      "label": "Race-pace Intervals",
      "kind": "moderate",
      "tags": ["highImpactRun"],
      "minutes": [45,70],
      "parts": [{"type":"conditioning","template":"hyxIntervals"}]
    },
    "hyxCompromised": {
      "program": "hyrox",
      "label": "Compromised Running",
      "kind": "big",
      "tags": ["compromisedRun","sledHeavy","gripVolume"],
      "minutes": [50,75],
      "parts": [{"type":"conditioning","template":"hyxCompromised"}]
    },
    "hyxLongRun": {
      "program": "hyrox",
      "label": "Long Run",
      "kind": "moderate",
      "tags": ["longRun","aerobicEasy"],
      "minutes": [40,120],
      "parts": [{"type":"conditioning","template":"hyxLongRun"}]
    },
    "hyxEasyRun": {
      "program": "hyrox",
      "label": "Easy Run",
      "kind": "easy",
      "tags": ["aerobicEasy"],
      "minutes": [25,60],
      "parts": [{"type":"conditioning","template":"hyxEasyRun"}]
    },
    "hyxErgThreshold": {
      "program": "hyrox",
      "label": "Erg Threshold",
      "kind": "moderate",
      "tags": ["aerobicThreshold"],
      "minutes": [40,60],
      "parts": [{"type":"conditioning","template":"hyxErgThreshold"}]
    },
    "hyxErgEasy": {
      "program": "hyrox",
      "label": "Easy Erg",
      "kind": "easy",
      "tags": ["aerobicEasy"],
      "minutes": [30,60],
      "parts": [{"type":"conditioning","template":"hyxErgEasy"}]
    },
    "hyxRaceSim": {
      "program": "hyrox",
      "label": "Race Simulation",
      "kind": "big",
      "tags": ["raceSim"],
      "minutes": [60,120],
      "parts": [{"type":"conditioning","template":"hyxSim"}]
    },
    "hyxRecovery": {
      "program": "hyrox",
      "label": "Recovery",
      "kind": "easy",
      "tags": ["recovery"],
      "minutes": [20,40],
      "parts": [
        {
          "type": "accessory",
          "slot": "mobility",
          "default": "Mobility flow",
          "sets": 1,
          "reps": 20,
          "repUnit": "min",
          "noEstimate": true
        }
      ]
    }
  },
  "programs": {
    "crossfitSupplement": {
      "key": "crossfitClass",
      "isDefaultMode": false,
      "name": "CrossFit Class Supplement",
      "blurb": "Short strength and gymnastics sessions to pair with your class WODs. Paste the class WOD each day; the plan backs off when the class already hit the same pattern.",
      "mode": "supplement",
      "requiresClassWods": true,
      "syncedTesting": false,
      "liftsByTier": {
        "beginner": {
          "squat": {"block":"backSquatLinear"},
          "hinge": {"block":"deadliftLinear"},
          "press": {"block":"strictPressDouble"},
          "pull": {"skillBlock":"pullupStrict"},
          "oly1": {"skillBlock":"olyTechniqueBeginner"}
        },
        "intermediate": {
          "squat": {"rotation":["frontSquatPause","backSquatWave"]},
          "hinge": {"block":"deadliftCluster"},
          "press": {"rotation":["strictPressVolume","pushPressJerk"]},
          "pull": {"block":"weightedPullup","requires":"5 strict pull-ups, else skillBlock pullupStrict"},
          "oly1": {"rotation":["cleanTechnical","snatchTechnical"]}
        },
        "advanced": {
          "squat": {"rotation":["backSquatWave","frontSquatPause"]},
          "hinge": {"block":"deadliftCluster"},
          "press": {"rotation":["pushPressJerk","strictPressVolume"]},
          "pull": {"block":"weightedPullup"},
          "oly1": {"block":"cleanJerkHeavy"},
          "oly2": {"block":"snatchHeavy"}
        },
        "elite": {
          "squat": {"block":"squatConcurrent"},
          "hinge": {"block":"deadliftCluster","note":"maintenance: heavy role only every other week"},
          "press": {"block":"pushPressJerk"},
          "pull": {"block":"weightedPullup"},
          "oly1": {"block":"cleanJerkHeavy"},
          "oly2": {"block":"snatchHeavy"}
        }
      },
      "skillsByTier": {
        "beginner": {
          "pullSkill": "pullupStrict",
          "pushSkill": "hspuFoundation",
          "coreSkill": "toesToBarBuild",
          "ropeSkill": "doubleUnderBuild",
          "muSkill": null
        },
        "intermediate": {
          "pullSkill": "kipPullup",
          "pushSkill": "hspuSkill",
          "coreSkill": "toesToBarBuild",
          "ropeSkill": "doubleUnderBuild",
          "muSkill": "barMuscleUp"
        },
        "advanced": {
          "pullSkill": "c2bButterfly",
          "pushSkill": "hspuKipping",
          "coreSkill": "toesToBarBuild",
          "ropeSkill": null,
          "muSkill": "ringMuscleUp"
        },
        "elite": {
          "pullSkill": "c2bButterfly",
          "pushSkill": "handstandWalk",
          "coreSkill": null,
          "ropeSkill": null,
          "muSkill": "ringMuscleUp"
        }
      },
      "templates": {
        "2": [{"session":"cfsFullA","day":"Monday"},{"session":"cfsFullB","day":"Thursday"}],
        "3": [
          {"session":"cfsSquat","day":"Monday"},
          {"session":"cfsHinge","day":"Wednesday"},
          {"session":"cfsOlyPress","day":"Friday"}
        ],
        "4": [
          {"session":"cfsSquat","day":"Monday"},
          {"session":"cfsPress","day":"Tuesday"},
          {"session":"cfsOly","day":"Thursday"},
          {"session":"cfsHinge","day":"Friday"}
        ],
        "5": [
          {"session":"cfsSquat","day":"Monday"},
          {"session":"cfsPress","day":"Tuesday"},
          {"session":"cfsHinge","day":"Wednesday"},
          {"session":"cfsSkill","day":"Thursday"},
          {"session":"cfsOly","day":"Friday"}
        ]
      },
      "wodAwareDowngrade": {
        "description": "After the class WOD is parsed (api/parse-wod.js), tag it with fatigue tags from its movement names. If the WOD and today's supplement share a heavy region, today's heavy lift role drops to medium (or light if the WOD is also glycolytic and long).",
        "movementToTag": {
          "heavyLower": ["back squat","front squat","thruster","overhead squat","wall ball","pistol","lunge"],
          "heavyHinge": ["deadlift","clean","snatch","kettlebell swing","good morning"],
          "heavyUpper": ["press","jerk","push press","bench","handstand push","hspu"],
          "gymnasticsVolume": ["pull-up","chest-to-bar","toes-to-bar","muscle-up","ring dip"],
          "highImpactRun": ["run","box jump","broad jump","burpee"]
        },
        "thresholds": "count a movement only if the WOD has >= 30 reps of it, or the load is written and >= 60% of the user's 1RM"
      }
    },
    "crossfitFull": {
      "key": "crossfit",
      "isDefaultMode": true,
      "name": "CrossFit",
      "blurb": "Full programming: strength, olympic lifting, gymnastics skill and conditioning across every time domain. For training on your own.",
      "mode": "full",
      "requiresClassWods": false,
      "syncedTesting": true,
      "testDays": {
        "note": "Test week: day 1 lower lifts + a short benchmark, day 2 upper + skill tests, day 3 engine test or long benchmark. Map to the first three sessions of the user's layout."
      },
      "liftsByTier": "same as crossfitSupplement.liftsByTier",
      "skillsByTier": "same as crossfitSupplement.skillsByTier",
      "templates": {
        "2": [{"session":"cffFullA","day":"Monday"},{"session":"cffFullB","day":"Thursday"}],
        "3": [
          {"session":"cffSquatShort","day":"Monday"},
          {"session":"cffPressGym","day":"Wednesday"},
          {"session":"cffHingeLong","day":"Friday"}
        ],
        "4": [
          {"session":"cffSquatShort","day":"Monday"},
          {"session":"cffEngine","day":"Tuesday"},
          {"session":"cffPressGym","day":"Thursday"},
          {"session":"cffHingeLong","day":"Saturday"}
        ],
        "5": [
          {"session":"cffSquatShort","day":"Monday"},
          {"session":"cffEngine","day":"Tuesday"},
          {"session":"cffOlyMedium","day":"Wednesday"},
          {"session":"cffPressGym","day":"Friday"},
          {"session":"cffHingeLong","day":"Saturday"}
        ],
        "6": [
          {"session":"cffSquatShort","day":"Monday"},
          {"session":"cffEngine","day":"Tuesday"},
          {"session":"cffOlyMedium","day":"Wednesday"},
          {"session":"cffLongAerobic","day":"Thursday"},
          {"session":"cffPressGym","day":"Friday"},
          {"session":"cffHingeLong","day":"Saturday","alternate":"cffCompDay","every":2}
        ],
        "7": [
          {"session":"cffSquatShort","day":"Monday","pm":"pmZone2"},
          {"session":"cffEngine","day":"Tuesday","pm":"pmGymAccessory"},
          {"session":"cffOlyMedium","day":"Wednesday","pm":"pmZone2"},
          {"session":"cffLongAerobic","day":"Thursday","pm":"pmBodybuilding"},
          {"session":"cffPressGym","day":"Friday","pm":"pmThreshold"},
          {"session":"cffHingeLong","day":"Saturday","alternate":"cffCompDay","every":1},
          {"session":"cffRecovery","day":"Sunday"}
        ]
      },
      "tierAdditions": {
        "elite": {
          "5": {"Monday":"pmZone2","Tuesday":"pmGymAccessory","Friday":"pmThreshold"},
          "6": {"Monday":"pmZone2","Tuesday":"pmGymAccessory","Wednesday":"pmZone2","Friday":"pmThreshold"}
        },
        "advanced": {"6":{"Tuesday":"pmGymAccessory (optional)"}}
      }
    },
    "hyrox": {
      "key": "hyrox",
      "name": "Hyrox",
      "blurb": "Running-first Hyrox training: threshold and race-pace runs, compromised running, station strength and a long run. Peaks to your race date when you set one.",
      "mode": "race",
      "syncedTesting": true,
      "defaults": {
        "division": "menOpen or womenOpen from the user's sex (any division selectable)",
        "raceDate": null,
        "goalTime": null
      },
      "needs": ["division (default Open)","sex","raceDate (optional)","goalTime (optional)","10k or 5k time"],
      "racePeaking": {
        "enabled": "only when raceDate is set; without one the program runs standard blocks ending in a test week",
        "addsTaper": "racePeaked light-week plan (P weeks + R race week)",
        "blockEndsOn": "race week",
        "planBackwardFrom": "raceDate",
        "ifRaceFurtherThanMaxBlock": "run standard blocks until the race is <= 12 weeks away, then start a race-peaked block whose length = weeks to race"
      },
      "liftsByTier": {
        "beginner": {
          "squat": {"block":"hyroxSquat"},
          "hinge": {"block":"hyroxHinge"},
          "pull": {"skillBlock":"pullupStrict"},
          "press": {"block":"strictPressDouble"}
        },
        "intermediate": {
          "squat": {"block":"hyroxSquat"},
          "hinge": {"block":"hyroxHinge"},
          "pull": {"block":"weightedPullup","requires":"5 strict pull-ups"},
          "press": {"block":"strictPressVolume"}
        },
        "advanced": {
          "squat": {"block":"hyroxSquat"},
          "hinge": {"block":"hyroxHinge"},
          "pull": {"block":"weightedPullup"},
          "press": {"block":"strictPressVolume"}
        },
        "elite": {
          "squat": {"block":"hyroxSquat"},
          "hinge": {"block":"hyroxHinge"},
          "pull": {"block":"weightedPullup"},
          "press": {"block":"strictPressVolume"}
        }
      },
      "weeklyRunKm": {
        "beginner": {"start":15,"peak":25},
        "intermediate": {"start":25,"peak":40},
        "advanced": {"start":40,"peak":60},
        "elite": {"start":60,"peak":90}
      },
      "weeklyErgKm": {"beginner":[0,5],"intermediate":[5,10],"advanced":[10,20],"elite":[20,40]},
      "maxWeeklyRunIncrease": 0.1,
      "templates": {
        "2": [{"session":"hyxHybrid","day":"Monday"},{"session":"hyxRunMixed","day":"Thursday"}],
        "3": [
          {"session":"hyxStrengthA","day":"Monday"},
          {"session":"hyxThreshold","day":"Wednesday"},
          {"session":"hyxCompromised","day":"Saturday"}
        ],
        "4": [
          {"session":"hyxStrengthA","day":"Monday"},
          {"session":"hyxThreshold","day":"Wednesday"},
          {"session":"hyxStrengthBCompromised","day":"Friday"},
          {"session":"hyxLongRun","day":"Sunday"}
        ],
        "5": [
          {"session":"hyxStrengthA","day":"Monday"},
          {"session":"hyxThreshold","day":"Tuesday"},
          {"session":"hyxStrengthB","day":"Thursday"},
          {"session":"hyxCompromised","day":"Saturday","simWeeksReplaceWith":"hyxRaceSim"},
          {"session":"hyxLongRun","day":"Sunday"}
        ],
        "6": [
          {"session":"hyxStrengthA","day":"Monday"},
          {"session":"hyxThreshold","day":"Tuesday"},
          {"session":"hyxEasyRun","day":"Wednesday","pm":"hyxErgEasy"},
          {"session":"hyxIntervals","day":"Thursday","pm":"hyxStrengthB"},
          {"session":"hyxCompromised","day":"Saturday","simWeeksReplaceWith":"hyxRaceSim"},
          {"session":"hyxLongRun","day":"Sunday"}
        ],
        "7": [
          {"session":"hyxThreshold","day":"Monday","pm":"hyxStrengthA"},
          {"session":"hyxEasyRun","day":"Tuesday","pm":"hyxErgEasy"},
          {"session":"hyxIntervals","day":"Wednesday","pm":"hyxStrengthB"},
          {"session":"hyxEasyRun","day":"Thursday","pm":"hyxRecovery"},
          {"session":"hyxCompromised","day":"Friday","pm":"hyxErgEasy","simWeeksReplaceWith":"hyxRaceSim"},
          {"session":"hyxEasyRun","day":"Saturday","pm":"hyxRecovery"},
          {"session":"hyxLongRun","day":"Sunday"}
        ]
      },
      "tierVariants": {
        "elite": {
          "5": [
            {"session":"hyxThreshold","day":"Monday","pm":"hyxStrengthA"},
            {"session":"hyxEasyRun","day":"Tuesday","pm":"hyxErgEasy"},
            {"session":"hyxIntervals","day":"Wednesday","pm":"hyxStrengthB"},
            {"session":"hyxCompromised","day":"Friday","pm":"hyxErgEasy"},
            {"session":"hyxLongRun","day":"Sunday"}
          ],
          "6": [
            {"session":"hyxThreshold","day":"Monday","pm":"hyxStrengthA"},
            {"session":"hyxEasyRun","day":"Tuesday","pm":"hyxErgEasy"},
            {"session":"hyxIntervals","day":"Wednesday","pm":"hyxStrengthB"},
            {"session":"hyxEasyRun","day":"Thursday","pm":"hyxErgThreshold"},
            {"session":"hyxCompromised","day":"Friday","pm":"hyxErgEasy"},
            {"session":"hyxLongRun","day":"Sunday"}
          ]
        },
        "advanced": {
          "6": "the AM/PM pairs on Wednesday and Thursday may be split onto separate days only if the user drops to 5 days"
        }
      }
    }
  },
  "strengthBlocks": {
    "backSquatLinear": {
      "key": "backSquatLinear",
      "label": "Linear Progression",
      "type": "barbell",
      "lift": "squat",
      "name": "Back Squat",
      "slot": "squat.bilateral.back",
      "tiers": ["beginner"],
      "loadMode": "progression",
      "testType": "repMax",
      "testReps": 3,
      "progression": {
        "model": "linear",
        "stepKg": 5,
        "smallStepKg": 2.5,
        "smallStepAfterMisses": 1,
        "resetAfterMisses": 2,
        "resetFactor": 0.9,
        "startRir": 3
      },
      "phases": [
        {"sets":3,"reps":8,"share":1,"priority":2,"style":"Controlled 3s lowering, same depth every rep"},
        {"sets":3,"reps":5,"share":2,"priority":1,"style":"Add load each week while every rep looks the same"}
      ],
      "test": {"sets":1,"reps":3,"pct":0,"style":"Test: heaviest clean triple - stop before form breaks"}
    },
    "deadliftLinear": {
      "key": "deadliftLinear",
      "label": "Linear Progression",
      "type": "barbell",
      "lift": "deadlift",
      "name": "Deadlift",
      "slot": "hinge.deadlift",
      "tiers": ["beginner"],
      "loadMode": "progression",
      "testType": "repMax",
      "testReps": 3,
      "progression": {
        "model": "linear",
        "stepKg": 5,
        "smallStepKg": 2.5,
        "smallStepAfterMisses": 1,
        "resetAfterMisses": 2,
        "resetFactor": 0.9,
        "startRir": 3
      },
      "phases": [
        {"sets":3,"reps":5,"share":2,"priority":1,"style":"Dead stop each rep, brace before every pull"},
        {"sets":2,"reps":3,"share":1,"priority":2,"style":"Triples - fast off the floor"}
      ],
      "test": {"sets":1,"reps":3,"pct":0,"style":"Test: heaviest clean triple"}
    },
    "strictPressDouble": {
      "key": "strictPressDouble",
      "label": "Double Progression",
      "type": "barbell",
      "lift": "ohp",
      "name": "Strict Press",
      "slot": "press.vertical.strict",
      "tiers": ["beginner"],
      "loadMode": "progression",
      "testType": "repMax",
      "testReps": 5,
      "progression": {
        "model": "double",
        "repRange": [6,8],
        "stepKg": 2.5,
        "rule": "When every set reaches the top of the range, add stepKg and restart at the bottom."
      },
      "phases": [{"sets":3,"reps":[6,8],"share":1,"priority":1,"style":"Strict - no leg drive; add reps first, then load"}],
      "test": {"sets":1,"reps":5,"pct":0,"style":"Test: heaviest clean set of 5"}
    },
    "frontSquatPause": {
      "key": "frontSquatPause",
      "existing": true,
      "tiers": ["intermediate","advanced"],
      "slot": "squat.bilateral.front",
      "addPriorities": [3,2,1]
    },
    "benchPaused": {"key":"benchPaused","existing":true,"tiers":[],"note":"Not used by the CrossFit or Hyrox programs any more."},
    "hipThrustDouble": {"key":"hipThrustDouble","existing":true,"tiers":[],"note":"Not used by the CrossFit or Hyrox programs any more."},
    "strictPressVolume": {
      "key": "strictPressVolume",
      "existing": true,
      "tiers": ["intermediate","advanced"],
      "slot": "press.vertical.strict",
      "addPriorities": [4,2,3,1]
    },
    "deadliftCluster": {
      "key": "deadliftCluster",
      "existing": true,
      "tiers": ["intermediate","advanced","elite"],
      "slot": "hinge.deadlift",
      "addPriorities": [3,4,2,1]
    },
    "weightedPullup": {
      "key": "weightedPullup",
      "existing": true,
      "tiers": ["intermediate","advanced","elite"],
      "slot": "pull.vertical.weighted"
    },
    "cleanTechnical": {"key":"cleanTechnical","existing":true,"tiers":["intermediate"],"slot":"oly.clean","addPriorities":[3,2,1]},
    "backSquatWave": {
      "key": "backSquatWave",
      "label": "Accumulate to Doubles",
      "type": "barbell",
      "lift": "squat",
      "name": "Back Squat",
      "slot": "squat.bilateral.back",
      "tiers": ["intermediate","advanced"],
      "testType": "1rm",
      "rir": {"start":4,"end":0.5},
      "tierOverrides": {"advanced":{"rir":{"start":3,"end":0.5}}},
      "volume": {"sets":3,"reps":[8,6],"rirStart":3,"rirEnd":1.5,"loadFactor":0.95,"style":"Hypertrophy sets - 3s lowering"},
      "phases": [
        {"sets":4,"reps":6,"share":2,"priority":3,"style":"Accumulation - same depth, controlled lowering"},
        {"sets":5,"reps":4,"share":2,"priority":2,"style":"Drive hard out of the bottom"},
        {"sets":4,"reps":2,"share":1,"priority":1,"style":"Doubles - full reset and brace each rep"}
      ],
      "test": {"sets":1,"reps":1,"pct":0.95,"style":"Build to a max single"}
    },
    "pushPressJerk": {
      "key": "pushPressJerk",
      "label": "Push Press to Jerk",
      "type": "barbell",
      "lift": "pushPress",
      "name": "Push Press",
      "slot": "press.vertical.dynamic",
      "tiers": ["intermediate","advanced","elite"],
      "testType": "1rm",
      "rir": {"start":4,"end":1},
      "phases": [
        {
          "sets": 5,
          "reps": 5,
          "share": 2,
          "priority": 3,
          "style": "Dip straight down, drive through the heels, lock out and hold 1s"
        },
        {"sets":5,"reps":3,"share":2,"priority":2,"style":"Triples - fast dip-drive, press to lockout"},
        {"sets":4,"reps":2,"share":1,"priority":1,"style":"Doubles - reset the rack position each rep"}
      ],
      "test": {"sets":1,"reps":1,"pct":0.95,"style":"Build to a max push press"}
    },
    "snatchTechnical": {
      "key": "snatchTechnical",
      "label": "Positions to Heavy Singles",
      "type": "barbell",
      "lift": "snatch",
      "name": "Snatch",
      "slot": "oly.snatch",
      "tiers": ["intermediate"],
      "testType": "1rm",
      "phases": [
        {
          "sets": 6,
          "reps": 2,
          "pctStart": 0.65,
          "pctEnd": 0.72,
          "share": 2,
          "priority": 3,
          "style": "Hang then floor - finish the pull, fast turnover"
        },
        {
          "sets": 6,
          "reps": 2,
          "pctStart": 0.74,
          "pctEnd": 0.8,
          "share": 2,
          "priority": 2,
          "style": "Doubles from the floor - same bar path every rep"
        },
        {
          "sets": 6,
          "reps": 1,
          "pctStart": 0.82,
          "pctEnd": 0.88,
          "share": 1,
          "priority": 1,
          "style": "Singles - only take what you can catch and stand"
        }
      ],
      "test": {"sets":1,"reps":1,"pct":0.95,"style":"Work up in singles to a max snatch"}
    },
    "cleanJerkHeavy": {
      "key": "cleanJerkHeavy",
      "label": "Heavy Clean & Jerk",
      "type": "barbell",
      "lift": "cleanAndJerk",
      "name": "Clean & Jerk",
      "slot": "oly.cleanAndJerk",
      "tiers": ["advanced","elite"],
      "testType": "1rm",
      "phases": [
        {
          "sets": 5,
          "reps": 2,
          "pctStart": 0.75,
          "pctEnd": 0.8,
          "share": 2,
          "priority": 3,
          "style": "Clean + 2 jerks - jerk from the split, hold the catch"
        },
        {
          "sets": 6,
          "reps": 1,
          "pctStart": 0.82,
          "pctEnd": 0.88,
          "share": 2,
          "priority": 2,
          "style": "Singles - stand the clean tall before you dip"
        },
        {
          "sets": 4,
          "reps": 1,
          "pctStart": 0.89,
          "pctEnd": 0.93,
          "share": 1,
          "priority": 1,
          "style": "Heavy singles - one miss ends the set"
        }
      ],
      "test": {"sets":1,"reps":1,"pct":0.97,"style":"Work up to a max clean & jerk"}
    },
    "snatchHeavy": {
      "key": "snatchHeavy",
      "label": "Heavy Snatch",
      "type": "barbell",
      "lift": "snatch",
      "name": "Snatch",
      "slot": "oly.snatch",
      "tiers": ["advanced","elite"],
      "testType": "1rm",
      "phases": [
        {
          "sets": 6,
          "reps": 2,
          "pctStart": 0.72,
          "pctEnd": 0.78,
          "share": 2,
          "priority": 3,
          "style": "Doubles - consistent bar path"
        },
        {"sets":6,"reps":1,"pctStart":0.8,"pctEnd":0.87,"share":2,"priority":2,"style":"Singles - fast under the bar"},
        {"sets":4,"reps":1,"pctStart":0.88,"pctEnd":0.92,"share":1,"priority":1,"style":"Heavy singles"}
      ],
      "test": {"sets":1,"reps":1,"pct":0.97,"style":"Work up to a max snatch"}
    },
    "squatConcurrent": {
      "key": "squatConcurrent",
      "label": "Heavy EMOM + Back-off",
      "type": "barbell",
      "lift": "squat",
      "name": "Back Squat",
      "slot": "squat.bilateral.back",
      "tiers": ["elite"],
      "testType": "1rm",
      "rir": {"start":2,"end":0},
      "volume": {"sets":2,"reps":[10,8],"rirStart":3,"rirEnd":2,"style":"Strength-endurance - touch and go, no rest at the top"},
      "phases": [
        {"sets":5,"reps":3,"share":2,"priority":3,"format":"emom","emomSec":90,"style":"Every 1:30 - fast triples"},
        {"sets":6,"reps":2,"share":2,"priority":2,"format":"emom","emomSec":90,"style":"Every 1:30 - doubles"},
        {
          "sets": 5,
          "reps": 1,
          "share": 1,
          "priority": 1,
          "format": "emom",
          "emomSec": 120,
          "style": "Every 2:00 - singles, then 1 x 5 at 75%"
        }
      ],
      "test": {"sets":1,"reps":1,"pct":0.95,"style":"Build to a max single"}
    },
    "hyroxSquat": {
      "key": "hyroxSquat",
      "label": "Strength-Endurance to 5RM",
      "type": "barbell",
      "lift": "frontSquat",
      "name": "Front Squat",
      "slot": "squat.bilateral.front",
      "tiers": ["beginner","intermediate","advanced","elite"],
      "testType": "repMax",
      "testReps": 5,
      "rir": {"start":4,"end":1.5},
      "tierOverrides": {
        "beginner": {
          "loadMode": "progression",
          "rir": null,
          "progression": {"model":"linear","stepKg":2.5,"resetAfterMisses":2,"resetFactor":0.9,"startRir":3}
        },
        "intermediate": {"rir":{"start":4,"end":1.5}},
        "advanced": {"rir":{"start":3,"end":1}},
        "elite": {"rir":{"start":3,"end":1.5},"note":"maintenance: sets x 0.75 in weeks with a simulation"}
      },
      "phases": [
        {
          "sets": 3,
          "reps": 10,
          "share": 1,
          "priority": 3,
          "style": "3s lowering - strength-endurance base for lunges and wall balls"
        },
        {"sets":4,"reps":6,"share":2,"priority":2,"style":"Upright torso, drive out of the bottom"},
        {"sets":4,"reps":4,"share":1,"priority":1,"style":"Heavier fours, full depth"}
      ],
      "test": {"sets":1,"reps":5,"pct":0.85,"style":"Test: heaviest clean set of 5"}
    },
    "hyroxHinge": {
      "key": "hyroxHinge",
      "label": "Hinge Strength to 5RM",
      "type": "barbell",
      "lift": "deadlift",
      "name": "Deadlift",
      "slot": "hinge.deadlift",
      "tiers": ["beginner","intermediate","advanced","elite"],
      "testType": "repMax",
      "testReps": 5,
      "rir": {"start":4,"end":1.5},
      "tierOverrides": {
        "beginner": {
          "loadMode": "progression",
          "rir": null,
          "progression": {"model":"linear","stepKg":5,"resetAfterMisses":2,"resetFactor":0.9,"startRir":3}
        },
        "advanced": {"rir":{"start":3,"end":1}}
      },
      "phases": [
        {
          "sets": 3,
          "reps": 8,
          "share": 1,
          "priority": 3,
          "style": "Romanian-style from the top for the first set, then full pulls"
        },
        {"sets":4,"reps":5,"share":2,"priority":2,"style":"Dead stop, brace each rep"},
        {"sets":3,"reps":3,"share":1,"priority":1,"style":"Heavy triples"}
      ],
      "test": {"sets":1,"reps":5,"pct":0.85,"style":"Test: heaviest clean set of 5"}
    }
  },
  "skillBlocks": {
    "pullupStrict": {
      "key": "pullupStrict",
      "label": "Strict Pull-up",
      "type": "skill",
      "name": "Strict Pull-up",
      "slot": "pull.vertical.strict",
      "tiers": ["beginner"],
      "prereq": "None.",
      "graduate": {"metric":"maxStrictPullups","target":3,"next":"kipPullup"},
      "stages": [
        {"share":1,"prescription":"Ring Row 4 x 10 + Negative Pull-up 3 x 3 (5s lowering)"},
        {"share":1,"prescription":"Banded Pull-up 4 x 6 + Negative Pull-up 3 x 3 (5s)"},
        {"share":1,"prescription":"Banded Pull-up 5 x 5 with a lighter band + 2 x max strict"},
        {"share":1,"prescription":"Strict Pull-up singles EMOM 8 min (band if needed)"},
        {"share":1,"prescription":"Strict Pull-up 5 x 2-3"}
      ],
      "test": {"prescription":"Test: max strict pull-ups, dead hang to chin over bar"}
    },
    "kipPullup": {
      "key": "kipPullup",
      "label": "Kipping Pull-up",
      "type": "skill",
      "name": "Kipping Pull-up",
      "slot": "pull.vertical.kipping",
      "tiers": ["beginner","intermediate"],
      "prereq": "3 strict pull-ups (CrossFit asks for strict before kipping).",
      "graduate": {"metric":"maxUnbrokenKipping","target":15,"next":"c2bButterfly"},
      "stages": [
        {"share":1,"prescription":"Kip Swing 5 x 10 + Strict Pull-up 3 x 3"},
        {"share":1,"prescription":"Kip Swing to Strict Pull 5 x 3"},
        {"share":1,"prescription":"Kipping Pull-up EMOM 8 min x 3"},
        {"share":1,"prescription":"Kipping Pull-up 5 x 5 unbroken"},
        {"share":1,"prescription":"Kipping Pull-up 4 x 8 unbroken, 90s rest"}
      ],
      "test": {"prescription":"Test: max unbroken kipping pull-ups"}
    },
    "c2bButterfly": {
      "key": "c2bButterfly",
      "label": "Chest-to-Bar & Butterfly",
      "type": "skill",
      "name": "Chest-to-Bar Pull-up",
      "slot": "pull.chestToBar",
      "tiers": ["intermediate","advanced","elite"],
      "prereq": "10 strict pull-ups and 15 kipping chest-to-bar is the usual coaching bar before butterfly.",
      "stages": [
        {"share":1,"prescription":"Kipping C2B 5 x 5 + Strict C2B 3 x 3"},
        {"share":1,"prescription":"Butterfly drill: 5 x 5 butterfly pull-ups"},
        {"share":1,"prescription":"Butterfly C2B EMOM 10 min x 4"},
        {"share":1,"prescription":"Butterfly C2B 5 x 8 unbroken"},
        {"share":1,"prescription":"Butterfly C2B 4 x 12 unbroken"}
      ],
      "test": {"prescription":"Test: max unbroken chest-to-bar pull-ups"}
    },
    "barMuscleUp": {
      "key": "barMuscleUp",
      "label": "Bar Muscle-up",
      "type": "skill",
      "name": "Bar Muscle-up",
      "slot": "gym.muscleUp.bar",
      "tiers": ["intermediate","advanced"],
      "prereq": "3-5 strict chest-to-bar, 3-5 strict ring dips, 10s straight-bar support hold (CrossFit Open training plan).",
      "graduate": {"metric":"maxUnbrokenBMU","target":5,"next":"ringMuscleUp"},
      "stages": [
        {"share":1,"prescription":"Strict C2B 4 x 3 + Straight-bar Dip 4 x 5 + Top Support 3 x 10s"},
        {"share":1,"prescription":"Kip Swing to Hip-to-Bar 5 x 5 + Banded Transition 4 x 3"},
        {"share":1,"prescription":"Jumping / box-assisted BMU 5 x 3 + BMU negatives 3 x 2"},
        {"share":1,"prescription":"BMU singles EMOM 10 min"},
        {"share":1,"prescription":"BMU 5 x 2-3 unbroken"}
      ],
      "test": {"prescription":"Test: max unbroken bar muscle-ups"}
    },
    "ringMuscleUp": {
      "key": "ringMuscleUp",
      "label": "Ring Muscle-up",
      "type": "skill",
      "name": "Ring Muscle-up",
      "slot": "gym.muscleUp.ring",
      "tiers": ["advanced","elite"],
      "prereq": "Strict chest-to-ring pull-up holding a false grip; strict ring dips.",
      "stages": [
        {"share":1,"prescription":"False-grip Ring Pull-up 4 x 3 + Ring Dip 4 x 6"},
        {"share":1,"prescription":"Low-ring Transition 5 x 5 + Kip Swing 4 x 8"},
        {"share":1,"prescription":"Banded Ring Muscle-up 5 x 3"},
        {"share":1,"prescription":"Ring Muscle-up singles EMOM 10 min"},
        {"share":1,"prescription":"Ring Muscle-up 5 x 3 unbroken"}
      ],
      "test": {"prescription":"Test: max unbroken ring muscle-ups"}
    },
    "hspuFoundation": {
      "key": "hspuFoundation",
      "label": "Handstand Foundations",
      "type": "skill",
      "name": "Pike Push-up",
      "slot": "gym.hspu",
      "tiers": ["beginner"],
      "graduate": {"metric":"wallHold60s","target":1,"next":"hspuSkill"},
      "stages": [
        {"share":1,"prescription":"Push-up 4 x 8 + Plank 3 x 30s"},
        {"share":1,"prescription":"Pike Push-up 4 x 8 + Wall Walk 3 x 1"},
        {"share":1,"prescription":"Box Pike Push-up 4 x 8 + Wall-facing Hold 4 x 20s"},
        {"share":1,"prescription":"Deficit Pike Push-up 4 x 8 + Wall-facing Hold 4 x 30s"},
        {"share":1,"prescription":"Wall-facing Hold 5 x 45s + Negative HSPU 3 x 2"}
      ],
      "test": {"prescription":"Test: longest wall-facing handstand hold"}
    },
    "hspuSkill": {
      "key": "hspuSkill",
      "existing": true,
      "tiers": ["intermediate"],
      "slot": "gym.hspu",
      "graduate": {"metric":"maxStrictHSPU","target":5,"next":"hspuKipping"}
    },
    "hspuKipping": {
      "key": "hspuKipping",
      "label": "Kipping HSPU",
      "type": "skill",
      "name": "Kipping Handstand Push-up",
      "slot": "gym.hspu",
      "tiers": ["advanced"],
      "prereq": "5 strict HSPU.",
      "stages": [
        {"share":1,"prescription":"Strict HSPU 4 x 4 + Kip drill (head on mat, knees to chest, extend) 4 x 5"},
        {"share":1,"prescription":"Kipping HSPU 5 x 5"},
        {"share":1,"prescription":"Kipping HSPU EMOM 10 min x 6"},
        {"share":1,"prescription":"Kipping HSPU 4 x 10 unbroken"},
        {"share":1,"prescription":"Kipping HSPU 3 x 15 unbroken"}
      ],
      "test": {"prescription":"Test: max unbroken kipping HSPU"}
    },
    "handstandWalk": {
      "key": "handstandWalk",
      "label": "Handstand Walk",
      "type": "skill",
      "name": "Handstand Walk",
      "slot": "gym.handstandWalk",
      "tiers": ["advanced","elite"],
      "stages": [
        {"share":1,"prescription":"Freestanding kick-up practice 10 attempts + Wall Shoulder Taps 4 x 10"},
        {"share":1,"prescription":"Handstand Walk 8 x 3 m"},
        {"share":1,"prescription":"Handstand Walk 6 x 7.5 m"},
        {"share":1,"prescription":"Handstand Walk 5 x 15 m"},
        {"share":1,"prescription":"Handstand Walk 4 x 25 m unbroken"}
      ],
      "test": {"prescription":"Test: max unbroken handstand walk distance (m)"}
    },
    "toesToBarBuild": {
      "key": "toesToBarBuild",
      "label": "Toes-to-Bar",
      "type": "skill",
      "name": "Toes-to-Bar",
      "slot": "gym.toesToBar",
      "tiers": ["beginner","intermediate","advanced"],
      "stages": [
        {"share":1,"prescription":"Hanging Knee Raise 4 x 10 + Hollow Hold 3 x 20s"},
        {"share":1,"prescription":"Kip Swing 4 x 10 + Kipping Knee Raise 4 x 8"},
        {"share":1,"prescription":"Toes-to-Bar singles EMOM 8 min x 3"},
        {"share":1,"prescription":"Toes-to-Bar 5 x 6 unbroken"},
        {"share":1,"prescription":"Toes-to-Bar 4 x 12 unbroken"}
      ],
      "test": {"prescription":"Test: max unbroken toes-to-bar"}
    },
    "doubleUnderBuild": {
      "key": "doubleUnderBuild",
      "label": "Double-unders",
      "type": "skill",
      "name": "Double-under",
      "slot": "mono.jumpRope",
      "tiers": ["beginner","intermediate"],
      "stages": [
        {"share":1,"prescription":"Single-under 5 x 60s, tall posture, wrists only"},
        {"share":1,"prescription":"Single-single-double pattern 6 x 60s"},
        {"share":1,"prescription":"Double-under singles practice 10 min"},
        {"share":1,"prescription":"Double-under 6 x 15 unbroken"},
        {"share":1,"prescription":"Double-under 5 x 40 unbroken"}
      ],
      "test": {"prescription":"Test: max unbroken double-unders"}
    },
    "olyTechniqueBeginner": {
      "key": "olyTechniqueBeginner",
      "label": "Olympic Lift Technique",
      "type": "skill",
      "name": "Clean & Snatch Technique",
      "slot": "oly.clean",
      "tiers": ["beginner"],
      "graduate": {"metric":"coachSignOff","target":1,"next":"cleanTechnical"},
      "stages": [
        {"share":1,"prescription":"PVC: Burgener warm-up 3 rounds + Muscle Snatch 3 x 5"},
        {"share":1,"prescription":"Empty bar: Hang Power Clean 5 x 3 + Front Squat 3 x 5"},
        {"share":1,"prescription":"Light: Hang Power Clean 5 x 3 + Hang Power Snatch 5 x 3"},
        {"share":1,"prescription":"Power Clean from the floor 6 x 2, light"},
        {"share":1,"prescription":"Power Clean 5 x 2 + Power Snatch 5 x 2, technique weight"}
      ],
      "test": {"prescription":"Test: heaviest technically clean power clean (no max grinding)"}
    }
  },
  "hyroxStandards": {
    "season": "2026/27 (station loads unchanged from 2025/26)",
    "source": "HYROX 26/27 Singles, Doubles and Relay rulebooks (maintain.hyrox.com/rulebooks/*.pdf)",
    "run": {
      "segments": 8,
      "kmEach": 1,
      "totalKm": 8,
      "note": "Run 1 comes before station 1; Roxzone transitions are timed separately."
    },
    "stations": [
      {"order":1,"key":"skiErg","name":"SkiErg","distanceM":1000},
      {"order":2,"key":"sledPush","name":"Sled Push","distanceM":50,"layout":"4 x 12.5 m","loadIncludesSled":true},
      {"order":3,"key":"sledPull","name":"Sled Pull","distanceM":50,"layout":"4 x 12.5 m","loadIncludesSled":true},
      {"order":4,"key":"burpeeBroadJump","name":"Burpee Broad Jumps","distanceM":80},
      {"order":5,"key":"row","name":"Row","distanceM":1000},
      {"order":6,"key":"farmers","name":"Farmers Carry","distanceM":200,"implement":"2 kettlebells"},
      {"order":7,"key":"sandbagLunges","name":"Sandbag Lunges","distanceM":100},
      {"order":8,"key":"wallBalls","name":"Wall Balls","reps":100}
    ],
    "loadSets": {
      "women": {"sledPush":102,"sledPull":78,"farmersEach":16,"sandbag":10,"wallBall":4,"wallBallTargetM":2.7},
      "men": {"sledPush":152,"sledPull":103,"farmersEach":24,"sandbag":20,"wallBall":6,"wallBallTargetM":3},
      "womenPro": {"sledPush":152,"sledPull":103,"farmersEach":24,"sandbag":20,"wallBall":6,"wallBallTargetM":2.7},
      "menPro": {"sledPush":202,"sledPull":153,"farmersEach":32,"sandbag":30,"wallBall":9,"wallBallTargetM":3}
    },
    "divisions": {
      "womenOpen": {"loadSet":"women","format":"singles"},
      "menOpen": {"loadSet":"men","format":"singles"},
      "womenPro": {"loadSet":"womenPro","format":"singles"},
      "menPro": {"loadSet":"menPro","format":"singles"},
      "doublesWomen": {"loadSet":"women","format":"doubles"},
      "doublesMen": {"loadSet":"men","format":"doubles"},
      "doublesMixed": {
        "loadSet": "men",
        "format": "doubles",
        "note": "Mixed uses the men's (= women's Pro) loads; wall-ball target by the thrower's sex (2.70 m / 3.00 m) - confirm in the Doubles rulebook."
      },
      "doublesWomenPro": {"loadSet":"womenPro","format":"doubles"},
      "doublesMenPro": {"loadSet":"menPro","format":"doubles"},
      "relayWomen": {"loadSet":"women","format":"relay"},
      "relayMen": {"loadSet":"men","format":"relay"},
      "relayMixed": {
        "loadSet": "byAthleteSex",
        "format": "relay",
        "note": "2 women + 2 men; each athlete uses their own sex's Open loads (inferred, confirm)."
      }
    },
    "formats": {
      "singles": "One athlete does all 8 runs and 8 stations.",
      "doubles": "Both partners run every 1 km together; station work split however they like; partners must stay together.",
      "relay": "4 athletes; each runs 2 x 1 km and does the 2 matching stations; order fixed, assignment free."
    },
    "elitePace": {
      "worldRecords": {
        "menPro": "51:59 (A. Roncevic, Warsaw, Apr 2026 - reported)",
        "womenPro": "54:25 (J. Wietrzyk, Warsaw, Apr 2026 - reported)"
      },
      "eliteMedian2024_25": {"men":"57:17","women":"63:22"},
      "proMenTopFinisherSplits": {
        "runAvgPerKm": "3:18",
        "runTotal": "~27:00",
        "skiErg": "3:45",
        "sledPush": "2:24",
        "sledPull": "3:20",
        "burpeeBroadJump": "2:36",
        "row": "3:52",
        "farmers": "1:19",
        "sandbagLunges": "2:55",
        "wallBalls": "3:55",
        "roxzone": "~4:30"
      },
      "proMenMadrid2025Study": {"meanFinish":"69:58","run1KmH":16.13,"run8KmH":13.58,"roxzoneKmH":10.52,"runIntensityPctVT2":84}
    },
    "ageGroupPace": {
      "openFinishAverage": {"men":"~1:30-1:35","women":"~1:38-1:50","hyroxFaqAllFinishers":"~1:30"},
      "stationAverages": {"wallBalls":"5:59","sledPull":"4:53","row":"4:49","sledPush":"2:43"},
      "roxzoneTotal": "7-8 min typical age-grouper vs ~4-5 min elite",
      "timeShare": {"running":"~50-55%","stations":"~38-45%","roxzone":"~5-10%"}
    }
  },
  "crossfitLoads": {
    "note": "RX = CrossFit benchmark standards. Lower tiers are coaching scales (Guessing): the app should let the user edit them.",
    "rx": {
      "thruster": [43,29],
      "powerClean": [61,43],
      "clean": [61,43],
      "snatch": [61,43],
      "deadlift": [102,70],
      "overheadSquat": [43,29],
      "kettlebell": [24,16],
      "wallBall": [9,6],
      "wallBallTargetM": [3.05,2.74],
      "dumbbell": [22.5,15],
      "boxCm": [61,51]
    },
    "byTier": {
      "beginner": {
        "thruster": [25,15],
        "powerClean": [40,25],
        "clean": [40,25],
        "snatch": [30,20],
        "deadlift": [60,40],
        "overheadSquat": [20,15],
        "kettlebell": [16,8],
        "wallBall": [6,4],
        "dumbbell": [12.5,7.5],
        "boxCm": [50,40],
        "pullUp": "ring row or banded",
        "doubleUnder": "2 x single-unders",
        "hspu": "pike push-up"
      },
      "intermediate": {
        "thruster": [35,25],
        "powerClean": [50,35],
        "clean": [50,35],
        "snatch": [40,30],
        "deadlift": [85,60],
        "overheadSquat": [35,25],
        "kettlebell": [20,12],
        "wallBall": [9,6],
        "dumbbell": [17.5,12.5],
        "boxCm": [61,51],
        "pullUp": "kipping",
        "doubleUnder": "double-under",
        "hspu": "box or kipping HSPU"
      },
      "advanced": "rx",
      "elite": {
        "thruster": [52,38],
        "powerClean": [84,57],
        "clean": [84,57],
        "snatch": [70,48],
        "deadlift": [143,100],
        "overheadSquat": [61,43],
        "kettlebell": [32,24],
        "wallBall": [9,6],
        "dumbbell": [32.5,22.5],
        "boxCm": [76,61],
        "pullUp": "chest-to-bar or bar muscle-up",
        "hspu": "strict or deficit"
      }
    }
  },
  "paceKeys": {
    "existing": {"I":"10k pace - 10 s/km","T":"10k pace + 12 s/km","E":"10k pace + 60..85 s/km","G":"goal 10k pace"},
    "new": {
      "R": {
        "formula": "goalHyroxSec * 0.52 / 8 if goal set, else T * 1.10",
        "why": "Pro men ran at ~84% of VT2 speed across runs + Roxzone, ~90% on the 1 km runs alone; running is ~50% of race time."
      },
      "fromFiveK": "If the user enters a 5 km time trial, convert with tenKEquivalent(5, sec) (Riegel) - already in index.html."
    }
  },
  "conditioningTemplates": {
    "hyxThreshold": {
      "sport": "hyrox",
      "type": "run",
      "tags": ["thresholdRun"],
      "paceKeys": ["T","E"],
      "text": "{wu} min easy, then {reps} x {work} @ {T} with {rest} easy jog, then {cd} min easy",
      "tiers": {
        "beginner": [
          {"wu":10,"reps":3,"work":"4 min","rest":"2 min","cd":5},
          {"wu":10,"reps":4,"work":"4 min","rest":"2 min","cd":5},
          {"wu":10,"reps":3,"work":"6 min","rest":"2 min","cd":5},
          {"wu":10,"reps":4,"work":"6 min","rest":"2 min","cd":5},
          {"wu":10,"reps":2,"work":"12 min","rest":"3 min","cd":5}
        ],
        "intermediate": [
          {"wu":12,"reps":5,"work":"5 min","rest":"90 s","cd":8},
          {"wu":12,"reps":6,"work":"5 min","rest":"90 s","cd":8},
          {"wu":12,"reps":4,"work":"8 min","rest":"2 min","cd":8},
          {"wu":12,"reps":5,"work":"8 min","rest":"2 min","cd":8},
          {"wu":12,"reps":3,"work":"12 min","rest":"2 min","cd":8}
        ],
        "advanced": [
          {"wu":15,"reps":6,"work":"1 km","rest":"60 s","cd":10},
          {"wu":15,"reps":8,"work":"1 km","rest":"60 s","cd":10},
          {"wu":15,"reps":5,"work":"2 km","rest":"90 s","cd":10},
          {"wu":15,"reps":4,"work":"3 km","rest":"2 min","cd":10},
          {"wu":15,"reps":3,"work":"4 km","rest":"2 min","cd":10}
        ],
        "elite": [
          {"wu":15,"reps":10,"work":"1 km","rest":"60 s","cd":10},
          {"wu":15,"reps":12,"work":"1 km","rest":"45 s","cd":10},
          {"wu":15,"reps":6,"work":"2 km","rest":"60 s","cd":10},
          {"wu":15,"reps":5,"work":"3 km","rest":"90 s","cd":10},
          {"wu":15,"reps":4,"work":"4 km","rest":"90 s","cd":10}
        ]
      },
      "deload": "10 min easy, 3 x 5 min @ {T} with 2 min jog, 10 min easy",
      "taper": "10 min easy, 2 x 8 min @ {T} with 2 min jog, 4 x 20 s strides, 10 min easy",
      "test": "5 km time trial: 15 min easy + 4 strides, then 5 km as fast as you can hold. Updates {T} {I} {E} {R}."
    },
    "hyxIntervals": {
      "sport": "hyrox",
      "type": "run",
      "tags": ["highImpactRun"],
      "paceKeys": ["I","R","E"],
      "text": "{wu} min easy + 4 strides, then {reps} x {work} @ {pace} with {rest}, then {cd} min easy",
      "tiers": {
        "beginner": [
          {"wu":10,"reps":6,"work":"400 m","pace":"{R}","rest":"90 s walk/jog","cd":5},
          {"wu":10,"reps":8,"work":"400 m","pace":"{R}","rest":"90 s","cd":5},
          {"wu":10,"reps":5,"work":"800 m","pace":"{R}","rest":"2 min","cd":5}
        ],
        "intermediate": [
          {"wu":12,"reps":6,"work":"800 m","pace":"{R}","rest":"90 s","cd":8},
          {"wu":12,"reps":8,"work":"800 m","pace":"{R}","rest":"90 s","cd":8},
          {"wu":12,"reps":5,"work":"1 km","pace":"{I}","rest":"2 min","cd":8},
          {"wu":12,"reps":6,"work":"1 km","pace":"{I}","rest":"2 min","cd":8},
          {"wu":12,"reps":8,"work":"1 km","pace":"{R}","rest":"60 s","cd":8}
        ],
        "advanced": [
          {"wu":15,"reps":6,"work":"1 km","pace":"{I}","rest":"2 min","cd":10},
          {"wu":15,"reps":8,"work":"1 km","pace":"{R}","rest":"60 s","cd":10},
          {"wu":15,"reps":5,"work":"1.2 km","pace":"{I}","rest":"2:30","cd":10},
          {"wu":15,"reps":10,"work":"1 km","pace":"{R}","rest":"45 s","cd":10},
          {"wu":15,"reps":6,"work":"1 km","pace":"{I}","rest":"90 s","cd":10}
        ],
        "elite": [
          {"wu":15,"reps":8,"work":"1 km","pace":"{I}","rest":"90 s","cd":10},
          {"wu":15,"reps":10,"work":"1 km","pace":"{R}","rest":"45 s","cd":10},
          {"wu":15,"reps":6,"work":"1.6 km","pace":"{I}","rest":"2 min","cd":10},
          {"wu":15,"reps":12,"work":"1 km","pace":"{R}","rest":"40 s","cd":10},
          {"wu":15,"reps":8,"work":"1 km","pace":"{I}","rest":"75 s","cd":10}
        ]
      },
      "deload": "10 min easy, 6 x 1 min @ {R} with 1 min jog, 10 min easy",
      "taper": "15 min easy, 4 x 1 km @ {R} with 90 s jog, 10 min easy"
    },
    "hyxLongRun": {
      "sport": "hyrox",
      "type": "run",
      "tags": ["longRun","aerobicEasy"],
      "paceKeys": ["E","R"],
      "text": "{dur} min @ {E}{finish}",
      "tiers": {
        "beginner": [
          {"dur":40,"finish":""},
          {"dur":45,"finish":""},
          {"dur":50,"finish":""},
          {"dur":55,"finish":""},
          {"dur":60,"finish":""}
        ],
        "intermediate": [
          {"dur":55,"finish":""},
          {"dur":60,"finish":""},
          {"dur":70,"finish":""},
          {"dur":75,"finish":""},
          {"dur":80,"finish":", last 10 min @ {R}"}
        ],
        "advanced": [
          {"dur":70,"finish":""},
          {"dur":80,"finish":""},
          {"dur":90,"finish":""},
          {"dur":90,"finish":", last 15 min @ {R}"},
          {"dur":100,"finish":""}
        ],
        "elite": [
          {"dur":90,"finish":""},
          {"dur":100,"finish":""},
          {"dur":110,"finish":""},
          {"dur":110,"finish":", last 20 min @ {R}"},
          {"dur":120,"finish":""}
        ]
      },
      "deload": "{E} for 70% of last week's duration",
      "taper": "{E} for 50-60% of the longest long run"
    },
    "hyxEasyRun": {
      "sport": "hyrox",
      "type": "run",
      "tags": ["aerobicEasy"],
      "paceKeys": ["E"],
      "text": "{dur} min @ {E}{strides}",
      "tiers": {
        "beginner": [{"dur":25,"strides":""},{"dur":30,"strides":""},{"dur":35,"strides":""}],
        "intermediate": [
          {"dur":35,"strides":""},
          {"dur":40,"strides":", then 4 x 20 s strides"},
          {"dur":45,"strides":", then 4 x 20 s strides"}
        ],
        "advanced": [
          {"dur":40,"strides":", then 6 x 20 s strides"},
          {"dur":45,"strides":", then 6 x 20 s strides"},
          {"dur":50,"strides":", then 6 x 20 s strides"}
        ],
        "elite": [
          {"dur":45,"strides":", then 6 x 20 s strides"},
          {"dur":55,"strides":", then 6 x 20 s strides"},
          {"dur":60,"strides":", then 6 x 20 s strides"}
        ]
      }
    },
    "hyxCompromised": {
      "sport": "hyrox",
      "type": "conditioning",
      "tags": ["compromisedRun","sledHeavy","gripVolume"],
      "paceKeys": ["R"],
      "text": "{prescription}",
      "rules": "Keep transitions short - resting between the station and the run removes the point of the session. Run at {R}, not faster.",
      "tiers": {
        "beginner": [
          {"prescription":"4 rounds, 2 min rest: 400 m run @ {R} + 15 Wall Balls @ {L:wallBall}"},
          {
            "prescription": "4 rounds, 2 min rest: 500 m run @ {R} + 25 m Sled Push @ {L:sledPush@75%} + 15 Wall Balls @ {L:wallBall}"
          },
          {
            "prescription": "4 rounds, 90 s rest: 500 m run @ {R} + 250 m Row + 50 m Farmers Carry @ 2 x {L:farmersEach}"
          },
          {
            "prescription": "3 rounds, 90 s rest: 1 km run @ {R} + 25 m Sled Pull @ {L:sledPull@80%} + 20 m Burpee Broad Jumps"
          },
          {
            "prescription": "3 rounds, 90 s rest: 1 km run @ {R} + 25 m Sandbag Lunges @ {L:sandbag} + 25 Wall Balls @ {L:wallBall}"
          }
        ],
        "intermediate": [
          {"prescription":"4 rounds, 90 s rest: 1 km @ {R} + 500 m SkiErg + 25 Wall Balls @ {L:wallBall}"},
          {"prescription":"4 rounds, 60 s rest: 1 km @ {R} + 50 m Sled Push @ {L:sledPush} + 20 m Burpee Broad Jumps"},
          {
            "prescription": "4 rounds, 60 s rest: 1 km @ {R} + 50 m Sled Pull @ {L:sledPull} + 50 m Farmers @ 2 x {L:farmersEach}"
          },
          {
            "prescription": "5 rounds, no rest: 1 km @ {R} + 20 Wall Balls @ {L:wallBall} + 25 m Sandbag Lunges @ {L:sandbag}"
          },
          {"prescription":"4 rounds, 90 s rest: 1 km @ {R} + 50 m Sled Push @ {L:sledPush@110%}"}
        ],
        "advanced": [
          {
            "prescription": "4 rounds, no rest: 1 km @ {R} + 50 m Sled Push @ {L:sledPush@110%} + 50 m Sled Pull @ {L:sledPull}"
          },
          {"prescription":"4 rounds, 2 min rest: 1 km @ {R} + 1000 m Row or SkiErg (alternate) at race effort"},
          {
            "prescription": "3 rounds, 2 min rest: 1 km @ {R} + 40 m Burpee Broad Jumps + 1 km @ {R} + 50 Wall Balls @ {L:wallBall}"
          },
          {
            "prescription": "2 rounds, 4 min rest: 1 km @ {R} + 200 m Farmers @ 2 x {L:farmersEach} + 1 km @ {R} + 100 m Sandbag Lunges @ {L:sandbag}"
          },
          {
            "prescription": "Stations 5-8 at race volume (Row 1000 m, Farmers 200 m, Lunges 100 m, 100 Wall Balls), each after 1 km @ {R}; jog the transitions"
          }
        ],
        "elite": [
          {"prescription":"5 rounds, 60 s rest: 1 km @ {R} + 50 m Sled Push @ {L:sledPush@125%}"},
          {
            "prescription": "5 rounds, 60 s rest: 1 km @ {R} + 50 m Sled Pull @ {L:sledPull@115%} + 20 m Burpee Broad Jumps"
          },
          {
            "prescription": "4 rounds, no rest: 1 km 5 s/km faster than {R} + 500 m SkiErg + 25 Wall Balls @ {L:wallBall}"
          },
          {
            "prescription": "Stations 1-4 at race volume, 1 km @ {R} before each; 10 min easy; then 4 x 1 km @ {I} with 60 s rest"
          },
          {"prescription":"Stations 5-8 at race volume, 1 km 5 s/km faster than {R} before each"}
        ]
      },
      "deload": "3 rounds, 2 min rest: 500 m @ {R} + half the round's station volume at race load",
      "taper": "3 rounds, full recovery: 1 km @ {R} + 25 m Sled Push @ {L:sledPush} + 20 Wall Balls @ {L:wallBall}"
    },
    "hyxSledPush": {
      "sport": "hyrox",
      "type": "conditioning",
      "tags": ["sledHeavy"],
      "text": "{sets} x 50 m Sled Push (4 x 12.5 m) @ {L:sledPush@{pct}}, rest {rest} - low hips, short fast steps",
      "tiers": {
        "beginner": [
          {"sets":4,"pct":"60%","rest":"2 min"},
          {"sets":4,"pct":"70%","rest":"2 min"},
          {"sets":4,"pct":"80%","rest":"2 min"},
          {"sets":4,"pct":"90%","rest":"2 min"},
          {"sets":3,"pct":"100%","rest":"2:30"}
        ],
        "intermediate": [
          {"sets":4,"pct":"80%","rest":"90 s"},
          {"sets":5,"pct":"90%","rest":"90 s"},
          {"sets":4,"pct":"100%","rest":"2 min"},
          {"sets":4,"pct":"110%","rest":"2 min"},
          {"sets":3,"pct":"115%","rest":"2:30"}
        ],
        "advanced": [
          {"sets":5,"pct":"100%","rest":"90 s"},
          {"sets":5,"pct":"110%","rest":"90 s"},
          {"sets":4,"pct":"120%","rest":"2 min"},
          {"sets":4,"pct":"125%","rest":"2 min"},
          {"sets":3,"pct":"130%","rest":"2:30"}
        ],
        "elite": [
          {"sets":6,"pct":"110%","rest":"90 s"},
          {"sets":6,"pct":"120%","rest":"90 s"},
          {"sets":5,"pct":"130%","rest":"2 min"},
          {"sets":5,"pct":"135%","rest":"2 min"},
          {"sets":4,"pct":"140%","rest":"2:30"}
        ]
      },
      "test": "Test: 50 m Sled Push for time at {L:sledPush}"
    },
    "hyxSledPull": {
      "sport": "hyrox",
      "type": "conditioning",
      "tags": ["sledHeavy","gripVolume"],
      "text": "{sets} x 50 m Sled Pull (4 x 12.5 m) @ {L:sledPull@{pct}}, rest {rest} - sit back, long hand-over-hand pulls, walk back fast",
      "tiers": {
        "beginner": [
          {"sets":4,"pct":"60%","rest":"2 min"},
          {"sets":4,"pct":"70%","rest":"2 min"},
          {"sets":4,"pct":"80%","rest":"2 min"},
          {"sets":4,"pct":"90%","rest":"2 min"},
          {"sets":3,"pct":"100%","rest":"2:30"}
        ],
        "intermediate": [
          {"sets":4,"pct":"80%","rest":"90 s"},
          {"sets":4,"pct":"90%","rest":"90 s"},
          {"sets":4,"pct":"100%","rest":"2 min"},
          {"sets":4,"pct":"105%","rest":"2 min"},
          {"sets":3,"pct":"110%","rest":"2:30"}
        ],
        "advanced": [
          {"sets":5,"pct":"100%","rest":"90 s"},
          {"sets":5,"pct":"105%","rest":"90 s"},
          {"sets":4,"pct":"110%","rest":"2 min"},
          {"sets":4,"pct":"115%","rest":"2 min"},
          {"sets":3,"pct":"120%","rest":"2:30"}
        ],
        "elite": [
          {"sets":6,"pct":"100%","rest":"75 s"},
          {"sets":6,"pct":"110%","rest":"90 s"},
          {"sets":5,"pct":"115%","rest":"2 min"},
          {"sets":5,"pct":"120%","rest":"2 min"},
          {"sets":4,"pct":"125%","rest":"2:30"}
        ]
      },
      "test": "Test: 50 m Sled Pull for time at {L:sledPull}"
    },
    "hyxWallBalls": {
      "sport": "hyrox",
      "type": "conditioning",
      "tags": [],
      "text": "{prescription} @ {L:wallBall} to {L:wallBallTargetM} m",
      "tiers": {
        "beginner": [
          {"prescription":"5 x 10 Wall Balls, 60 s rest"},
          {"prescription":"5 x 15 Wall Balls, 60 s rest"},
          {"prescription":"4 x 20 Wall Balls, 60 s rest"},
          {"prescription":"4 x 25 Wall Balls, 45 s rest"},
          {"prescription":"100 Wall Balls for time, rest as needed"}
        ],
        "intermediate": [
          {"prescription":"4 x 25 Wall Balls, 45 s rest"},
          {"prescription":"3 x 35 Wall Balls, 45 s rest"},
          {"prescription":"2 x 50 Wall Balls, 60 s rest"},
          {"prescription":"EMOM 10: 12 Wall Balls"},
          {"prescription":"100 Wall Balls for time"}
        ],
        "advanced": [
          {"prescription":"3 x 35 Wall Balls, 30 s rest"},
          {"prescription":"2 x 50 Wall Balls, 30 s rest"},
          {"prescription":"EMOM 10: 15 Wall Balls"},
          {"prescription":"1 km @ {R}, then 100 Wall Balls for time"},
          {"prescription":"2 rounds: 1 km @ {R} + 50 Wall Balls"}
        ],
        "elite": [
          {"prescription":"2 x 50 Wall Balls, 20 s rest"},
          {"prescription":"EMOM 10: 18 Wall Balls"},
          {"prescription":"1 km @ {R}, then 100 Wall Balls for time"},
          {"prescription":"100 Wall Balls for time, then 1 km @ {R}"},
          {"prescription":"EMOM 12: 20 Wall Balls"}
        ]
      },
      "test": "Test: 100 Wall Balls for time"
    },
    "hyxFarmers": {
      "sport": "hyrox",
      "type": "conditioning",
      "tags": ["gripVolume"],
      "text": "{prescription} with 2 x {L:farmersEach@{pct}}",
      "tiers": {
        "beginner": [
          {"prescription":"4 x 50 m Farmers Carry, 60 s rest","pct":"100%"},
          {"prescription":"3 x 70 m, 60 s rest","pct":"100%"},
          {"prescription":"2 x 100 m, 90 s rest","pct":"100%"},
          {"prescription":"200 m continuous","pct":"100%"}
        ],
        "intermediate": [
          {"prescription":"4 x 50 m, 60 s rest","pct":"125%"},
          {"prescription":"3 x 70 m, 60 s rest","pct":"125%"},
          {"prescription":"2 x 100 m, 60 s rest","pct":"115%"},
          {"prescription":"200 m continuous","pct":"110%"}
        ],
        "advanced": [
          {"prescription":"4 x 50 m, 45 s rest","pct":"135%"},
          {"prescription":"3 x 70 m, 45 s rest","pct":"130%"},
          {"prescription":"200 m continuous","pct":"120%"}
        ],
        "elite": [
          {"prescription":"4 x 50 m, 45 s rest","pct":"150%"},
          {"prescription":"3 x 70 m, 45 s rest","pct":"135%"},
          {"prescription":"200 m continuous","pct":"125%"}
        ]
      }
    },
    "hyxErgThreshold": {
      "sport": "hyrox",
      "type": "conditioning",
      "tags": ["aerobicThreshold"],
      "text": "{reps} x {work} alternating SkiErg / Row at threshold effort (RPE 7, steady split), {rest} easy",
      "tiers": {
        "beginner": [
          {"reps":4,"work":"3 min","rest":"2 min"},
          {"reps":5,"work":"3 min","rest":"2 min"},
          {"reps":4,"work":"4 min","rest":"2 min"}
        ],
        "intermediate": [
          {"reps":5,"work":"4 min","rest":"90 s"},
          {"reps":6,"work":"4 min","rest":"90 s"},
          {"reps":4,"work":"6 min","rest":"2 min"}
        ],
        "advanced": [
          {"reps":6,"work":"4 min","rest":"60 s"},
          {"reps":5,"work":"6 min","rest":"90 s"},
          {"reps":4,"work":"8 min","rest":"2 min"}
        ],
        "elite": [
          {"reps":8,"work":"4 min","rest":"60 s"},
          {"reps":6,"work":"6 min","rest":"60 s"},
          {"reps":5,"work":"8 min","rest":"90 s"}
        ]
      },
      "test": "Test: 1000 m SkiErg for time, 10 min easy, 1000 m Row for time"
    },
    "hyxErgEasy": {
      "sport": "hyrox",
      "type": "conditioning",
      "tags": ["aerobicEasy"],
      "text": "{dur} min easy on bike, row or ski (Zone 2, nose breathing)",
      "tiers": {
        "beginner": [{"dur":20},{"dur":30}],
        "intermediate": [{"dur":30},{"dur":40}],
        "advanced": [{"dur":40},{"dur":50}],
        "elite": [{"dur":45},{"dur":60}]
      }
    },
    "hyxSim": {
      "sport": "hyrox",
      "type": "conditioning",
      "tags": ["raceSim"],
      "text": "{prescription}",
      "tiers": {
        "beginner": [
          {
            "prescription": "Half simulation: 4 x (1 km @ {R} + stations 5-8 at race volume and your division loads). Log total time and each split."
          }
        ],
        "intermediate": [
          {
            "prescription": "Half simulation (stations 1-4 or 5-8, alternate each block) at race volume and loads. Log splits."
          }
        ],
        "advanced": [
          {
            "prescription": "Full simulation at race loads, no sooner than 3 weeks before a race. Otherwise half simulation at goal pace."
          }
        ],
        "elite": [
          {
            "prescription": "Full simulation or 2 x half simulation 20 min apart at goal pace; not within 10 days of a race."
          }
        ]
      },
      "test": "Benchmark: the simulation itself - total time, run splits, station splits, Roxzone time"
    },
    "hyxRaceWeek": {
      "sport": "hyrox",
      "type": "conditioning",
      "tags": ["aerobicEasy"],
      "text": "Race week: day 1 - 30 min easy + 4 x 1 min @ {R}; day 3 - 20 min easy + 4 strides + 20 Wall Balls + 2 x 12.5 m Sled Push at race load; day before - rest or 15 min easy; race."
    },
    "cfSprintCouplet": {
      "sport": "crossfit",
      "type": "conditioning",
      "tags": ["glycolytic"],
      "text": "For time ({cap} cap): {scheme} {mvA} @ {L:A} and {mvB}",
      "rotation": [
        {"mvA":"Thruster","A":"thruster","mvB":"{mv:pull.vertical}"},
        {"mvA":"Power Clean","A":"powerClean","mvB":"Bar-facing Burpee"},
        {"mvA":"Wall Ball","A":"wallBall","mvB":"{mv:pull.chestToBar}"},
        {"mvA":"DB Snatch (alternating)","A":"dumbbell","mvB":"Box Jump Over"},
        {"mvA":"Deadlift","A":"deadlift","mvB":"{mv:gym.hspu}"}
      ],
      "tiers": {
        "beginner": {
          "scheme": "15-12-9",
          "cap": "8 min",
          "effort": "Fast but in sets of 5 or fewer - stop 2 reps before you'd have to"
        },
        "intermediate": {"scheme":"21-15-9","cap":"8 min","effort":"Hard, few breaks"},
        "advanced": {"scheme":"21-15-9","cap":"6 min","effort":"Unbroken or one break per round"},
        "elite": {"scheme":"21-15-9","cap":"5 min","effort":"Unbroken"}
      }
    },
    "cfMediumTriplet": {
      "sport": "crossfit",
      "type": "conditioning",
      "tags": ["glycolytic"],
      "text": "AMRAP {dur} min: {nA} {mvA}, {nB} {mvB}, {cal} cal {mvC}",
      "rotation": [
        {"mvA":"Kettlebell Swing","mvB":"{mv:gym.toesToBar}","mvC":"Row"},
        {"mvA":"Wall Ball","mvB":"Burpee","mvC":"Bike"},
        {"mvA":"Hang Power Clean","mvB":"{mv:pull.vertical}","mvC":"SkiErg"},
        {"mvA":"Front Squat","mvB":"{mv:gym.hspu}","mvC":"Row"}
      ],
      "tiers": {
        "beginner": {"dur":10,"nA":10,"nB":8,"cal":8,"effort":"RPE 7 - steady, not all-out"},
        "intermediate": {"dur":12,"nA":15,"nB":10,"cal":12,"effort":"RPE 8"},
        "advanced": {"dur":14,"nA":15,"nB":12,"cal":15,"effort":"RPE 9"},
        "elite": {"dur":15,"nA":20,"nB":15,"cal":18,"effort":"Competition pace"}
      }
    },
    "cfLongChipper": {
      "sport": "crossfit",
      "type": "conditioning",
      "tags": ["aerobicThreshold"],
      "text": "{rounds} rounds for time ({cap} cap) at a pace you could hold for an hour: {mono}, {nA} {mvA}, {nB} {mvB}",
      "rotation": [
        {"mono":"400 m Run","mvA":"Kettlebell Swing","mvB":"{mv:pull.vertical}"},
        {"mono":"500 m Row","mvA":"Wall Ball","mvB":"Toes-to-Bar"},
        {"mono":"20 cal Bike","mvA":"DB Box Step-up","mvB":"Push-up"},
        {"mono":"400 m Run","mvA":"Deadlift @ {L:deadlift@60%}","mvB":"Burpee"}
      ],
      "tiers": {
        "beginner": {"rounds":3,"cap":"25 min","nA":12,"nB":8},
        "intermediate": {"rounds":4,"cap":"30 min","nA":15,"nB":12},
        "advanced": {"rounds":5,"cap":"30 min","nA":20,"nB":15},
        "elite": {"rounds":5,"cap":"28 min","nA":25,"nB":20}
      },
      "note": "If the mono is a run, the session also gets thresholdRun for the rules."
    },
    "cfEngineIntervals": {
      "sport": "crossfit",
      "type": "conditioning",
      "tags": ["aerobicThreshold"],
      "text": "{reps} x {work} {modality} at threshold (RPE 7, hold the same pace every interval), {rest} easy",
      "tiers": {
        "beginner": [
          {"reps":4,"work":"3 min","modality":"Bike or Row","rest":"2 min"},
          {"reps":5,"work":"3 min","modality":"Bike or Row","rest":"2 min"},
          {"reps":4,"work":"4 min","modality":"Row","rest":"2 min"},
          {"reps":5,"work":"4 min","modality":"Bike","rest":"2 min"}
        ],
        "intermediate": [
          {"reps":5,"work":"4 min","modality":"Row","rest":"90 s"},
          {"reps":6,"work":"4 min","modality":"Bike","rest":"90 s"},
          {"reps":4,"work":"6 min","modality":"Row/Bike/Ski rotating","rest":"2 min"},
          {"reps":5,"work":"6 min","modality":"Row/Bike/Ski rotating","rest":"2 min"}
        ],
        "advanced": [
          {"reps":6,"work":"4 min","modality":"Row/Bike/Ski rotating","rest":"60 s"},
          {"reps":5,"work":"6 min","modality":"Row/Bike/Ski rotating","rest":"90 s"},
          {"reps":4,"work":"8 min","modality":"Row/Bike/Ski rotating","rest":"2 min"},
          {"reps":3,"work":"12 min","modality":"Row/Bike/Ski rotating","rest":"2 min"}
        ],
        "elite": [
          {"reps":8,"work":"4 min","modality":"Row/Bike/Ski rotating","rest":"60 s"},
          {"reps":6,"work":"6 min","modality":"Row/Bike/Ski rotating","rest":"60 s"},
          {"reps":5,"work":"8 min","modality":"Row/Bike/Ski rotating","rest":"90 s"},
          {"reps":4,"work":"12 min","modality":"Row/Bike/Ski rotating","rest":"2 min"}
        ]
      },
      "test": "Test: 2000 m Row for time"
    },
    "cfZone2Long": {
      "sport": "crossfit",
      "type": "conditioning",
      "tags": ["aerobicEasy"],
      "text": "{dur} min Zone 2, {modalities} - you can talk in full sentences",
      "tiers": {
        "beginner": [
          {"dur":30,"modalities":"bike or row"},
          {"dur":35,"modalities":"bike or row"},
          {"dur":40,"modalities":"bike, row, ski"},
          {"dur":45,"modalities":"bike, row, ski"}
        ],
        "intermediate": [
          {"dur":40,"modalities":"row/bike/ski 10 min each"},
          {"dur":45,"modalities":"row/bike/ski"},
          {"dur":50,"modalities":"row/bike/ski/run"},
          {"dur":60,"modalities":"row/bike/ski/run"}
        ],
        "advanced": [
          {"dur":50,"modalities":"mixed"},
          {"dur":60,"modalities":"mixed"},
          {"dur":70,"modalities":"mixed"},
          {"dur":75,"modalities":"mixed"}
        ],
        "elite": [{"dur":60,"modalities":"mixed"},{"dur":75,"modalities":"mixed"},{"dur":90,"modalities":"mixed"}]
      }
    },
    "cfSprintIntervals": {
      "sport": "crossfit",
      "type": "conditioning",
      "tags": ["glycolytic"],
      "text": "{reps} x {work} max effort {modality}, {rest} easy",
      "tiers": {
        "beginner": [
          {"reps":6,"work":"20 s","modality":"Bike","rest":"1:40"},
          {"reps":8,"work":"20 s","modality":"Bike","rest":"1:40"}
        ],
        "intermediate": [
          {"reps":8,"work":"20 s","modality":"Bike","rest":"1:40"},
          {"reps":8,"work":"30 s","modality":"Bike or Row","rest":"1:30"}
        ],
        "advanced": [
          {"reps":10,"work":"30 s","modality":"Bike or Row","rest":"1:30"},
          {"reps":8,"work":"45 s","modality":"Bike or Row","rest":"1:45"}
        ],
        "elite": [
          {"reps":10,"work":"45 s","modality":"Bike/Row/Ski","rest":"1:15"},
          {"reps":12,"work":"30 s","modality":"Bike/Row/Ski","rest":"1:00"}
        ]
      }
    },
    "cfGymnasticsEMOM": {
      "sport": "crossfit",
      "type": "conditioning",
      "tags": ["gymnasticsVolume","glycolytic"],
      "text": "EMOM {dur} min: odd - {nA} {mvA}; even - {nB} {mvB}",
      "rotation": [
        {"mvA":"{mv:pull.vertical}","mvB":"{mv:gym.hspu}"},
        {"mvA":"{mv:gym.toesToBar}","mvB":"Burpee"},
        {"mvA":"{mv:gym.muscleUp.bar}","mvB":"{cal} cal Bike"}
      ],
      "tiers": {
        "beginner": {"dur":10,"nA":5,"nB":6,"cal":8},
        "intermediate": {"dur":12,"nA":8,"nB":8,"cal":10},
        "advanced": {"dur":16,"nA":10,"nB":10,"cal":12},
        "elite": {"dur":20,"nA":12,"nB":12,"cal":15}
      },
      "note": "Movement names come from the user's skillsByTier level - beginners get ring rows and pike push-ups."
    },
    "cfBarbellCycling": {
      "sport": "crossfit",
      "type": "conditioning",
      "tags": ["glycolytic","gripVolume"],
      "text": "{rounds} rounds, rest {rest}: {reps} touch-and-go {mv} @ {pct:{lift}@{p}}",
      "rotation": [
        {"mv":"Power Clean","lift":"clean"},
        {"mv":"Thruster","lift":"frontSquat"},
        {"mv":"Power Snatch","lift":"snatch"},
        {"mv":"Deadlift","lift":"deadlift"}
      ],
      "tiers": {
        "beginner": [{"rounds":4,"rest":"2 min","reps":5,"p":0.5},{"rounds":5,"rest":"2 min","reps":5,"p":0.5}],
        "intermediate": [
          {"rounds":5,"rest":"90 s","reps":6,"p":0.55},
          {"rounds":5,"rest":"90 s","reps":8,"p":0.55},
          {"rounds":6,"rest":"75 s","reps":8,"p":0.6}
        ],
        "advanced": [
          {"rounds":6,"rest":"75 s","reps":8,"p":0.6},
          {"rounds":6,"rest":"60 s","reps":10,"p":0.6},
          {"rounds":5,"rest":"60 s","reps":10,"p":0.65}
        ],
        "elite": [
          {"rounds":6,"rest":"60 s","reps":10,"p":0.65},
          {"rounds":6,"rest":"45 s","reps":12,"p":0.65},
          {"rounds":5,"rest":"45 s","reps":12,"p":0.7}
        ]
      },
      "note": "Replaces the old Saturday 'Barbell Complex Cycling' (index.html line 447-450): it now has a load, a score and a progression."
    },
    "cfCompSim": {
      "sport": "crossfit",
      "type": "conditioning",
      "tags": ["raceSim"],
      "text": "Event 1: {e1}. Rest 20-30 min. Event 2: {e2}. Rest 20-30 min. Event 3: {e3}.",
      "rotation": [
        {
          "e1": "Max clean & jerk in 6 min",
          "e2": "For time: 30-20-10 Wall Balls + Bar Muscle-ups (8 min cap)",
          "e3": "2 km Row + 50 Burpees for time"
        },
        {"e1":"5 km Run for time","e2":"1RM Snatch in 10 min","e3":"Grace"}
      ],
      "tiers": {"advanced":{},"elite":{}}
    }
  },
  "crossfitBenchmarks": {
    "rotationRule": "Each block's test week uses one benchmark from the list after the previous block's; also alternate an engine test (2000 m Row or 5 km Run) block to block.",
    "list": [
      {"key":"fran","name":"Fran","rx":"21-15-9 Thrusters (43/29 kg) + Pull-ups, for time","region":"engine"},
      {"key":"grace","name":"Grace","rx":"30 Clean & Jerks (61/43 kg) for time","region":"lower"},
      {
        "key": "helen",
        "name": "Helen",
        "rx": "3 rounds: 400 m Run, 21 KB Swings (24/16 kg), 12 Pull-ups",
        "region": "engine"
      },
      {"key":"diane","name":"Diane","rx":"21-15-9 Deadlifts (102/70 kg) + Handstand Push-ups","region":"lower"},
      {"key":"isabel","name":"Isabel","rx":"30 Snatches (61/43 kg) for time","region":"lower"},
      {"key":"karen","name":"Karen","rx":"150 Wall Balls (9/6 kg) for time","region":"engine"},
      {"key":"jackie","name":"Jackie","rx":"1000 m Row, 50 Thrusters (20/15 kg), 30 Pull-ups","region":"engine"},
      {"key":"annie","name":"Annie","rx":"50-40-30-20-10 Double-unders + Sit-ups","region":"engine"},
      {"key":"cindy","name":"Cindy","rx":"AMRAP 20: 5 Pull-ups, 10 Push-ups, 15 Air Squats","region":"engine"},
      {"key":"nancy","name":"Nancy","rx":"5 rounds: 400 m Run, 15 Overhead Squats (43/29 kg)","region":"engine"}
    ],
    "scaling": "Beginner: scale loads per crossfitLoads.byTier.beginner and movements per skillsByTier; intermediate: near-RX; advanced/elite: RX (elite may add the 'heavy' variant).",
    "strengthTests": "Test week lifts per block: beginner repMax (3RM/5RM); intermediate+ 1RM; olympic lifts 1RM in a 15-min window."
  },
  "movementSlots": [
    "squat.bilateral.back",
    "squat.bilateral.front",
    "squat.overhead",
    "squat.goblet",
    "hinge.deadlift",
    "hinge.rdl",
    "hinge.hipThrust",
    "hinge.kbSwing",
    "lunge.loaded",
    "legs.unilateral",
    "press.vertical.strict",
    "press.vertical.dynamic",
    "press.horizontal",
    "pull.vertical.strict",
    "pull.vertical.weighted",
    "pull.vertical.kipping",
    "pull.chestToBar",
    "pull.horizontal",
    "oly.clean",
    "oly.snatch",
    "oly.cleanAndJerk",
    "gym.hspu",
    "gym.handstandWalk",
    "gym.muscleUp.bar",
    "gym.muscleUp.ring",
    "gym.toesToBar",
    "gym.ropeClimb",
    "mono.run",
    "mono.row",
    "mono.ski",
    "mono.bike",
    "mono.jumpRope",
    "sled.push",
    "sled.pull",
    "carry.farmers",
    "throw.wallBall",
    "jump.burpeeBroad",
    "jump.box",
    "core.antiExtension",
    "core.antiRotation",
    "core.flexion",
    "mobility"
  ],
  "noWeightPatternAdditions": {
    "add": [
      "jog",
      "sprint",
      "stride",
      "shuttle",
      "rope climb",
      "legless",
      "wall walk",
      "l-sit",
      "kip swing",
      "hollow rock",
      "ghd",
      "jumping lunge",
      "walking lunge",
      "air runner",
      "assault runner",
      "dead bug",
      "bird dog"
    ],
    "fix": "Match on word boundaries: the substring 'row' currently matches 'throw' and 'renegade row'; 'run' matches 'crunch'."
  }
}
```

---

## Open questions for the product owner

1. **Hyrox division at onboarding.** Ask division and sex, defaulting to Open. Also ask for a goal time, which sets `{R}`, and whether they race doubles or relay. In doubles a partner splits the station work, so the spec trains full station volume anyway. [Guessing]
2. **Race date.** Is a single race date enough, or do users need several races a season (A and B races, with a short taper for B races)?
3. **Sex.** Needed for Hyrox loads and CrossFit RX loads. Are we allowed to ask, or should the user pick a load set directly?
4. **Equipment.** Many users have no sled, SkiErg or GHD. The substitution library needs a "no sled" fallback, and the rules treat substitutes with the same tags.
5. **Tier assignment.** Self-selected from the `entry` text, or worked out from logged 1RMs and 5 km times? Should the app suggest a tier change after a test?
6. **Existing users.** Should the old `crossfit` state move to `crossfitClass` (D10), or should everyone move to the new full `crossfit` program?
7. **Doubles in the UI.** Elite templates use AM/PM parts. Does the Today screen show two cards per day, or one card with sections?
8. **"Alexander Rød".** Did the brief mean Alexander Rončević? I found no sources for the former.

---

## Sources

**Official and organisation sources:**
- HYROX 26/27 Singles, Doubles and Relay rulebooks:
  - https://maintain.hyrox.com/rulebooks/HYROX_RulebookSingles_EN.pdf
  - https://maintain.hyrox.com/rulebooks/HYROX_RulebookDoubles_EN.pdf
  - https://maintain.hyrox.com/rulebooks/HYROX_RulebookRelay_EN.pdf
  - Index page: https://hyrox.com/rulebook/
- HYROX "The Fitness Race": https://hyrox.com/the-fitness-race/
- HYROX athlete guide (Roxzone): https://hyroxdach.com/wp-content/uploads/2023/04/ENG_Athlete-Guide_Cologne.pdf
- HYROX 365 overview: https://roxlyfe.com/hyrox-365/
- HYROX 365 ecosystem: https://athletechnews.com/hyrox-launches-training-ecosystem-for-gyms-worldwide/
- ROXFIT App Store listing: https://apps.apple.com/app/roxfit/6476465403
- Glassman, "A Theoretical Template for CrossFit's Programming" (2003): https://library.crossfit.com/free/pdf/06_03_CF_Template.pdf
- CrossFit, Ask a Coach on Zone 2: https://www.crossfit.com/pro-coach/ask-a-coach-zone-2
- CrossFit, strict pull-up before kipping: https://crossfit.com/pro-coach/ask-a-coach-strict-pull-up-before-kipping
- CrossFit Open training plan, bar muscle-up: https://www.crossfit.com/wp-content/uploads/2025/10/30140558/CAP_Open_Training_Plans_03_BMU_20251027_R1.pdf
- CrossFit, developing a muscle-up: https://www.crossfit.com/pro-coach/developing-a-muscle-up
- HWPO, days per week: https://intercom.help/hwpo-training/en/articles/5973660-how-many-days-per-week-is-the-program
- HWPO, session length: https://intercom.help/hwpo-training/en/articles/5973657-how-long-does-the-programming-take-each-day
- Mayhem FAQ: https://mayhemnation.com/pages/faq-edit
- Mayhem competitor subscription (Rogue): https://www.roguefitness.com/mayhem-athlete-competitor-subscription
- PRVN60: https://marketplace.trainheroic.com/workout-plan/team/prvn60
- PRVN Masters: https://marketplace.trainheroic.com/workout-plan/team/prvn-masters
- Invictus Athlete: https://invictusfitness.com/athlete
- Invictus competition programming: https://crossfitinvictus.com/category/invictus-competition-program
- TTT Compete: https://marketplace.trainheroic.com/workout-plan/team/ttt-compete
- TTT Affiliate: https://wodify.com/workout-marketplace/training-think-tank-affiliate
- Brute: https://train.strivee.app/p/brute
- CompTrain and Bergeron, 5 programming concepts: https://newdev.boxrox.com/?p=58553
- The Barbell Spin, Bergeron and Sager: https://blubrry.com/thebarbellspin/98846351/ben-bergeron-and-cole-sager-on-the-new-era-of-comptrain

**Athletes, coaches and data (secondary):**
- Tim Wenisch:
  - https://mensfitness.co.uk/features/tim-wenisch/
  - https://johngetstrong.substack.com/p/how-tim-wenisch-trained-to-win-the
  - https://boxlifemagazine.com/hyrox-champ-training-plan/
- Rončević:
  - https://www.redbull.com/int-en/alexander-roncevic-hyrox-training-secrets
  - https://roxlyfe.com/alex-roncevic-profile/
- Weeks:
  - https://morningchalkup.com/2025/02/28/champ-and-mom-lauren-weeks-trains-for-worlds/
  - https://www.t3.com/active/4-elite-athletes-share-their-best-advice-to-prepare-for-a-hyrox
- Jacoby:
  - https://boxlifemagazine.com/hyrox-training-secrets/
  - https://gymnation.com/blogs/meg-jacoby-shares-hyrox-training-secrets
- McIntyre: https://mensfitness.co.uk/fitness/hunter-mcintyre
- Medeiros: https://www.yahoo.com/lifestyle/justin-medeiros-getting-ready-defend-152100435.html
- Toomey: https://www.yahoo.com/lifestyle/watch-crossfit-legend-tia-clair-152700338.html
- 3 days a week for Hyrox (Lousa): https://www.redbull.com/int-en/hyrox-training-3-days-per-week
- Compromised running:
  - https://roxlyfe.com/your-guide-to-compromised-running/
  - https://www.redbull.com/us-en/how-to-master-compromised-running-for-hyrox
- Taper:
  - https://roxlyfe.com/how-to-taper-training-for-hyrox/
  - https://www.trainingpeaks.com/blog/endurance-coaching-tapering-faqs
- Running volume plans:
  - https://www.trainingpeaks.com/training-plans/other/fitness/tp-601718/hyrox-race-training-plan-intermediate-12-week-5-6-5-hrs-per-week
  - https://www.trainingpeaks.com/training-plans/other/fitness/tp-390962/hyrox-level-1-intro-open
- Splits and records:
  - https://hyroxdatalab.com/articles/hyrox-world-records
  - https://hyroxdatalab.com/articles/hyrox-season-8-trends
  - https://roxlyfe.com/hyrox-from-average-to-elite/
  - https://www.redbull.com/int-en/hyrox-world-records-rankings
  - https://hybridfitnessmedia.com/2025/02/26/hyrox-latest-world-records/
- Rule changes 26/27: https://roxgrit.com/hyrox-rule-changes-2026-2027/

**Peer-reviewed (retrieved from PubMed):**
- Brandt T et al. 2025, Front Physiol: https://doi.org/10.3389/fphys.2025.1519240
- Rappelt L et al. 2026, Front Physiol: https://doi.org/10.3389/fphys.2026.1847569
- Gutiérrez-Hellín J et al. 2026, IJSPP: https://doi.org/10.1123/ijspp.2026-0098
- Chittenden E et al. 2026, Front Sports Act Living: https://doi.org/10.3389/fspor.2026.1937574
- Fernández-Navarrete I et al. 2026, J Sports Med Phys Fitness: https://doi.org/10.23736/S0022-4707.26.17926-2
- Fernández-Navarrete I et al. 2026, Res Q Exerc Sport (participation): https://doi.org/10.1080/02701367.2025.2584226
- Martínez-Gómez R et al. 2020, IJERPH: https://doi.org/10.3390/ijerph17103699
- Butcher SJ et al. 2015, Open Access J Sports Med: https://doi.org/10.2147/OAJSM.S88265
- Meier N et al. 2023, Sports: https://doi.org/10.3390/sports11060112
- Martinho DV et al. 2024, BMC Sports Sci Med Rehabil: https://doi.org/10.1186/s13102-024-00986-3
- Rodríguez MÁ et al. 2022, Phys Sportsmed: https://doi.org/10.1080/00913847.2020.1864675
- Bosquet L et al. 2007, Med Sci Sports Exerc: https://doi.org/10.1249/mss.0b013e31806010e0
- Wilson JM et al. 2012, J Strength Cond Res: https://doi.org/10.1519/JSC.0b013e31823a3e2d
- Schumann M et al. 2022, Sports Med: https://doi.org/10.1007/s40279-021-01587-7
- Eddens L et al. 2018, Sports Med: https://doi.org/10.1007/s40279-017-0784-1
- Moesgaard L et al. 2022, Sports Med: https://doi.org/10.1007/s40279-021-01636-1
- Bell L et al. 2023, Sports Med Open: https://doi.org/10.1186/s40798-023-00633-0
