# Iron Log program engine spec

Status: v1, single source of truth for the program generator. Data lives in `docs/spec/program-data/*.json`; `docs/spec/validate-program-data.mjs` checks it; `docs/spec/engine-vectors.json` holds test vectors from a reference implementation. Where this file and a research doc disagree, this file wins.

## Amendments (2026-12-03)

The app now stores these shapes (see `js/store.js`, which validates and repairs them). They override the rest of this file, and the engine follows them:

- **A1. Day notes** live in their own store key, `ironlog:dayNotes`, keyed by weekday name (`"Monday"` ... `"Sunday"`, max 1000 characters each). They are not `profile.dayNotes` indexed 0-6. Migration (§i row 16) leaves `dayNotes` as stored, `{}` for old data. The plain-text plan export reads the note by weekday name.
- **A2. Run goal** is `profile.runGoal = { distanceM: 5000 | 10000 | 21097.5, timeSec }`, one per person, or `null` for the program's default goal. It is not `programs[*].run.goal`. Migration (§i row 4) writes `settings.run10k` there as `{ distanceM: 10000, timeSec }`. The `runGoal` timeline event still dates dose changes.
- **A3. Equipment**: a missing or `null` `profile.equipment` means a full gym, and `[]` means no equipment (bodyweight only). §a.1 said `[]` meant everything. Migration writes `null`.
- **A4. Courses** (2026-12-30). A program can be a one-off course with its own weeks: Intro to Lifting. See §c.7.

