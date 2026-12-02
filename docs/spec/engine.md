# Iron Log program engine spec

Status: v1, single source of truth for the program generator. Data lives in `docs/spec/program-data/*.json`; `docs/spec/validate-program-data.mjs` checks it; `docs/spec/engine-vectors.json` holds test vectors from a reference implementation. Where this file and a research doc disagree, this file wins.

Conventions used below:

- Tiers, in order: `beginner` (0), `intermediate` (1), `advanced` (2), `elite` (3). `tierIndex(t)` is that number.
- Weekdays are numbers `0 = Monday ... 6 = Sunday`. Dates are local calendar dates `YYYY-MM-DD`.
- kg only. `round(x, step) = Math.round(x / step) * step`; ties round up (JS `Math.round`).
- "gap" between two sessions = whole days from the first to the second (see §b.3).
- `[Guessing]` marks a constant with no strong source. Change it in data, not code.

---

## Decisions

Each line: the decision, then why. Research docs: SH = strength-hypertrophy.md, CF = crossfit-hyrox.md, HY = hybrid-running.md, LIB = exercise-library.md.

| # | Decision | Reason |
|---|---|---|
| D1 | Program keys: `crossfit` (full), `crossfitClass` (supplement), `hyrox`, `powerlifting`, `strength` (SH's `strengthHypertrophy`), `hybrid` (old `athlete`). | PLAN fixes `crossfit` / `crossfitClass`; short stable keys for the rest. |
| D2 | One week-code alphabet: `W` build, `D` deload/cutback, `T` taper/peak, `X` test, `R` race. CF `L`→`W`, CF `P`→`T`, HY `B`→`W`, HY `C`→`D`, HY `|T`→`X`. | Three docs used three alphabets for the same five ideas. |
| D3 | Week-layout source per program: `powerlifting`/`strength` = SH `weekLayouts`; `crossfit`/`crossfitClass`/`hyrox` = CF `lightWeekPlans.standard`; `hyrox` with a race date inside the block = CF `racePeaked`; `hybrid` = HY `buildWeekPlan` (max 3 build weeks in a row, all tiers). Tables are copied into each program file as `weekLayouts`. | Each doc's table was tuned to its own sport; merging them would change all of them. |
| D4 | Phase distribution: HY's fixed `distributeWeeks` (§e.2) everywhere, ties go to the later phase. SH's illustrative allocations (e.g. plWeekly 12 wk = 4/4/1) are replaced by the formula's output (3/4/2). | The old app bug dropped peak phases; one formula, tested once. SH tables were hand-filled and inconsistent with its own formula. |
| D5 | When a block has more phases than build weeks, keep the last (peak) phase always, then by `priority` (CF) or latest-first. | Owner requirement: peak phases always appear. |
| D6 | RIR per week: a phase's own `rir {start,end}` wins; otherwise the block-level curve `rir = start - (start - end) * t^1.5` (old app). | Keeps old blocks identical for migrated users; SH phases already carry ramps. |
| D7 | Deload/taper numbers stay per program (`weekTypes` in each program file), not unified. | SH deload (sets x0.5, RIR +3) and CF deload (x0.6, RIR +3, conditioning x0.6) target different session mixes. |
| D8 | ONE load table: RTS percentages up to 10 reps-to-failure, Epley tail beyond (§d.1). | SH and LIB use RTS; the old inverse-Epley prescribed ~3% light at 1-2 reps (REVIEW). Epley is fine past 10. |
| D9 | One fatigue-tag set of 26 tags (§b.1) and one rule set (§b.2). Research tags with no rule attached were dropped. | Three docs had 17+17+8 overlapping tags. |
| D10 | Two heavy-lower days in a row is BLOCKED for every tier (A01). | PLAN gives exactly this example. CF let advanced/elite only warn; HY warned. Owner wins. |
| D11 | Heavy hinge spacing: block under 48 h, warn under 72 h (A02). | CF said 48 h, SH said 72 h. 72 h as a hard rule broke 5-day templates. |
| D12 | HY rule "lower-body strength before key run" (A12) applies to every program. CF "strength before running on the same day" applies only to strength-then-easy work. | HY's evidence is specific (interference); CF's same-day order rule is about session order, not recovery. |
| D13 | HY R2 "same-day run then lift less than 3 h apart" is dropped. AM/PM bouts are at least 3 h apart by definition; order within a day comes from `sameDayOrder`. | The app has no clock times for bouts. |
| D14 | Hybrid uses `min(strengthTier, runTier)` for templates, day limits and rule severities; strength prescriptions use the strength tier, run doses the run tier. | Templates must satisfy both sports' recovery rules. |
| D15 | Hyrox runs stay CF stage lists (pace keys from VDOT); hybrid runs use HY's dose model. Both read the same VDOT paces (§d.6). | Different sports, same physiology for paces. |
| D16 | CF's Hyrox race-pace token `{R}` is renamed `{HR}`. | Clashes with Daniels R (repetition pace). |
| D17 | Beginners in every program run ONE linear-progression state machine (§d.2) with program-specific stages. | SH, CF and HY had three LP variants with the same rules. |
| D18 | Role rules (heavy/medium/light/volume/test) come from SH; CF/HY `speed` role = `medium`. Old `roleRir` (+2/+4) is retired. | SH's are explicit and capped; old values gave light days at RIR 4-6 for elite. |
| D19 | Training max = smoothed, capped, can fall (§f). No automatic raise from Epley on a working set. Tests set it directly. | REVIEW: old auto-raise inflated maxes; SH autoregulation rules. |
| D20 | Variation slots (pause squat, close-grip bench...) keep their own max; first value from LIB ratio, else parent TM x `loadFactor`, flagged estimate. | PLAN: every exercise keeps its own max. |
| D21 | PL bench default exercise = `bench-press`, with a competition pause cue on heavy and test sets. | Migrated `bench` maxes apply directly; LIB lists both as competition lifts. |
| D22 | Swap scopes: `program` (everywhere), `session` (this session every week), `today` (this date only). Precedence today > session > program > default. | PLAN: swap applies everywhere with per-day override. `session` scope covers "only on Fridays". |
| D23 | Ids carry no weekday: `${program}:${sessionKey}:${partId}`. | PLAN. |
| D24 | Old `crossfit` users go to `crossfitClass` with `templateSet: "classic"`, a like-for-like copy of their old week, old blocks and accessories. Rules run in warn-only mode for `classic`. | PLAN: like-for-like. The old week breaks some new rules (e.g. heavy deadlift Friday then complex Saturday). |
| D25 | Week boundary: Sunday 23:00 local. Week id = date of the Monday of the new week. Week arithmetic uses calendar dates, never milliseconds (DST safe). | Old app used two boundaries (REVIEW). |
| D26 | Test-week mapping modes: `heavyBecomesTest` (powerlifting, strength, crossfitClass), `firstSessions` (crossfit), `byEntry` (hyrox, hybrid). | Matches each doc's test design. |
| D27 | No hard-coded default maxes (old 120/100/140/60). Starting TM = user entry, else tier/bodyweight/sex suggestion (§d.9) flagged estimate, else first-session RIR discovery. | REVIEW: invented maxes drove real prescriptions. |
| D28 | Hyrox loads use the 2025/26 rulebook table in `loads.json` (100 wall balls in every division). Doubles/relay train with their division's load set. | PLAN. |
| D29 | SH `fitRule` (auto-fit volume to targets) is not in v1; templates are pre-fitted. `accessoryRamp` and `specialization` (SH advanced/elite) are in. | Removes a solver; weekly volumes were checked by hand in SH. |
| D30 | CF 6/7-day templates and Hyrox 2/5/6-day templates were edited so default layouts pass the merged rules (§c.6). | Research layouts broke D10/D12 for some tiers. |
| D31 | Derived state: training maxes, LP state, block position, VDOT, PRs and skill levels are folds over logs plus explicit user events. Nothing derived is stored as truth. | Deleting a test log then restores the previous state with no restore trail. |

---

## a. Domain model

### a.1 Profile (one per device user, `ironlog:profile`)

```ts
type Tier = "beginner" | "intermediate" | "advanced" | "elite";
type ProgramKey = "crossfit" | "crossfitClass" | "hyrox" | "powerlifting" | "strength" | "hybrid";

interface Profile {
  schema: 2;
  bodyweightKg: number | null;          // 30..250, used for tier suggestion, bodyweight loads, system-mass ratios
  sex: "male" | "female" | null;        // tier suggestion + default load set
  equipment: string[];                  // LIB equipment ids the user has; [] = everything
  activeProgram: ProgramKey;
  programs: Partial<Record<ProgramKey, ProgramSettings>>;
}

interface ProgramSettings {
  tier: Tier;                           // every program except hybrid (for hybrid it is derived = min of the two below)
  strengthTier?: Tier;                  // hybrid only
  runTier?: Tier;                       // hybrid only
  daysPerWeek: number;                  // 2..7, clamped to tiers[tier].days.{min,max}
  preferredWeekdays: number[];          // distinct weekdays, length == daysPerWeek (defaults: §g.1)
  blockWeeks: number;                   // 4..12
  templateSet: "standard" | "classic";  // "classic" only for migrated crossfitClass users
  loadSet: "men" | "women";             // CF/Hyrox load columns; default from sex, user-editable
  hyrox?: { division: HyroxDivision; raceDate: string | null; goalSec: number | null };
  run?: { goal: { distanceM: 5000 | 10000 | 21097.5; timeSec: number } };   // hybrid + hyrox paces
}
type HyroxDivision = "open" | "pro" | "doublesOpen" | "doublesPro" | "doublesMixed" | "relay"; // + sex -> load set (loads.json)
```

### a.2 Program state (per program, `ironlog:programState`)

Stored = user events only. Everything else is derived (D31).

```ts
interface ProgramState {
  program: ProgramKey;
  events: TimelineEvent[];              // append-only, sorted by `at`
  swaps: Swap[];
  layoutOverrides: Record<LayoutKey, Layout>;   // LayoutKey = `${tier}:${days}:${templateSet}`
  dayNotes: Record<string, string>;     // date -> note
}

type TimelineEvent =
  | { type: "start";         at: ISO; weekId: string }                 // block 1, week 0 begins on weekId
  | { type: "setWeek";       at: ISO; weekId: string; weekIndex: number }   // user "I'm in week n" (old manualSetAt)
  | { type: "blockLength";   at: ISO; weeks: number }
  | { type: "tier";          at: ISO; tier?: Tier; strengthTier?: Tier; runTier?: Tier }
  | { type: "days";          at: ISO; days: number; preferredWeekdays: number[] }
  | { type: "raceDate";      at: ISO; date: string | null }
  | { type: "tmSet";         at: ISO; exercise: string; kg: number }   // manual training-max edit
  | { type: "testSkipped";   at: ISO; weekId: string }                 // written by user, or implied by overdue rule (§k.2)
  | { type: "runGoal";       at: ISO; distanceM: number; timeSec: number };

interface Swap {
  id: string; scope: "program" | "session" | "today";
  key: string;                          // lift key ("squat") or `${sessionKey}:${partId}` for accessories/conditioning
  sessionKey?: string;                  // scope "session" / "today"
  date?: string;                        // scope "today"
  exercise: string;                     // LIB id
  at: ISO;
}
type Layout = string[][];               // 7 arrays (Mon..Sun) of sessionKeys in bout order
```

Derived per date (`sessionsForDate`): block number, week index, week type, phase, sessions with prescriptions.

### a.3 Ids

| Thing | Format | Example |
|---|---|---|
| sessionKey | template entry `session`, plus `~n` (n = 2, 3...) if the same session appears twice in a template | `hyxEasyRun~2` |
| partId | part `id` inside the session (unique in the session) | `lift1`, `acc2`, `cond1` |
| slotId (stable "exercise instance") | `${program}:${sessionKey}:${partId}` | `powerlifting:plD4a:lift1` |
| test slot | slotId + `:test` (only while that week is X) | `powerlifting:plD4a:lift1:test` |
| weekId | Monday date of the training week | `2026-11-30` |
| blockId | `${program}:${startWeekId}` | `hyrox:2026-11-02` |

No id contains a weekday. Moving a session to another day does not change any id, so history follows the session.

### a.4 Log entry (backwards compatible with `ironlog:logs`)

All old fields keep their meaning: `id, date, day, type, exerciseId, exerciseName, lift, movement, programKey, slot, role, setDetails[{reps, weight}], sets, reps, weight, hitTarget, isTest, result, km, sec, notes, editedAt`, customWod fields. `day` stays as a display field only (weekday name at log time) and is never used as a key.

New fields (all optional on read):

| Field | Type | Meaning |
|---|---|---|
| `schema` | 2 | written on new logs |
| `exercise` | LIB id | canonical exercise; history, "Last time", PRs and TMs key on this |
| `exerciseId` | slotId | now weekday-free (§a.3); migration rewrites old values |
| `sessionKey`, `partId` | string | where it came from |
| `weekId`, `blockId`, `weekType` | string | snapshot at log time (display; engine recomputes) |
| `setDetails[i].rir` / `.rpe` | number | either; `rir = 10 - rpe` |
| `setDetails[i].amrap` | bool | last set taken to failure / AMRAP |
| `setDetails[i].addedKg` | number | weighted calisthenics: load is added kg, bodyweight separate |
| `testProtocol` | `"amrap" \| "e1rmTopSingle" \| "topTriple" \| "true1RM" \| "repMax" \| "timeTrial" \| "benchmark"` | when `isTest` |
| `cal`, `sec`, `m` | number | erg calories, duration, distance |
| `swap` | `{ scope, from }` | exercise differed from the default |
| `estimate` | bool | load came from an estimated max |
| `legacy` | object | original values of every field migration rewrote |

---

## b. Unified vocabularies

### b.1 Fatigue tags

`program-data/rules.json -> tags`. A session's tag set is derived (§b.4), then closed under `implies`.

| Tag | Hard | Meaning | Merged from |
|---|---|---|---|
| heavyLower | yes | lower-body region load 3 | SH heavyLower, CF heavyLower, HY heavyLower |
| heavyHinge | yes | hinge region load 3 (implies heavyLower) | SH heavyHinge, CF heavyHinge |
| volumeLower | yes | lower region load 2 | SH mediumLower, HY volumeLower |
| heavyPush | no | push region load 3 | SH heavyUpper (split) , CF heavyUpper |
| heavyPull | no | pull region load 3 | SH heavyUpper (split), CF heavyUpper |
| olyHeavy | yes | heavy clean/snatch/jerk work (implies explosive) | CF olyHeavy |
| explosive | no | jumps, throws, light oly pulls | HY explosive, CF olyLight |
| sledHeavy | yes | heavy sled push/pull | CF sledHeavy |
| hardRun | yes | VO2/interval running or high-impact running | CF highImpactRun, HY keyRunHard |
| thresholdRun | yes | threshold/tempo running | CF thresholdRun, HY keyRunThreshold |
| subThreshold | no | sub-threshold format (implies thresholdRun) | HY subThreshold |
| compromisedRun | yes | running between stations (implies hardRun, glycolytic) | CF compromisedRun |
| longRun | no | long run | HY longRun, CF longAerobic |
| glycolytic | yes | metcon above threshold | CF glycolytic |
| gymnasticsVolume | no | high-volume pulling/HSPU/muscle-ups | CF gymnasticsVolume |
| gripVolume | no | carries, heavy pulls, high-rep grip | CF gripHeavy |
| hamstringEccentric | no | RDL, Nordics, single-leg RDL at non-light role | LIB hamstringEccentric |
| aerobicThreshold | no | steady erg/zone-2 upper end | CF aerobicThreshold |
| aerobicEasy | no | easy run/erg/cross-training | CF aerobicEasy, HY easyRun, HY aerobicLowImpact |
| raceSim | yes | full or half race simulation (implies hardRun, glycolytic, sledHeavy, gripVolume) | CF raceSim |
| timeTrial | yes | run time trial (implies hardRun) | HY timeTrial |
| testLower | yes | lower max/benchmark test (implies heavyLower) | HY testLowerMax, CF test lower |
| testHinge | yes | deadlift test (implies testLower, heavyHinge) | SH test deadlift |
| testUpper | yes | upper max test | HY testUpper, CF test upper |
| testEngine | yes | conditioning benchmark test | CF test engine |
| recovery | no | mobility / recovery only | CF recovery, HY trunkMobility |

Dropped (no rule used them): SH `lightLower`, `mediumUpper`, `accessory`; HY `explosiveLight`, `strides`, `volumeUpper`. Low day = a day whose tags are a subset of `{aerobicEasy, recovery}` (or no session).

### b.2 Rules

Gap semantics: for session A on weekday `dA`, bout `bA` and session B on `dB`, `bB`:
`gap(A→B) = (dB - dA + 7) % 7`, except same day: `0` if `bA < bB`, else `7`. The week is cyclic (Sunday → Monday has gap 1). `dir: "either"` checks both `gap(A→B)` and `gap(B→A)` and uses the smaller. A rule fires on a pair when A has any tag in `a` and B any tag in `b` (A ≠ B). Severity for a tier: `block` if `gap < block`, else `warn` if `gap < warn`. `minGap` (default 0) ignores pairs with `gap < minGap`. `–` = rule off for that tier.

Pair rules (`rules.json -> pairRules`), thresholds as `b<n` (block when gap < n) and `w<n` (warn):

| Id | A (tags) | B (tags) | Dir | beginner | intermediate | advanced | elite | Source / conflict decision |
|---|---|---|---|---|---|---|---|---|
| A01 | heavyLower | heavyLower | either | b<2 | b<2 | b<2 | b<2 | SH lowerAdjacent, CF R01 (adv/elite warn), HY R5 (warn). D10. |
| A02 | heavyHinge | heavyHinge | either | b<2 w<3 | b<2 w<3 | b<2 w<3 | b<2 w<3 | CF R02 48 h vs SH heavyHingeGap 72 h. D11. |
| A03 | heavyLower | volumeLower | either | b<2 | b<2 | w<2 | w<2 | SH lowerAdjacent sum ≤ 4 (3+2 = 5), CF R03. |
| A04 | heavyPush | heavyPush | either | b<2 | w<2 | w<2 | w<2 | SH pushAdjacent, CF R16 (upper) |
| A05 | heavyPull | heavyPull | either | b<2 | w<2 | w<2 | w<2 | SH pullAdjacent, CF R16 |
| A06 | heavyLower, heavyHinge, sledHeavy | olyHeavy | A→B | w<2 | w<2 | w<2 | w<2 | CF R04 |
| A07 | hardRun | hardRun | either | b<2 | b<2 | b<2 | b<1 w<2 | CF R05 (block all), HY R4 (elite back-to-back allowed). Elite may double. |
| A08 | hardRun, thresholdRun | hardRun, thresholdRun | either | b<2 | b<2 | b<1 w<2 | w<1 | CF R06/R07 (int warn), HY R4 (int block). Stricter kept for intermediate. Exception: elite, same day, both `subThreshold` → ignored (HY double threshold). |
| A09 | any hard tag | raceSim | A→B | b<2 | b<2 | b<2 | b<2 | CF R08 |
| A10 | raceSim | any hard tag | A→B | b<2 | b<2 | b<1 w<2 | b<1 w<2 | CF R09 |
| A12 | heavyLower, volumeLower, testLower | hardRun, thresholdRun, timeTrial | A→B | b<2 | b<2 | b<1 w<2 | b<1 w<2 | HY R1, applied to every program. D12. |
| A14 | heavyLower, volumeLower | longRun | A→B | b<1 w<2 | b<1 w<2 | b<1 w<2 | b<1 w<2 | HY R6 |
| A15 | hardRun, timeTrial | explosive | A→B | b<1 w<2 | b<1 w<2 | b<1 w<2 | b<1 w<2 | HY R3 |
| A16 | thresholdRun, longRun | explosive | A→B | b<1 | b<1 | b<1 | b<1 | HY R3b |
| A17 | gymnasticsVolume | gymnasticsVolume | either | b<2 | w<2 | – | – | CF R12 |
| A18 | sledHeavy | sledHeavy | either | w<2 | w<2 | w<2 | – | CF R13 |
| A19 | sledHeavy | heavyLower | either, minGap 1 | w<2 | – | – | – | CF R14 (different days only) |
| A20 | gripVolume | gripVolume | either | w<2 | w<2 | – | – | CF R15 |
| A21 | hamstringEccentric | hardRun, testHinge | A→B | w<2 | w<2 | w<2 | w<2 | LIB hamstringEccentric note, HY R1 note |
| A22 | glycolytic | glycolytic | either, same day only | b<1 | b<1 | b<1 | – | CF S-rules (one metcon per day) |

Test-week rules (only evaluated on `X` weeks, against the test-week session tags):

| Id | A | B | Dir | All tiers | Source |
|---|---|---|---|---|---|
| T01 | heavyLower, heavyHinge, volumeLower, sledHeavy, olyHeavy | testLower | A→B | b<2 | SH testLeadIn 48 h, CF R10 |
| T02 | heavyHinge | testHinge | A→B | b<3 | SH testLeadIn deadlift 72 h |
| T03 | heavyPush, heavyPull, gymnasticsVolume | testUpper | A→B | b<2 | CF R10 upper |
| T04 | glycolytic, hardRun, thresholdRun, compromisedRun | testEngine, timeTrial | A→B | b<2 | CF R10 engine, HY R7 |
| T05 | testLower | timeTrial | either | b<2 w<3 | HY R7/R7b |
| T06 | testUpper | timeTrial | A→B | b<1 | HY R7c |

Day and week rules (`rules.json -> weekRules`):

| Id | Rule | beginner | intermediate | advanced | elite | Source |
|---|---|---|---|---|---|---|
| W01 | sessions on one day (recovery-only sessions not counted) | block ≥ 2 | warn ≥ 2, block ≥ 3 | block ≥ 3 | block ≥ 3 | HY R10, CF S1 |
| W02 | max consecutive training days (block above) | 3 | 4 | 6 | 7 | CF G1. Overrides in program `ruleParams`: crossfitClass adv 5 / elite 5; hybrid int 5 / adv 7 |
| W03 | max consecutive hard days (block above) | per program `ruleParams.maxHardStreak` | | | | CF G2 (crossfit, crossfitClass, powerlifting, strength 2/3/3/3; hyrox 1/2/2/2), HY R8 (hybrid 2/2/3/3) |
| W04 | 3 consecutive days with heavyLower or volumeLower | block | block | warn | warn | SH lowerStreak |
| W05 | consecutive days with glycolytic, above | 1 block | 2 block | 3 warn | 3 warn | CF R11 |
| W06 | a 7-training-day week needs at least one low day | block | block | block | block | CF G3, HY R9 |
| W07 | weekly caps (`program.weeklyCaps`) | validator only | | | | CF weeklyCaps; moves cannot change counts |

Same-day order: program `sameDayOrder` = `"runFirst"` (hyrox, hybrid: run AM, lifting PM) or `"strengthFirst"` (others). Not a validation rule; it sets bout order when two sessions share a day.

Other conflicts decided here:

- CF R03 (heavyLower next to heavyHinge) is covered by A01 because `heavyHinge` implies `heavyLower`.
- HY R9 rest days (beginner 2 rest days) is not a rule; it is enforced by the beginner day maximum (`days.max`).
- HY R11 (within-session order) lives in session part order, not in rules.
- SH `restDay`/`wrap` rules are subsumed by the cyclic gap definition.
- `classic` template set (D24): every `block` becomes `warn`.

### b.3 Severity output

A check returns `{ ruleId, severity: "block" | "warn", a: sessionKey, b: sessionKey, gap, message }`. `message` is built from the rule's `message` template in rules.json (`"{a} and {b} are both heavy lower-body days {gapText}"`).

### b.4 Session tag derivation

`sessionTags(session, ctx) -> Set<Tag>` where `ctx = { tier, weekType, program, isTestSession }`.

1. Region load. Regions: `lower, hinge, push, pull`. Lift parts: role load `heavy 3, test 3, medium 2, volume 2, light 1` added to every region of the lift (`program.lifts[lift].regions`, e.g. deadlift `[lower, hinge]`). Accessory parts: `stress ?? 1` to the pattern's region (`rules.json -> accessoryRegions`; core and carry patterns have no region). Per region: `load = max(part loads)`, then `+1` if at least two parts have load ≥ 2, capped at 3. Parts with `minTier`/`maxTier` outside the tier are skipped.
2. Map: lower 3 → heavyLower, lower 2 → volumeLower, hinge 3 → heavyHinge, push 3 → heavyPush, pull 3 → heavyPull.
3. Add `block.roleTags[role]` for lift parts (e.g. heavy oly blocks: `olyHeavy` for heavy/medium/test; `hybridOlympicPull`: `explosive`).
4. Add conditioning template `tags`, run part `tags` (by run kind: intervals → hardRun, threshold/tempoLite → thresholdRun, subThreshold → subThreshold, long → longRun, easy/strides/crossTrain → aerobicEasy, timeTrial → timeTrial, keyAlternating → hardRun on odd build weeks, thresholdRun on even).
5. Add `hamstringEccentric` if a non-light part's default exercise has LIB tag `hamstringEccentric`; add `gripVolume` for carry parts and heavy hinge parts.
6. Add `session.extraTags` and `session.extraTagsByTier[tier]`.
7. Week type: `D`/`T`/`X` (non-test sessions): region tags capped at volume (`heavyLower → volumeLower`, drop heavyHinge/heavyPush/heavyPull), and drop the program's `weekTypes[type].dropTags`.
8. Test sessions in `X` weeks get their test tags (`program.lifts[lift].testTags`, conditioning `testTags`).
9. Close under `implies`.

Tags follow the slot's region and role, not the swapped exercise, so a swap never changes validation.