`engine-vectors.json -> migration` predates A1-A3. Its tests apply these three changes to the expected output.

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
| D10 | Two heavy-lower days in a row: block for beginner and intermediate, warn for advanced and elite (A01). Same day (AM/PM) is blocked for every tier. | Owner decision (overrides PLAN's "blocked" example). CF let advanced/elite warn; HY warned. |
| D10a | Severity principle where research rules disagree: block for beginner/intermediate, warn for advanced/elite, unless the rule is an injury-risk rule (back-to-back high-impact running A07, heavy hinge spacing A02, race-sim lead-in A09, test lead-ins), which blocks for every tier. | Owner decision. |
| D11 | Heavy hinge spacing: block under 48 h, warn under 72 h (A02). | CF said 48 h, SH said 72 h. 72 h as a hard rule broke 5-day templates. |
| D12 | HY rule "lower-body strength before key run" (A12) applies to every program. CF "strength before running on the same day" applies only to strength-then-easy work. | HY's evidence is specific (interference); CF's same-day order rule is about session order, not recovery. |
| D13 | HY R2 "same-day run then lift less than 3 h apart" is dropped. AM/PM bouts are at least 3 h apart by definition; order within a day comes from `sameDayOrder`. | The app has no clock times for bouts. |
| D14 | Hybrid uses `min(strengthTier, runTier)` for templates, day limits and rule severities; strength prescriptions use the strength tier, run doses the run tier. | Templates must satisfy both sports' recovery rules. |
| D15 | Hyrox runs stay CF stage lists (pace keys from VDOT); hybrid runs use HY's dose model. Both read the same VDOT paces (§d.7). | Different sports, same physiology for paces. |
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
| D27 | No hard-coded default maxes (old 120/100/140/60). Starting TM = user entry, else tier/bodyweight/sex suggestion (§d.11) flagged estimate, else first-session RIR discovery. | REVIEW: invented maxes drove real prescriptions. |
| D28 | Hyrox loads use the 2025/26 rulebook table in `loads.json` (100 wall balls in every division). Doubles/relay train with their division's load set. | PLAN. |
| D29 | SH `fitRule` (auto-fit volume to targets) is not in v1; templates are pre-fitted (audit M5 refitted them to the bottom of each tier's range). `accessoryRamp` and `specialization` (SH advanced/elite) are **not in v1** (audit M4): the ramp starts at x0.8, which would put the first weeks under the targets the templates now meet, and specialization needs priority muscles the app has no way to choose. | Removes a solver; weekly volumes were checked by hand in SH. |
| D30 | CF 6/7-day templates and Hyrox 2/5/6-day templates were edited so default layouts pass the merged rules (§c.6). | Research layouts broke D10/D12 for some tiers. |
| D31 | Derived state: training maxes, LP state, block position, VDOT, PRs and skill levels are folds over logs plus explicit user events. Nothing derived is stored as truth. | Deleting a test log then restores the previous state with no restore trail. |
| D32 | Day notes are per weekday (0-6) on the profile, shared by every program. Moving a session does not move its note. | Owner decision; rehab follows the person. |
| D33 | At block end the app asks, per program-wide swap, whether to keep it (`blockEndReview`, §h.6). Keep is the default; no answer = keep. | Owner decision. |
| D34 | `planText(state, date)` returns the planned day as plain text for "Copy plan" when nothing is logged. | Owner decision (copy with nothing logged copies the plan). |
| D35 | The powerlifting competition-lift warning fires only when the user actively swaps away from back squat, bench press or deadlift (`origin: "user"`). Swaps created by migration (old front-squat PL users) never warn. | Owner decision. |
| D36 | PL squat default = `back-squat`. Migrated PL users keep `front-squat` through a program-wide swap (`origin: "migration"`). | PLAN default + like-for-like migration. |
| D37 | A long-run finish segment (HY `tagsWhenFinish`) does not add `thresholdRun` to the long run. It still counts toward HY's weekly `qualityCap`. | With it, every HY 5-7 day template blocks itself (Sunday long run next to Monday intervals) for intermediates. |
| D38 | Test week = light week plus tests added one at a time in `testWeek.priority` order; a test that would add a block (checked against the X week and the week before it, not cyclic) is skipped and that lift's TM carries on from training logs. CrossFit's three test sessions may slide to later free training days. | Research test placements broke T-rules in 17 of 77 default layouts; this resolves them without new templates. 6 hyrox layouts still skip a test (listed by the validator). |
| D39 | In X weeks every non-test session is light (all research docs say so): its region tags and `olyHeavy` are removed. In D/T weeks region tags are capped at volume. | Matches SH `X.nonTestSessions`, CF `T` and HY `otherStrength`. |
| D40 | Staggered programs (`crossfitClass`) run one block clock per lift; the engine offsets lower-body tests so two never fall in the same week (old `avoidTestCollision`). | Old app behaviour, research `syncedTesting: false`. |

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
  dayNotes: Record<0|1|2|3|4|5|6, string>; // per WEEKDAY, shared by all programs (owner decision), max 1000 chars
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
type HyroxDivision = keyof loads.json#hyrox.divisions;   // "menOpen", "womenPro", "doublesMixed", "relayWomen"... -> loadSet
```

### a.2 Program state (per program, `ironlog:programState`)

Stored = user events only. Everything else is derived (D31).

```ts
interface ProgramState {
  program: ProgramKey;
  events: TimelineEvent[];              // append-only, sorted by `at`
  swaps: Swap[];
  layoutOverrides: Record<LayoutKey, Layout>;   // LayoutKey = `${tier}:${days}:${templateSet}`
}

type TimelineEvent =
  | { type: "start";         at: ISO; weekId: string; lift?: string }  // a block begins on weekId (lift: staggered programs)
  | { type: "setWeek";       at: ISO; weekId: string; weekIndex: number; lift?: string; overdue?: boolean }  // "I'm in week n" (old manualSetAt), migration
  | { type: "blockLength";   at: ISO; weeks: number }
  | { type: "tier";          at: ISO; tier?: Tier; strengthTier?: Tier; runTier?: Tier }
  | { type: "days";          at: ISO; days: number; preferredWeekdays: number[] }
  | { type: "raceDate";      at: ISO; date: string | null }
  | { type: "tmSet";         at: ISO; exercise: string; kg: number; source: "user" | "onboarding" | "migration" | "estimate";
                               estimate?: boolean; basis?: "systemKg" | "addedKg"; from?: { fromId: string; ratio: number } }
  | { type: "swapReview";    at: ISO; swapId: string; keep: boolean }  // block-end answer (§h.6)
  | { type: "testSkipped";   at: ISO; weekId: string }                 // written by user, or implied by overdue rule (§k.2)
  | { type: "runGoal";       at: ISO; distanceM: number; timeSec: number };

interface Swap {
  id: string; scope: "program" | "session" | "today";
  key: string;                          // lift key ("squat") or `${sessionKey}:${partId}` for accessories/conditioning
  sessionKey?: string;                  // scope "session" / "today"
  date?: string;                        // scope "today"
  exercise: string;                     // LIB id
  origin: "user" | "migration";         // only "user" swaps can raise the PL competition-lift warning (D35)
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
| A01 | heavyLower | heavyLower | either | b<2 | b<2 | b<1 w<2 | b<1 w<2 | SH lowerAdjacent, CF R01 (adv/elite warn), HY R5 (warn). D10 (owner). |
| A02 | heavyHinge | heavyHinge | either | b<2 w<3 | b<2 w<3 | b<2 w<3 | b<2 w<3 | CF R02 48 h vs SH heavyHingeGap 72 h. D11. |
| A03 | heavyLower | volumeLower | either | b<2 | b<2 | w<2 | w<2 | SH lowerAdjacent sum ≤ 4 (3+2 = 5), CF R03. |
| A04 | heavyPush | heavyPush | either | b<2 | b<2 | w<2 | w<2 | SH pushAdjacent (block), CF R16 (b/w/w/–). D10a. |
| A05 | heavyPull | heavyPull | either | b<2 | b<2 | w<2 | w<2 | SH pullAdjacent, CF R16. D10a. |
| A06 | heavyLower, heavyHinge, sledHeavy | olyHeavy | A→B | w<2 | w<2 | w<2 | w<2 | CF R04 |
| A07 | hardRun | hardRun | either | b<2 | b<2 | b<2 | b<2 | CF R05 (block all), HY R4 (elite allowed). Injury risk (impact), so block all (D10a). |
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
| W01 | visits on one day (AM = visit 1, PM = visit 2; sessions done back to back share a visit; recovery-only visits not counted) | block ≥ 2 | warn ≥ 2, block ≥ 3 | block ≥ 3 | block ≥ 3 | HY R10, CF S1 |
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

---

## c. Program definition format

One file per program in `program-data/` (`schema: "ironlog.program/1"`), plus `rules.json` (tags, rules) and `loads.json` (load table, paces, Hyrox and CrossFit loads, tier suggestion). The files are generated from the research appendices plus the decisions above; treat them as the source of truth from now on and edit them directly. `validate-program-data.mjs` must stay clean.

### c.1 Top level

| Key | Type | Meaning |
|---|---|---|
| `key`, `name`, `blurb`, `researchKey` | string | identity; `researchKey` = name in the research doc |
| `cycleMode` | `"synced" \| "staggered"` | synced: every lift tests in the same X week. staggered: each lift runs its own block clock (old app behaviour, `crossfitClass`) |
| `sameDayOrder` | `"runFirst" \| "strengthFirst"` | bout order when two sessions share a day |
| `layoutTier` | `"tier" \| "minStrengthRun"` | which tier picks templates/limits/rule severity (hybrid = min of the two, D14) |
| `weekLayouts[tier][L]` | string | week codes for an `L`-week block (L = 4..12) |
| `weekLayoutsRace[tier][L]` | string | hyrox only, used when a race date is set (ends in `R`) |
| `weekTypes[W\|D\|T\|X\|R]` | object | numeric modifiers for that week type + `dropTags` (§b.4 step 7) |
| `schedules` | object | `compWeek` / `simWeek` cadence (build weeks) |
| `testWeek` | object | `mode` (`heavyBecomesTest` / `firstSessions` / `byEntry`), `priority`, `conditioningTests` |
| `ruleParams` | object | per-program overrides of `rules.json` week rules (`maxConsecutiveDays`, `maxHardStreak`) |
| `weeklyCaps` | object | max sessions per week with a tag (validator check) |
| `lifts[liftKey]` | object | `{ exercise?, regions[], bodyHalf, testTags[], competition?, cue?, neverTrueMax? }`; `exercise` = default LIB id when the block does not name one |
| `variants[key]` | object | variation slot: `{ exercise, loadFactor, alternatives{id: factor}, parentLift }` |
| `blocks[key]` | object | progression blocks (§c.3) |
| `skillBlocks[key]` | object | skill progressions: `{ exercise, stages[], graduate{metric,target,next}, test }` |
| `conditioning[key]` | object | conditioning/run templates: `{ type, tags[], testTags?, text, tiers{tier: stage[] or params}, rotation?, deload?, taper?, test?, exercises[] }` |
| `movementMap[slot][tier]` | LIB id | resolves `{mv:slot}` tokens in conditioning text |
| `tiers[tier]` | object | `{ days{min,max,recommended}, templates{n: templateId}, liftBlocks? or lifts?, skills?, testProtocol?, defaultBlockWeeks }` |
| `sessions[key]` | object | `{ label, kind, minutes?, parts[], extraTags?, extraTagsByTier?, tiers?, test? }` |
| `templates[id]` | object | `{ days, tiers?, label?, entries[], testEntries? }` |
| `templateSets[key]` | object | alternative template families (`classic`, D24): `{ days, templates, cycleMode, rulesMode: "warnOnly", liftBlocks }` |

Program-specific extras kept verbatim from research: `roles`, `doubleProgression`, `autoregulation`, `testProtocols`, `volumeTargets` (powerlifting, strength); `volume`, `racePeaking`, `defaults` (hyrox); `runProgressions`, `emphasis`, `goal`, `runTiers` (hybrid); `wodAwareDowngrade` (crossfitClass); `benchmarks` (crossfit).

### c.2 Parts (slots)

| `kind` | Fields | Exercise id comes from |
|---|---|---|
| `lift` | `lift`, `role` (`heavy`/`medium`/`light`/`volume`/`test`), `variant?` | swap > `variants[variant].exercise` > block `exercise` > `lifts[lift].exercise`; skill block when `tiers[t].lifts[lift].skillBlock` |
| `accessory` | `pattern`, `exercise`, `sets`, `reps` (number or `[lo, hi]`), `unit?` (`m`/`s`/`min`/`cal`), `perSide?`, `stress?` (region load, default 1), `role?` | `exercise` |
| `skill` | `skill` (`pullSkill`, `pushSkill`, `coreSkill`, `ropeSkill`, `muSkill`) | `skillBlocks[tiers[t].skills[skill]].exercise`; `null` = part skipped at that tier |
| `conditioning` | `template`, `scale?`, `alternateWeeksWith?` | `conditioning[template].exercises` (first = default for logging) |
| `run` | `run` (`intervals`, `threshold`, `subThreshold`, `tempoLite`, `keyAlternating`, `longRun`, `easy`, `easyStrides`, `crossTrain`, `timeTrial`) | `exercise` (`run`, or `bike-erg` for crossTrain) |
| `note` | `text` | none (not loggable; e.g. "Mobility flow 15 min") |

Common optional fields: `id` (unique in session), `tiers[]`, `minTier`, `maxTier` (part skipped outside), `noEstimate`, `bodyweight`, `detail`. A session with no parts left at a tier is dropped from that week (the day becomes rest).

### c.3 Blocks

Block fields used by the engine: `model` (`lp`, `rirLoad`, `percent`, `double`, `addedLoad`), `exercise`, `rir {start,end}`, `phases[] { sets, reps, share, priority?, keep?, rir?, topSet?, backoff?, pctStart?, pctEnd?, loadFactor?, style }`, `volume { sets, reps[start,end], rirStart, rirEnd }`, `taper`, `test`, `testType`, `tierOverrides[tier]` (replaces `rir`, `phases`, `volume`, `test`, `testType`, `progression`), `liftOverrides[lift]` (`backoffSetsDelta`, `setsDelta`), `lp { stages[], increment{lift:[first, later]}, startRir, resetFactor, liftOverrides }`, `beginnerModel` (`lp` when beginners use linear progression), `roleTags[role]` (extra fatigue tags), `cutback`, `emphasisScale`, `mediumSetsDelta` (extra medium-day sets, audit M5). `accessoryRamp` and `specialization` stay in the data but are not used in v1 (D29). Blocks with `existing: true` in CF were merged with the old app's block of the same key.

### c.4 Templates

```json
{ "days": 5, "tiers": ["elite"],
  "entries": [ { "key": "runEasy~2", "session": "runEasy", "day": 1, "visit": 1,
                 "variants": [ { "when": "simWeek", "session": "hyxRaceSim" } ] } ],
  "testEntries": [ { "anchor": "runEasy~2", "sessions": ["testLower"] } ] }
```

- `day` = default weekday (0 = Mon). `visit` 1 = AM/first, 2 = PM. Entries with the same `day` and `visit` are done back to back (one visit). Entry order inside a day = bout order.
- `key` = sessionKey (unique in the template; `~n` for repeats). Ids and layouts use `key`.
- `variants[].when`: `compWeek` (CF advanced/elite; `every` N build weeks), `simWeek` (hyrox; `schedules.simWeek[tier]`), `oddWeek`/`evenWeek` (by build-week number). First matching variant whose session is available at the tier wins.
- `testEntries` (`byEntry` mode): in the X week, every session on the day where `anchor` currently sits is replaced by `sessions`.

### c.5 Day limits

`tiers[t].days {min, max, recommended}`; `tiers[t].templates[n]` exists for every `n` in `min..max` (validated). `validDayCounts(program, tier)` lists `min..max`; counts outside give `{ n, reason: "tooFew" | "tooMany" }` with the tier that allows them.

### c.6 Template edits vs research (D30)

| Program | Template | Change | Why |
|---|---|---|---|
| crossfit | 6 and 7 day | In `compWeek`, Friday `cffPressGym` becomes new session `cffPressSkill` (press + push skill, no metcon) | A09: nothing hard the day before a comp day |
| crossfit | 5e, 6e | elite PM sessions from `tierAdditions` folded into elite templates | research listed them as additions |
| crossfit | test week | new sessions `cfTestLower`, `cfTestUpper`, `cfTestEngine` | CF "first three sessions test" |
| hyrox | 5 day | Mon strength A, **Wed** threshold, Thu strength B, Sat compromised (sim in sim weeks), Sun long | research Tue threshold broke A12 (heavy legs the day before a key run) for intermediates |
| hybrid | all | `tierVariants.overrideDays` expanded into tier templates (`hy5b`, `hy5a`, `hy5e`...); beginner 3-day `replaceTypes` applied | data format has no override layer |
| crossfitClass | `classic6` | new: the old CrossFit/Hyrox week (D24) | like-for-like migration |

### c.7 Courses (Intro to Lifting, 2026-12-30)

`course` on a program makes it a fixed run of weeks that ends in tests, instead of a block that repeats:

`{ weeks: 8, repeatFrom: 5, versions[{ id, name, blurb }], phases[{ from, to, label, text }], next{ versionId: [programKey] }, handover{ exercise: [stand-ins] } }`

- **Settings:** `course: true`, `blockWeeks` = `weeks`, one tier (`beginner`), and `templateSet` = the version id (`standard` gym only, `cardio`, `running`). `store.js` repairs all four. Each version has its own `days` and `templates` in `templateSets`, and unlike `classic` its weeks obey the scheduling rules.
- **Weeks on a part:** `weeks: [1, 2]` limits a part to those course weeks, `byWeek: { "3": {...} }` changes its fields from that week on, `noTest` keeps a lift part out of the test planner, `rir` asks for easier accessory sets, `needs: "barbell"` shows a note only when the gym has one. `detailFind`, `detail` and `how` are the words on a barbell lift: finding a first weight, the warm-up, and how to do it.
- **Progression** (`lp.byWeek`, `courseProgression`): a fold over this program's own logs. The week gives sets and reps; the weight goes up after a session with every rep done, stays after a miss and drops 10% after two misses in a row. Fewer reps next phase convert through the load table and are never lighter than a normal step. Old maxes are ignored. A test resets the weight to the tested max at the phase's reps and `startRir`.
- **Position:** a mid-week start adds a `setWeek` (week 1, `source: "start"`) for the next Monday. After the tests, or a hand-skipped test week, the course restarts at `repeatFrom`; `courseWeek` is the week of the course and `courseDone` says the tests are behind them.
- **Moving on:** `ensureProgram` swaps exercises listed in `handover` for ones the course taught (`origin: "course"`, an ordinary program swap) the first time the next program is made. Weekdays, gym, logs and tested maxes carry over as for any program change.
- **Runs:** run kind `runWalk` has `noPace: true`; no pace or goal is shown.

---

## d. Prescription models

`prescribe(slot, state, history) -> Prescription` (§j). Every model returns `{ exercise, sets: [{ reps, kg | addedKg | pct | rir | text, amrap? }], rir, unit, estimate: bool, model, note? }`. Load rounding: `roundDown(kg, inc)` where `inc` = LIB `increment` for the exercise (fallback `loads.json -> rounding`); prescriptions round down so the target RIR is never undershot. Loads are never below the empty implement (barbell 20 kg) [Guessing].

### d.1 Load table (D8)

`n = reps + RIR`. `pct(n)`: `n <= 1` → 1.0; `1 < n <= 10` → RTS table, linear between half steps; `n > 10` → `0.9853 / (1 + min(n, 20) / 30)`. `e1RM = kg / pct(reps + RIR)`. RPE converts as `RIR = 10 - RPE`. Values beyond reps + RIR = 20 are flat (never prescribed). Full grid (reps 1-15 x RIR 0-5 in 0.5 steps) in `loads.json -> loadTable.grid`.

| reps \ RIR | 0 | 0.5 | 1 | 1.5 | 2 | 2.5 | 3 | 4 | 5 |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 100.0 | 97.8 | 95.5 | 93.9 | 92.2 | 90.7 | 89.2 | 86.3 | 83.7 |
| 2 | 95.5 | 93.9 | 92.2 | 90.7 | 89.2 | 87.8 | 86.3 | 83.7 | 81.1 |
| 3 | 92.2 | 90.7 | 89.2 | 87.8 | 86.3 | 85.0 | 83.7 | 81.1 | 78.6 |
| 4 | 89.2 | 87.8 | 86.3 | 85.0 | 83.7 | 82.4 | 81.1 | 78.6 | 76.2 |
| 5 | 86.3 | 85.0 | 83.7 | 82.4 | 81.1 | 79.9 | 78.6 | 76.2 | 73.9 |
| 6 | 83.7 | 82.4 | 81.1 | 79.9 | 78.6 | 77.4 | 76.2 | 73.9 | 72.1 |
| 7 | 81.1 | 79.9 | 78.6 | 77.4 | 76.2 | 75.1 | 73.9 | 72.1 | 70.4 |
| 8 | 78.6 | 77.4 | 76.2 | 75.1 | 73.9 | 73.0 | 72.1 | 70.4 | 68.7 |
| 9 | 76.2 | 75.1 | 73.9 | 73.0 | 72.1 | 71.2 | 70.4 | 68.7 | 67.2 |
| 10 | 73.9 | 73.0 | 72.1 | 71.2 | 70.4 | 69.6 | 68.7 | 67.2 | 65.7 |
| 11 | 72.1 | 71.2 | 70.4 | 69.6 | 68.7 | 68.0 | 67.2 | 65.7 | 64.3 |
| 12 | 70.4 | 69.6 | 68.7 | 68.0 | 67.2 | 66.4 | 65.7 | 64.3 | 62.9 |

### d.2 Beginner linear progression (D17, `model: "lp"` or `beginnerModel: "lp"`)

State per `(exercise, role)`; it is a fold over that slot's logs (D31), never stored.

| Input | Rule |
|---|---|
| Stages | `block.lp.stages` (e.g. 3x5+ → 4x3+ → 6x2+; deadlift override 2x5 → 3x3 → 5x2); else the beginner phases' `(sets, reps)` in order |
| Start weight | `roundDown(TM x pct(stageReps + startRir))`, `startRir` default 3 |
| Increment | `block.lp.increment[lift]` = `[first, later]`; `first` until the first miss, then `later`. CF/HY blocks: `progression.stepKg`, `smallStepKg` |
| Success | every prescribed set hit its reps (AMRAP set: reps ≥ target) → next weight = weight + increment |
| Fly | in the first 3 weeks, AMRAP reps ≥ target + 5 or logged RIR ≥ 4 → + 2 x increment [Guessing on +5] |
| Miss 1 | any set short → repeat the weight |
| Miss 2 (same weight, consecutive) | next stage; weight = `roundDown(weight x pct(newReps + startRir) / pct(oldReps + startRir))` |
| Miss 2 on the final stage | next heavy session is an AMRAP retest (a test log, §d.10); then restart stage 1 at `roundDown(resetFactor x newTM x pct(stage1Reps + startRir))`, `resetFactor` 0.9 |
| Graduate | `tiers.beginner.graduateWhen` (SH); the app suggests intermediate after the second final-stage reset; never automatic |

`nextLoad(exercise, lastLogs)` (UX) = this fold's next weight, `delta`, `outcome: "up" | "same" | "down"`.

### d.3 RIR loading (`model: "rirLoad"`, intermediate+)

Let the block have `nW` build (`W`) weeks; this is build week `j` (0-based). Phase allocation `alloc = allocatePhases(phases, nW)` (§e.2); phase `p` covers build weeks; `k` = index inside the phase, `n_p` its length.

```
r05(x) = Math.round(x * 2) / 2
rir_j  = phase.rir ? r05(phase.rir.start + (phase.rir.end - phase.rir.start) * (n_p == 1 ? 0.5 : k / (n_p - 1)))      // D6
                   : blockRir_j                                                                                  // linear ladder
blockRir_j = j >= 1 && block.rir.start > block.rir.end ? min(lin_j, block.rir.start - 0.5) : lin_j
lin_j  = r05(block.rir.start - (block.rir.start - block.rir.end) * (nW == 1 ? 1 : j / (nW - 1)))
sets   = Array.isArray(phase.sets) ? phase.sets[min(k, phase.sets.length - 1)] : phase.sets
kg     = roundDown(TM * pct(reps + rir_j) * (phase.loadFactor ?? 1), inc)
```

Top set + back-off phases: `top = roundDown(TM x pct(top.reps + topRir))` for one set; back-offs `roundDown(top x (1 - backoff.drop))` for `backoff.sets` (array indexed by `k`) x `backoff.reps`, plus `liftOverrides[lift].backoffSetsDelta`.

Roles (SH, D18):

| Role | Sets | Reps | RIR | Load |
|---|---|---|---|---|
| heavy | phase | phase | `rir_j` | as above |
| medium | `max(2, heavySets - 1)` | phase (back-off) reps | `clamp(rir_j + 2, 3, 4)` | `TM x pct(reps + rir)` |
| light | 3 | `min(phaseReps, 3)` | `clamp(rir_j + 4, 5, 7)` | `min(TM x pct, 0.75 x TM)` |
| volume | `block.volume.sets` | `volume.reps[0] → [1]` linear over `nW` | `rirStart → rirEnd` | x variant `loadFactor` when the slot is a variation without its own TM |
| test | §d.10 | | | |

Week types: `D`: `sets = max(minSets, round(sets x setsFactor))`, reps = last W week's, `rir = min(rir + rirAdd, 12 - reps)`, top set dropped when `dropTopSet`; CF/Hyrox also `pct x pctFactor` for percent blocks; hybrid cutback `sets - 1` (min 2), `rir + 1`. `T`: `sets x setsFactor` (CF second T week `secondTaperWeekSetsFactor`), intensity from `block.taper` (SH: top single at RPE 8, back-offs RIR 3; elite paired taper 0.7 then 0.5 volume). Accessories in D/T: `sets x accessorySetsFactor`, RIR ≥ `accessoryMinRir`.

Autoregulation inside a session (intermediate, SH): after the first work set, if logged RPE differs from target by ≥ 1, adjust remaining sets ±3% per RPE point for lower body, ±2.5% upper, capped at +5% / -7.5%. Missed reps on a heavy set: remaining sets -5%. Two missed heavy sessions in a row on the same lift: that lift's next week is a reactive deload (D rules). Advanced/elite: back-offs recalculated from the logged top set's e1RM.

Hybrid emphasis: sets x `block.emphasisScale[emphasis]`, min 2; the default emphasis is `balanced` (there is no setting for it yet). A lift's `liftOverrides[lift].setsDelta` (powerlifting/SH deadlift: one set fewer) adds to its work sets, and to top-set work sets when there is no `backoffSetsDelta`. Hybrid `hybridTempo`: note only.

### d.4 Percent-based Olympic lifts (`model: "percent"`)

`pct_j = phase.pctStart + (phase.pctEnd - phase.pctStart) x (n_p == 1 ? 1 : k / (n_p - 1))`; `kg = roundDown(TM x pct_j, inc)`. `D`: `pct x pctFactor (0.88)`, `sets x 0.6`. Heavy blocks (`cleanJerkHeavy`, `snatchHeavy`) add `olyHeavy`; technical blocks add `explosive`. TM for Olympic lifts changes only on tests (§f).

### d.5 Double progression (`model: "double"`, every accessory)

Rep range `[lo, hi]` from the part (default SH `[8, 12]`), RIR target `[1, 2]`, isolation last set RIR 0. First session: load from an estimate (§h.3) or "find your weight" (top of range at RIR 2). Advance when every set reaches `hi` at the target RIR → `+ smallest step` (LIB `increment`), reps back to `lo`. Two consecutive sessions with any set below `lo` → `-7.5%` (rounded down). No e1RM, no TM, no PR from accessories (`noE1rm`). Accessory sets in D weeks: `x accessorySetsFactor` (SH 0.5, CF 0.6).

### d.6 Bodyweight and added load (`model: "addedLoad"`, skills)

- Weighted calisthenics (weighted pull-up, dips): TM is stored as **system mass** `bodyweight + added` (LIB `system` ratio). Prescribed `addedKg = roundDown(TM_sys x pct(reps + rir) - bodyweight, inc)`. Below 0 → bodyweight reps, and if the user cannot do the reps, the slot falls back to its skill block (`pullupStrict`). Without bodyweight: RIR-only (bodyweight reps; add 2.5 kg when every set hits reps at RIR ≥ 2) and the max is flagged "needs bodyweight". TM changes on tests only (old `prFromTestOnly`).
- Skill blocks: `stages[]` are text prescriptions. Stage for build week `j` = `stages[round(j x (S - 1) / (nW - 1))]` (S stages; evenly sampled, first and last always used). D weeks repeat the previous stage at half the sets; X weeks use `test`. Graduation: when a logged test meets `graduate.target` on `graduate.metric`, the next block uses `graduate.next`.
- Pure bodyweight accessories (`bodyweight: true`): reps progression only; load column hidden.
- A main lift swapped for a pure bodyweight move (push-ups in a gym with no bar): `model` and `loadMode` `"bodyweight"`, the week's sets of as many good reps as possible short of failure, and a test is one all-out set. No weight, no max (2026-12-30).

### d.7 Running: VDOT paces (D15)

```
v       = metres / minutes
vo2(v)  = -4.60 + 0.182258 v + 0.000104 v^2
frac(t) = 0.8 + 0.1894393 e^(-0.012778 t) + 0.2989558 e^(-0.1932605 t)        // t minutes
vdot(m, sec) = vo2(m / (sec/60)) / frac(sec/60)
speedAt(vo2) = (-0.182258 + sqrt(0.182258^2 + 4 x 0.000104 x (vo2 + 4.60))) / (2 x 0.000104)   // m/min
paceAt(vdot, f) = 60000 / speedAt(vdot x f)                                       // s per km
raceTime(vdot, m) = bisection on sec in [60, 36000], 60 iterations, solving vdot(m, sec) = vdot
```

| Pace | Formula |
|---|---|
| E | range `[paceAt(0.73), paceAt(0.63)]` |
| M | `raceTime(42195) / 42.195` |
| H | `raceTime(21097.5) / 21.0975` |
| T | `paceAt(0.88)` |
| S | range `[T, H]` (sub-threshold) |
| I | `paceAt(0.975)` |
| R | `I - 15` s/km |
| G | goal time / goal km |
| HR | Hyrox run pace: `goalSec x 0.52 / 8` per km if a Hyrox goal time is set, else `T x 1.10` [Guessing] |

`paces(goal, recent)`: VDOT source = most recent valid time trial or race log (3-21.0975 km); else the goal's VDOT; output rounded to whole seconds. VDOT outside 20-85 is rejected; below 30 is flagged `estimated`. A new time trial whose VDOT is more than 1.5 below the current one returns `{ confirm: true }` (ask before lowering paces). Race-time conversions (5k/10k/half) are `raceTime(vdot, m)`. Vectors: `engine-vectors.json -> paces`.

### d.8 Hybrid run doses (`runProgressions`, run tier)

`p = nW == 1 ? 1 : j / (nW - 1)` (build-week progress).

| Kind | Dose | Prescription |
|---|---|---|
| intervals (I pace) | `doseMin = min(ceiling, start + step x floor(p x (ceiling - start) / step))` | `repMin` from `repMinLadder[tier]` (last entry with threshold ≤ p); `repM = round200(repMin x 60 / I x 1000)`; `reps = max(3, round(doseMin x 60 / (repM / 1000 x I)))`; jog recovery `clamp(repTime x ratio[tier], 60, 180)` s |
| threshold (T) | same dose rule with `threshold.doseMin[tier]` (int 15→30, adv 20→40, elite 25→45, step 3) | rep ladder `[5, 8, 10]` / `[6, 10, 15]` / `[8, 12, 15]` min |
| tempoLite (beginner key run) | 6 → 15 min continuous at T | |
| subThreshold (S) | adv 24 → 40, elite 30 → 50 min | `formats` short/medium/long by p |
| longRun (E) | week 0 = `start[tier]`; then `next = min(ceiling + goalDelta, floor5(min(prev x 1.10, prev + 10)))` | finish segment from `finish[tier].fromP`, `minMin → maxMin` at `finishPace[goal]` |
| easy | `runProgressions.easy` | E pace |
| timeTrial | goal distance x `goal` factor (beginner 5 km) | all-out; result updates VDOT |

D (cutback) weeks: run minutes x `weekTypes.D.runFactor[tier]`, long run x 0.8. X weeks: non-test runs become easy x 0.7, the long run is replaced by the time trial. `keyAlternating`: odd build weeks intervals, even build weeks threshold; beginners tempoLite. A long-run finish segment does not change the session's fatigue tags (D37). Weekly guards as in `runProgressions.common`: `carryOver` (audit P6) and `qualityCap` (audit M4: minutes at T/I/S pace plus the long-run finish over `runTiers[tier].run.maxQualityShareOfRunTime` of the week's run minutes trims the finish first, dropping it under 5 min, then the threshold dose, then intervals; interval jogs count as run time). **Not in v1:** `spikeGuard` (the app cannot tell an unlogged run from one not run, so a cap from logged runs would cut the long run for anyone who logs only some runs), `weeklyGuard` (the planned growth never passes the x1.30 clamp except beginner 10 km week 3, and only beginners pass the x1.15 warning, at week 3), and `intervals.goalBias` (R reps for 5 km goals, a second threshold week for half goals).

### d.9 Conditioning templates (CrossFit, Hyrox)

- Stage for build week `j`: `tiers[tier][round(j x (S - 1) / (nW - 1))]` when `tiers[tier]` is an array; an object = fixed params.
- Rotation: `rotation[(blockNumber - 1 + j) % rotation.length]`.
- Text tokens: `{name}` from stage/rotation params; `{E} {T} {I} {M} {HR} {G}` paces (§d.7); `{L:key@pct}` = load from `loads.json -> crossfitLoads[key][loadSet]` (or `hyrox.loadSets[set].stations`) x pct, rounded to 5 kg for sleds, 2 kg otherwise; `{mv:slot}` = `movementMap[slot][tier]` (or the user's swap for that slot).
- `D`: `deload` text if present, else volume params x `conditioningVolumeFactor` (0.6) and tags in `weekTypes.D.dropTags` removed. `T`: `taper` text, x 0.6 then 0.45. `X`: `test` text when the template has one and the part is selected by the test planner (§e.5), else deload version. `R` (race week): `hyxRaceWeek`.
- `scale` on a part multiplies durations/rounds (e.g. 0.5 for a short zone-2 add-on).
- Erg and bike results are logged in calories (`unit: "cal"`) per PLAN; `exercises[0]` is the default for logging.

### d.10 Tests (X week)

| Tier / protocol | Prescription | Result |
|---|---|---|
| beginner `amrap` | heavy session: 1 set at current LP weight + one increment, as many good reps as possible (log RIR/RPE) | `e1RM = kg / pct(reps + RIR)`; valid 3-10 reps |
| `e1rmTopSingle` (int+) | singles up to 1 @ RPE 8.5-9 (deadlift 8.5); 2 back-off triples at RIR 3 | `kg / pct(1 + RIR)` |
| `topTriple` (strength program) | top triple @ RPE 9 | `kg / pct(3 + RIR)` |
| `true1RM` (opt-in; PL adv/elite default when `L >= 8` and ≥ 12 weeks since the last) | opener 90-92% TM, second 95-97%, third by second's RPE (≤ 8.5: +4-5%, 9: +2-3%, 9.5: +1%) | heaviest made single |
| `repMax` (hyrox, hybrid beginner) | build to the heaviest clean set of `testReps` (5) stopping with 1 rep left | `kg / pct(reps + 1)` |
| skill / benchmark / time trial | template `test` text | stored as result; time trial updates VDOT |
| ohp (`neverTrueMax`) | always `e1rmTopSingle` | |

### d.11 Tier suggestion and starting maxes (referenced from onboarding)

`suggestLevel(profile, maxes) -> { level, reason }`: ratios `max / bodyweight` for squat (front squat / 0.85), bench, deadlift vs `loads.json -> tierSuggestion[sex]` thresholds [Guessing]; level per lift = number of thresholds passed; result = median level of the lifts given; no maxes = beginner. Hybrid run tier from 10k-equivalent time (`run10kSec`). Reason in words: "Your squat is 1.6 x bodyweight, typical for intermediate". Starting TM without a max: `bodyweight x startingMaxGuess[sex][tier][exercise]`, flagged estimate, then RIR discovery (§h.2).

---

## e. Block planner

### e.1 Week layouts

`weekLayout(program, tier, L, { race })` = `program.weekLayouts[tier][L]` (`weekLayoutsRace` for a hyrox race block). Every layout ends in `X` (race: `R`), validated for L = 4..12. Hybrid layouts are generated: `buildWeekPlan(L - 1, 3) + "X"`:

```js
function buildWeekPlan(W, M = 3) {           // W weeks before the test, max M build weeks in a row
  let c = 0;
  while (W - c > c * M + (M + 1)) c++;        // c = cutback weeks needed
  const b = W - c, runs = c + 1, base = Math.floor(b / runs), rem = b % runs;
  const parts = [];
  for (let i = 0; i < runs; i++) parts.push("W".repeat(base + (i >= runs - rem ? 1 : 0)));  // remainder to later runs
  return parts.join("D");
}
```

Examples (intermediate):

| L | powerlifting / strength | crossfit / crossfitClass / hyrox | hyrox race | hybrid |
|---|---|---|---|---|
| 4 | WWWX | WWWX | WWTR | WWWX |
| 6 | WWWWWX | WWWWWX | WWWWTR | WWDWWX |
| 8 | WWWDWWWX | WWWDWWWX | WWWDWWTR | WWWDWWWX |
| 12 | WWWDWWWDWWWX | WWWDWWWDWWWX | WWWDWWWDWWTR | WWWDWWWDWWWX |

All program x tier x {4, 6, 8, 12} plans with phase allocations are in `engine-vectors.json -> blockPlans`.

### e.2 Phase allocation (fixes the old `distributeWeeks` bug, D4/D5)

```js
function distributeWeeks(shares, total) {          // weeks per phase
  const n = shares.length, out = new Array(n).fill(0);
  if (total <= 0 || n === 0) return out;
  if (total < n) {                                  // keep evenly spaced phases, first and last always
    if (total === 1) { out[n - 1] = 1; return out; }
    for (let k = 0; k < total; k++) out[Math.round(k * (n - 1) / (total - 1))] = 1;
    return out;
  }
  const sum = shares.reduce((a, b) => a + b, 0), spare = total - n;
  const raw = shares.map(s => s / sum * spare);
  let used = 0;
  raw.forEach((r, i) => { out[i] = 1 + Math.floor(r); used += Math.floor(r); });
  const order = raw.map((r, i) => ({ i, f: r - Math.floor(r) })).sort((a, b) => b.f - a.f || b.i - a.i); // ties -> later phase
  for (let k = 0, left = spare - used; left > 0; k++, left--) out[order[k % n].i]++;
  return out;
}
function selectPhases(phases, nW) {                 // indices kept when nW < phases.length
  const n = phases.length;
  if (nW >= n) return phases.map((_, i) => i);
  if (nW <= 0) return [];
  if (phases.some(p => p.priority != null)) {       // CF: last phase + lowest priority numbers
    const rest = phases.map((p, i) => ({ i, pr: p.priority ?? 99 })).filter(x => x.i !== n - 1)
      .sort((a, b) => a.pr - b.pr || b.i - a.i);
    return [n - 1, ...rest.slice(0, nW - 1).map(x => x.i)].sort((a, b) => a - b);
  }
  return distributeWeeks(phases.map(() => 1), nW).flatMap((c, i) => c ? [i] : []);
}
function allocatePhases(phases, nW) {
  const kept = selectPhases(phases, nW), alloc = new Array(phases.length).fill(0);
  distributeWeeks(kept.map(i => phases[i].share ?? 1), nW).forEach((c, k) => alloc[kept[k]] = c);
  return alloc;                                     // last phase is always >= 1
}
```

`nW` = number of `W` weeks in the layout. Build weeks map onto phases in order; `D` weeks repeat the previous `W` week's phase (D modifiers); `T` weeks use the last phase with `block.taper`; `X` = tests (§d.10); `R` = race week.

### e.3 `planBlock(profile, program, startDate)`

Returns:

```ts
{ program, tier, blockWeeks: L, startWeekId, race: boolean,
  weeks: [{ index, weekId, type: "W"|"D"|"T"|"X"|"R", buildIndex: number|null,     // buildIndex = j for W weeks
            phase: { [blockKey]: { index, name, k, n } },                          // per block used this tier
            flags: { odd, even, compWeek, simWeek } }],
  phases: { [blockKey]: number[] },                                                 // allocatePhases result
  description: string }                                                             // "6 weeks: 5 build, then test"
```

`blockShape(level, weeks, raceDate?)` (UX) = `weeks.map(w => ({ week: index + 1, kind: { W: "build", D: "deload", T: "taper", X: "test", R: "race" }[type] }))` plus `description` and `validLengths: [4..12]`.

Flags: `buildIndex` counts W weeks from 1; `odd`/`even` by it; `compWeek` when `buildIndex % every == 0`; `simWeek` when `schedules.simWeek[tier]` is a number and `buildIndex % it == 0` (hyrox beginners: only the X week has a simulation).

### e.4 Hyrox race date

`r` = training weeks from the current block start to the race week, inclusive.

| r | Plan |
|---|---|
| no race date or race passed | standard blocks (`weekLayouts`) |
| 4..12 | this block becomes a race block of length `r` (`weekLayoutsRace[tier][r]`) |
| > 12 | standard block of length `min(blockWeeks, r - 4)`; re-plan at the next block start |
| 1..3 (date set late) | remaining weeks become `T...R` (taper then race week) from next Monday |

After the race week the next block starts the Monday after (W from week 1). Changing the race date re-plans from the next Monday; logged weeks never change.

### e.5 Test week planner (`planTestWeek`, D38)

1. Start from the X week with every session light (non-test X version).
2. Candidates by mode: `heavyBecomesTest` = each lift's first heavy part in the week (plus conditioning parts whose template has a `test` when `conditioningTests`); `firstSessions` = `cfTestLower`, `cfTestUpper`, `cfTestEngine` (2-day: lower+engine, upper) on the first training days, sliding to a later free training day if needed; `byEntry` = template `testEntries`.
3. Order by `testWeek.priority` (default `day, lift, run, cond`; hyrox `run, lift, cond`), then layout order.
4. Accept a candidate if, evaluated over the previous week + the X week (linear, not cyclic), it adds no `block` issue (§b.2, T-rules included). Otherwise skip it; the skipped lift keeps its TM.
5. Staggered programs: run once per lift whose own block is in its X week.

### e.6 Changing the plan mid-block

`previewPlanChange(change)` (UX) returns `{ lines, effectiveOptions, resetsLayout }` computed from these rules. Changes take effect from the next training-week start unless stated; nothing already logged changes.

| Change | Rule |
|---|---|
| Block length L → L' | Recompute layout and phase allocation for L'. Week index `i` kept if `i < L' - 1`; if `i >= L' - 1` the current week becomes the X week now. In an X week: applies to the next block. Event `blockLength`. |
| Tier | From next Monday. Block position kept; layout string and templates for the new tier. TMs kept. Beginner → higher: LP stops, TM continues. Higher → beginner: LP restarts at stage 1 from the TM. `resetsLayout = templateId changes`. |
| Days per week / weekdays | From next Monday (today if nothing logged this week). New template → saved override for its LayoutKey if one exists, else `defaultLayout`. Block position kept. |
| Program | Each program keeps its own state. Switching pauses the old one. Returning after ≤ 2 weeks continues; after more, the app offers "continue" or "start a new block" (default new block, TMs kept) [Guessing on 2]. |
| Run goal (hybrid) | Paces update immediately; doses from next Monday. |
| Race date (hyrox) | §e.4. |
| Template set `classic` → `standard` | Only by user choice; layout resets to default; swaps and TMs kept. |

### e.7 Block position (fold)

`positionAt(state, date)`: start from the latest `start`/`setWeek` event before `date`; blocks follow each other.

- A block of length L starting on week id `s` covers weeks `s .. s + L - 1`.
- **Synced**: when the block's X week ends, the next block starts the next Monday if any test was logged in that X week, or if the user has logged a test early (below). If no test was logged, the X week repeats once as "test overdue", and Today offers "Skip the test" ("Skip the check-in" for beginners), which writes a `testSkipped` event so the next block starts the next Monday. From the second overdue week the plan is a normal build week (the block's last build week; `weekType` "W", `testOpen: true`, week index stays `L - 1`) with the overdue tests still loggable under "Still to do this week"; a test logged then ends the block as usual. After that week the next block starts anyway with an implied `testSkipped` event (audit M7).
- **Test logged early**: a test log in a W/D/T week (user chose "test now") makes that week the X week; the next block starts the next Monday.
- **Staggered**: the same fold per lift, using only that lift's tests.
- `setWeek` (user says "I'm in week n") wins over everything before it: `start = weekId - n weeks`.
- Missed weeks do not pause the clock (§k.1).

---

## f. Training-max model (D19, D31)

`trainingMaxes(state, logs, at) -> { [exercise]: { kg, source, estimate, updatedAt, history[] } }` is a fold, in time order, over: seed events (migration, onboarding, `tmSet`), test logs and qualifying training logs of that exercise id. `updateTrainingMax(tm, log, ctx)` is one step of the fold.

| Step | Rule |
|---|---|
| Seed | `tmSet` events (user edit, onboarding, migration) set `kg` directly. Estimates (§h.2, §d.11) are seeds with `estimate: true`. |
| Test | A test log (`isTest`) with a valid result sets TM = test value (§d.10). AMRAP or rep-max with no RIR logged: RIR 0 for AMRAP, 1 for rep max [Guessing]. Tests reset the smoothing window. A test before the latest manual `tmSet` is ignored. |
| Qualifying set | reps 1-6; RIR (logged, `10 - RPE`, or 0 for an AMRAP set) ≤ 3; log role `heavy`, `medium` or `volume` (not light, not test); not an estimate; LIB `estimateMax` true; block model not `percent` / `addedLoad` (Olympic lifts and weighted calisthenics change on tests only). |
| Session value | `max over qualifying sets of kg / pct(reps + RIR)`; sets without RIR/RPE never qualify (no Epley from working sets). |
| Median | after each qualifying session: values from qualifying sessions in the last 21 days, newest 3, need ≥ 2; `m = median` |
| Raise | if `m > TM`: `TM += min(m - TM, budget)`; budget per training week = `2.5%` of the TM at week start for lower body, `2%` upper (`lifts[].bodyHalf`, else LIB pattern), shared by all raises that week |
| Fall | if `m < 0.97 x TM`: `TM = max(m, 0.95 x TM)` |
| Otherwise | unchanged |

TM is kept to 0.1 kg; prescriptions round. Deleting or editing a log re-runs the fold, so a deleted test restores the earlier TM with no restore trail. PRs are derived too: per exercise, a log is a PR when its best e1RM (any role, reps ≤ 10, RIR known or 0 for tests, not an estimate) or its heaviest weight at a rep count beats every earlier log. Old `prs` entries are archived as `legacyPrs` and shown as history only.


---

## g. Scheduler

### g.1 Default layout

`defaultLayout(program, tier, days, preferredWeekdays) -> { layout, templateId, blocked, warned, assign }`

1. `template = tiers[tier].templates[days]` (or the template set's).
2. Template day groups `G0 < G1 < ...` (distinct template `day`s) and chosen weekdays `P0 < P1 < ...` (same count; default = the template's days).
3. Try each rotation `r`: group `i` → `P[(i + r) % n]`. Score = `(blocks, warns, displacement, r)` lexicographically, where blocks/warns come from `evaluateLayout` over every week shape (W variants, D, T, X), and displacement = sum of cyclic day distances between template day and assigned day.
4. If the best rotation still has a block and `n ≤ 6`, try every permutation with the same score.
5. Return the best; when `blocked` is non-empty the UI shows it and offers `suggestWeekdays(program, tier, days, preferred)` = the weekday sets of the same size with no block, ordered by overlap with the user's choice.

`arrange(program, level, weekdays)` (UX) = `defaultLayout`. Layout = 7 arrays (Mon..Sun) of sessionKeys in bout order. For a 2-day program, consecutive weekdays (e.g. Mon+Tue) cannot avoid A01 for beginners: 280 of 1,847 program x tier x weekday choices have no block-free layout (validator output); they are offered alternatives, never silently moved.

### g.2 Saved layouts

`layoutOverrides[`${tier}:${days}:${templateSet}`]` holds the user's arrangement. A saved layout is used when its key matches; otherwise `defaultLayout`. `resetLayout(state)` deletes the override for the current key and returns `defaultLayout(...)` for the current preferred weekdays. Moving sessions updates `preferredWeekdays` to the days in use.

### g.3 Validation of moves

```ts
validateMove(layout: Layout, from: { day: number } | { key: string }, ctx: { program, tier, templateSet?, rules })
  -> { from, targets: Array<{
        day: number,
        action: "move" | "swap" | "join",       // empty day: move; occupied: swap days (from.day) or join as next visit (from.key)
        ok: boolean,                             // no block in `blocked`
        blocked: Issue[],                        // block issues the change ADDS (not present before)
        warned: Issue[],                         // warn issues the change adds
        resolved: Issue[],                       // issues present now that the change removes
        layout: Layout }> }                      // the resulting layout
type Issue = { ruleId, severity, a?, b?, days: number[], gap?, weekType, message, short, long }
```

The candidate layout is evaluated over every week shape the block can produce (all W flag variants, D, T, X with the test planner) and the Sunday→Monday wrap. Tags follow slot roles, so a programmed light or volume session never trips a heavy rule (UX "role exemptions"). `checkLayout(layout, { testWeek })` (UX) = `evaluateLayout` issues with `level = severity`, `short` = rule label, `long` = message. In `classic` (warn-only) every block is reported as warn with `downgraded: true`.

`swapDays(layout, a, b)` returns the layout with days `a` and `b` exchanged. Day notes stay on their weekday (D32); the UI may offer to move them.

### g.4 Fatigue chips

`dayFatigueChips(session) -> Tag[]` (max 2), first matches in this order: `testLower, testHinge, testUpper, testEngine, timeTrial, raceSim, heavyHinge, heavyLower, olyHeavy, hardRun, thresholdRun, compromisedRun, glycolytic, sledHeavy, volumeLower, longRun, heavyPush, heavyPull, gymnasticsVolume, aerobicThreshold, aerobicEasy, recovery`. Implied tags are not shown when the tag implying them is shown.

---

## h. Substitutions

### h.1 Scopes and keys (D22)

| Part kind | Swap key | Scopes |
|---|---|---|
| lift | lift key (`squat`); variation parts use `variant:${variant}` | program, session, today |
| accessory | program: `pattern:${pattern}`; session/today: `${sessionKey}:${partId}` | program, session, today |
| conditioning movement | `mv:${slot}` or Hyrox station id (`sled-push`) | program, today |

Resolution for a part on a date: `today` swap for (date, key) > `session` swap for (sessionKey, key) > `program` swap for key > default. Swaps never change fatigue tags (§b.4). `today` swaps end at the end of that date.

### h.2 `resolveSwap(slot, candidateId, state, history, { origin })`

```ts
-> { exercise, loadMode: "tm" | "rir" | "bodyweight" | "addedLoad",
     estimate: { kind: "ownMax" | "ratio" | "bodyweight" | "find", kg?, fromId?, ratio?, confidence?, capped? },
     warnings: Array<{ severity: "warn" | "note", code, text }> }
```

1. **ownMax**: the candidate has its own TM (from its logs/tests/seeds) → use it.
2. **ratio**: LIB `ratios` edge from any exercise with a TM to the candidate (direct `factor`, or `1 / factor` reversed); prefer confidence high > medium > low, then the most recent TM. `useAs: "cap"` → start at 80% of the estimate. `system` ratios convert through bodyweight (needs bodyweight, else skip). Result seeded as `tmSet { estimate: true, source: { fromId, ratio } }`. Example: back squat 140 → front squat `0.85` → 119.0; front squat 100 → back squat 117.6; deadlift 180 → trap-bar deadlift `1.08` → 194.4 (vectors).
3. **bodyweight**: LIB `bodyweight: true` and no added load → reps only.
4. **find**: no estimate → RIR discovery: first session prescribes the rep target at RIR 3 with a "find your weight" prompt; the max is provisional until two sessions agree within 5%.

`loadMode`: LIB `loadMode: "rir"` (machines, dumbbells, cables) → RIR/double progression, never %1RM (PLAN). `percent1RM` → TM-based.

Never write a substitute's result into the original exercise's max. Estimates are seeds, not PRs.

`swapCandidates(slot, { level, gym, focus, scope })` (UX): LIB `substitutions[defaultExercise]` then same-pattern exercises; filter by `tierMin/tierMax` and equipment (filtered rows are returned with `hidden: { reason }`); each row carries `estimate` from step 1-4 and `patternDiffers`. Program notices from LIB `programRules` (`warnWhen`, competition lifts).

### h.3 Powerlifting competition-lift warning (D35)

Fires only when `program = powerlifting`, the slot's lift is `squat`, `bench` or `deadlift`, `origin = "user"`, and the candidate is not in LIB `programRules.powerlifting.competitionLifts` or the default's `allowedWithinFamily`. Severity `warn`, never block. Swaps with `origin: "migration"` never warn.

### h.4 Test weeks and swaps

A swapped lift tests the swapped exercise with the normal protocol, against its own TM, and records its own PR. If the swapped exercise has `estimateMax: false` or no ratio, the test becomes "heavy set at RIR 1" and no TM changes. A `today` swap made in a test week applies to that session only; the original lift is then not tested this block (its TM carries on).

### h.5 History

"Last time", PRs, charts and TMs key on the LIB exercise id across programs and slots. A swapped log shows "Back Squat (for Front Squat)".

### h.6 Block-end review (D33)

`blockEndReview(state, date) -> [{ swapId, key, from, to, default: "keep" }]` lists program- and session-scope swaps when the current block's X week ends. Answer with events `{ type: "swapReview", swapId, keep: boolean }`; `keep: false` removes the swap from the next block start. No answer = keep.

---

## i. Migration from the current localStorage data

`migrate(oldData, { now }) -> NewData` is pure and idempotent on its own output (a `schema: 2` input is returned unchanged). `oldData` = the parsed values of the old `ironlog:` keys: `oneRMs`, `logs`, `prs`, `journal`, `slotState`, `dayWods`, `setTicks`, `settings`. It runs once, after the foundation's `migrateLegacy` / `correctInflatedSingles` (`js/engine/migrations.js`), before any new key is written. Full worked example: `engine-vectors.json -> migration` (fixture with a powerlifting `__cycle` mid-block, a hybrid block crossing the October DST change, legacy weekday-keyed CrossFit `slotState`, `Monday-primary-*` and `mon-2` / `sat-1` ids).

| # | Old | New | Rule |
|---|---|---|---|
| 1 | everything | `ironlog:archive:v1` | raw old values, byte for byte; never modified; included in JSON export. Nothing is deleted. |
| 2 | `settings.programKey` | `profile.activeProgram` | `crossfit → crossfitClass`, `athlete → hybrid`, `powerlifting → powerlifting` (D24, owner) |
| 3 | `settings.blockWeeks` | `programs[*].blockWeeks` | clamp 4..12 (old 5..10 always fits) |
| 4 | `settings.run10k` | `hybrid.run.goal = { 10000, run10k }` | run tier from `tierSuggestion.run10kSec`; VDOT = `vdot(10000, run10k)` (2700 s → 45.3) |
| 5 | `slotState.Monday` ... (legacy weekday keys) | crossfitClass lift clocks | old `LEGACY_DAY_SLOT` (Mon frontSquat, Tue bench, Wed hipThrust, Thu ohp, Fri deadlift); an existing `slotState.crossfit[lift]` wins |
| 6 | `slotState.crossfit[lift]` | `crossfitClass`, `templateSet: "classic"`, tier intermediate, 6 days Mon-Sat | one `setWeek { lift }` event per lift (staggered) |
| 7 | `slotState.powerlifting.__cycle` | `powerlifting`, tier intermediate, 5 days Mon-Fri | `setWeek` event; program-wide swaps `squat → front-squat` and `pattern:verticalPull → weighted-pull-up`, both `origin: "migration"` (no warning, D35/D36) |
| 8 | `slotState.athlete.__cycle` | `hybrid`, strength tier intermediate, run tier from run10k, 6 days Mon-Sat | `setWeek` event; no swaps (hybrid defaults are the old lifts) |
| 9 | cycle position | `setWeek { weekId: current, weekIndex }` | old `startDate` is the ISO string of local Sunday 00:00; `weekId = that Sunday + 1 day` (Monday). `weekIndex = min(weeksBetween(startWeekId, currentWeekId) + 1, L) - 1`; past the end → `L - 1` with `overdue: true`. Old start in the future: if `testedWeek` is this week → `weekIndex L - 1` (just tested) plus `start` at the future week; else only `start` at that week (staggered seed). Users keep their current week. |
| 10 | `oneRMs` | `tmSet` events (`source: "migration"`) | key → LIB id via `legacyNames` (`squat → back-squat`, `frontSquat → front-squat`, `bench → bench-press`, `ohp → strict-press`, `hipThrust → hip-thrust`, `pullup`/`weightedPullup → weighted-pull-up`, accessory slugs). Dropped: 0, run block keys, and untouched defaults (squat 120, bench 100, deadlift 140, ohp 60) with no logs and no PRs for that key. Two keys → one id: keep the one with a test log, else the larger; note it in `report`. `weighted-pull-up` gets `basis: "addedKg"` (converted to system mass once bodyweight is known). |
| 11 | `logs[*]` | same entries, rewritten | `exerciseId` → slotId (§a.3) found by: classic program: same session `classic${Day3}`, same lift / accessory `legacyName` / conditioning; other programs: target lift/pattern/run kind (table below) in the migrated layout, preferring a part on the log's old weekday, then role heavy. No match → `${program}:legacy:${slot}` (still in history, keyed by `exercise`). `:test` suffix kept. Adds `exercise` (LIB id), `weekId`, `testProtocol` for tests, `schema: 2`; `programKey` and `movement` rewritten; every replaced value kept in `legacy`. customWod logs unchanged apart from `weekId`. |
| 12 | `prs` | `legacyPrs` | verbatim; PRs are derived from logs from now on (§f) |
| 13 | `journal` | `journal` | unchanged |
| 14 | `dayWods` (weekday keys) | `dayWods` keyed by date | date = that weekday in the training week of `savedAt`; `legacyDay` kept |
| 15 | `setTicks` | `{ weekId, ticks }` | only if `weekStart` is the current training week; keys rewritten with the same `exerciseId` map; else empty |
| 16 | — | `profile.dayNotes = {}` | the old app had no per-day notes |

Old slot → new part target:

| Old program | Old slot | New target |
|---|---|---|
| powerlifting | frontSquat, bench, deadlift, ohp | lift `squat` (front-squat via swap), `bench`, `deadlift`, `ohp` |
| powerlifting | hipThrust, pullup | accessory pattern `hipExtension` (default hip-thrust), `verticalPull` (weighted pull-up via swap) |
| athlete | clean, frontSquat, bench, deadlift, pullup | hybrid lifts `olympicPull`, `squat`, `horizontalPush`, `hinge`, `verticalPull` |
| athlete | intervalRun, tempoRun, longRun | run kinds `intervals`, `threshold`, `longRun` |
| any | `acc:${slug}` | accessory part whose `exercise` = LIB id of the slug |

`migrate` also returns `report { programs, maxesKept, maxesDropped, logsRewritten, logsLegacyId, notes, vdotFromRun10k }` for the upgrade screen.

---

## j. Engine API

All functions are pure ES module exports. Time comes in as `now: Date` (never `Date.now()` inside), program data is passed in (`data = { programs, rules, loads, library }`), so tests can run with `node --test` and fixed dates. Weekday 0 = Monday. Shapes not repeated here are defined in the section named.

| Function | Returns | Section |
|---|---|---|
| `loadPct(reps, rir = 0)`, `e1rm(kg, reps, rir)` | number | d.1 |
| `weekIdAt(date: Date)` | `"YYYY-MM-DD"` (Monday; Sunday ≥ 23:00 counts as the next week) | k.4 |
| `weekLayout(program, tier, L, { race })` | `"WWWDWWWX"` | e.1 |
| `distributeWeeks(shares, total)`, `selectPhases(phases, nW)`, `allocatePhases(phases, nW)` | `number[]` | e.2 |
| `planBlock(profile, program, startDate)` | block plan | e.3 |
| `blockShape(level, weeks, raceDate?)` | `{ weeks: [{ week, kind }], description, validLengths }` | e.3 (UX) |
| `positionAt(state, logs, date)` | `{ block, blockId, startWeekId, weekIndex, weekType, buildIndex, flags, overdue, perLift? }` | e.7 |
| `sessionsForDate(state, profile, data, logs, date)` | `{ date, weekId, weekType, rest: boolean, notes: string, sessions: [{ sessionKey, visit, label, tags, parts: [{ slotId, partId, kind, exercise, swapped?, prescription }] }] }` | §k.4 for the date rule; parts via `prescribe` |
| `prescribe(slot, state, history)` | Prescription | d |
| `nextLoad(exercise, lastLogs)` | `{ weight, delta, outcome }` | d.2 (UX) |
| `paces(goal, recent)` | `{ vdot, estimated, E, M, H, T, S, I, R, G, HR, equivalents, confirm? }` | d.7 |
| `trainingMaxes(state, logs, at)`, `updateTrainingMax(tm, log, ctx)` | TM map / `{ tm, change }` | f |
| `suggestLevel(profile, maxes)` | `{ level, reason }` | d.11 (UX) |
| `validDayCounts(program, level)` | `{ options: [{ n, description, recommended }], unavailable: [{ n, reason }] }` | c.5 (UX) |
| `sessionTags(program, sessionKey, ctx)` | `Set<Tag>` | b.4 |
| `defaultLayout(program, tier, days, preferredWeekdays)` / `arrange(...)` | `{ layout, templateId, blocked, warned }` | g.1 |
| `suggestWeekdays(program, tier, days, preferred)` | `number[][]` | g.1 |
| `evaluateLayout(program, tier, template, layout)` / `checkLayout(layout, { testWeek })` | `{ blocks, warns, skippedTests }` / issues | g.3 |
| `validateMove(layout, from, ctx)` | `{ from, targets: [{ day, action, ok, blocked, warned, resolved, layout }] }` | g.3 |
| `swapDays(layout, a, b)`, `resetLayout(state)` | Layout | g.2-g.3 |
| `planTestWeek(program, tier, template, layout)` | `{ days, tested, skipped }` | e.5 |
| `dayFatigueChips(session)` | `Tag[]` (≤ 2) | g.4 |
| `previewPlanChange(state, change)` | `{ lines, effectiveOptions, resetsLayout }` | e.6 (UX) |
| `resolveSwap(slot, candidateId, state, history, { origin })` | §h.2 | h.2 |
| `swapCandidates(slot, { level, gym, focus, scope })` | rows + notices | h.2 (UX) |
| `blockEndReview(state, date)` | `[{ swapId, key, from, to, default }]` | h.6 |
| `planText(state, profile, data, logs, date)` | string, plain ASCII, same layout as "Copy workout" with each exercise as its prescription `"Back Squat - 3 x 5 @ 70kg (planned)"`, notes first under "Warm-up & rehab:" | D34 |
| `unitOptions(exercise)` | `{ options: ["reps" \| "m" \| "s" \| "cal"], default }` from LIB `repUnit` (ergs default `cal`) | UX |
| `migrate(oldData, { now })` | NewData | i |

Reference: `validate-program-data.mjs` exports working versions of `loadPct`, `e1rm`, `buildWeekPlan`, `weekLayout`, `distributeWeeks`, `selectPhases`, `allocatePhases`, `sessionTags`, `templateFor`, `templateLayout`, `resolveWeek`, `tagWeek`, `evaluateWeek`, `planTestWeek`, `evaluateLayout`, `defaultLayout`. The engine may import or port them; `engine-vectors.json` pins their outputs.

---

## k. Edge cases

| # | Case | Behaviour |
|---|---|---|
| k.1 | Missed weeks | The block clock keeps running (weeks are calendar weeks). Missing 1 week: nothing changes. Missing ≥ 2 consecutive training weeks: the next session shows "Welcome back" and offers (a) continue, (b) repeat the last completed week (`setWeek`), (c) start a new block with TMs x 0.95 [Guessing]. Default (b). LP: missed sessions are not misses. |
| k.2 | Overdue test | X week passes with no test log: the X week repeats once as "test overdue" (week index stays `L - 1`) with "Skip the test" on Today (a user `testSkipped`). The second overdue week is a normal build week with the test still open (`testOpen`), then the next block starts with an implied `testSkipped`; TMs carry on from training logs (§e.7). Audit M7. |
| k.3 | Test logged early | A test log in a non-X week turns that week into the X week for that program (synced) or lift (staggered); the next block starts next Monday. The rest of that week shows the light X version. |
| k.4 | Week boundary | A training week runs Sunday 23:00 → Sunday 23:00 local. `weekIdAt(d)`: if `d` is Sunday and `d.hours >= 23` use the next day; then step back to Monday. Logs carry a `date` (local calendar date of the session); a session logged Sunday at 23:30 belongs to the next week's Monday plan only if the user opened that plan (Today shows Monday's sessions from 23:00). |
| k.5 | DST | Week arithmetic uses calendar dates only: `weeksBetween(a, b) = round((UTC(b) - UTC(a)) / 7 days)` on `YYYY-MM-DD` values. Never subtract `Date` milliseconds across weeks. Vectors include the March and October 2026 changes in Europe/London. |
| k.6 | Deleting a test log | Every derived value is a fold (D31), so the TM, LP state, block position and PRs return to what they were without it. No restore trail is needed (replaces old `prevStartDate`/`prevTestLogId`). Vector: `trainingMax.afterDeletingTest_g`. |
| k.7 | Editing a log | Same as delete + add; `editedAt` set. |
| k.8 | Empty program day | A session whose parts are all outside the tier, or a skill slot with `null` at the tier, is dropped; if a day ends up empty it is a rest day (`rest: true`, notes still shown). Validator guarantees every template day has a session at every allowed tier. |
| k.9 | Swaps in a test week | §h.4. A `today` swap on a test session tests the substitute (own TM) and the original is not tested this block. |
| k.10 | Two logs of the same slot on one date | Both kept; TM fold uses each; "Last time" shows the latest. |
| k.11 | Program switch mid-week | Sessions already logged this week stay with their program; the new program's plan starts from today's date. |
| k.12 | Changing days mid-week with logs this week | Applies next Monday (e.6). |
| k.13 | Race date inside a block, < 4 weeks away | §e.4 last row. Race date in the past: ignored, "Set a new race date?" |
| k.14 | No bodyweight | Weighted calisthenics run RIR-only and system ratios are skipped (d.6, h.2). Tier suggestion falls back to "beginner unless maxes say otherwise", reason says bodyweight is missing. |
| k.15 | Implausible input | TM 0 < kg ≤ 500 (bodyweight 30-250, reps 1-50, RIR 0-10, run time 3 km-21.1 km and VDOT 20-85). Outside: rejected with a message, never clamped silently (REVIEW: no input caps). |
| k.16 | Validator-reported test skips | 6 hyrox default layouts skip one lift or station test in X weeks (§e.5); the UI shows "Not tested this block: {lift} (too close to the time trial)". |
| k.17 | Classic template set | Rules run warn-only (D24); the UI shows warnings but never blocks. Changing days or tier offers the standard templates (§e.6). |
