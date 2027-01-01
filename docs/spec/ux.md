# Iron Log UX spec

Phase 3 of `docs/PLAN.md`. Companion mock: [`ux-mock.html`](./ux-mock.html) (open it in a browser; six phone screens at 390 px).

**Inputs.** `docs/PLAN.md` (owner decisions, fixed), `docs/REVIEW.md`, the current UI in `index.html`, and `docs/research/exercise-library.md`.

**How to read this.**
- **Decided** marks a decision by the owner or the coordinator. Do not change it in the build.
- **Recommendation** marks a design choice made in this spec. The build should follow it unless the owner overrides it.
- `{braces}` in strings are placeholders. Every user-facing string is in §8. Earlier sections quote the key strings in context.
- Sections 1-10 follow the brief. §11 lists what the UI needs from the engine. §12 lists questions for the owner.

**Words used in the UI.** The UI says "level", not "tier". It says "reps left in the tank", not "RIR", and "estimated max", not "e1RM". It says "block" everywhere and never "cycle". It says "swap" for a substitution, "session" for one day's training, and "deload week" with its meaning given inline each time.

**Design principles.**
1. **Mid-session first.** The Today tab must work one-handed, with sweaty thumbs, in bad light. Anything else can take one more tap.
2. **Explain, never silently refuse.** Every disabled control says why, next to the control.
3. **Nothing is lost.** Every change to the plan can be undone. Every change to data is preceded by an automatic backup.
4. **Plain words.** Short sentences. Jargon is explained the one time it appears.

---

## 0. What changed in 2.2 (2027-01-01)

Where this section and a later one disagree, this one wins. The mock and the later sections still describe the 2.1 look.

- **Taps.** Four taps or fewer is the aim for anything done often, not a rule. Setup keeps every step, and changes to the plan keep their preview and confirm.
- **Look.** One typeface (Inter, served from `fonts/`), sentence case, nothing under 12 px, flat rows in one card per group. Colours are the tokens at the top of `css/app.css`; no hex values in the JS. Orange means "do this" or "you are here", green means done.
- **Today.** One row per exercise. The circle logs it as planned, tapping the row opens it, and the next one opens after a log. The arrows show last week (which can be logged, and is dated on its planned day) and the weeks ahead (preview only).
- **Undo, not pop-ups.** Deleting or changing an entry happens at once and offers Undo.
- **Log.** A list per day. Any entry opens to correct or delete.
- **Exercise history** (`js/ui/history-sheet.js`). Opens from "Last time" on a card, a row in Lifts, or an entry in Log. It shows the max, an estimated max from the last 28 days (a dash when nothing was logged in them), the best set, a chart and every session.
  - The estimate (`js/engine/trend.js`) is the best set of each session, counting the reps the plan asked to leave in the tank. That target is worked out again from the plan for that day. Work the plan made lighter on purpose (`loadFactor`) is scaled back up. With no plan to go by it assumes 2 reps left. Sets over 12 reps are left out.
  - It is information only. It never changes a max or a planned weight.
- **WOD.** A WOD with a result goes into the history when it is saved.

---

## 1. Information architecture

### Recommendation: five tabs, with plan settings in Program and personal settings in a new Settings tab

| Tab | What lives there |
|---|---|
| **Today** | Day pills; day header with plan context; banners (save failure, test week, deload week, block start, level-up); day notes; Strength & accessories; Run; WOD; Copy workout. |
| **Program** | Plan summary (program · level · days · block length) with **Change plan**; the block timeline and change-week control; **Your week**, where you rearrange days, see exercises, swap exercises and edit day notes; **Reset to recommended layout**; **Plan settings**: program, level, training days, block length, and program mode (CrossFit full or class supplement). |
| **Lifts** | Running card with current 5k/10k, paces and goal; **Your maxes**, one per exercise, each labelled tested, from your sets, or estimated; PR history. |
| **Log** | History (search) and Journal. Journal entries become editable and deletable (a REVIEW.md bug). |
| **Settings** (new) | Your plan (a summary row that links to Program); Profile (bodyweight, sex, training history); Goals (run goal; Hyrox race date and division); Your gym (equipment); Data (save status, download backup, restore from file, automatic backups); Units; About. The top of the screen is reserved for a future **Account** group (sign-in and sync), which is not shown until it exists. |

**The rule behind the split.** Anything that changes how your week is built goes in **Program**, so you see the consequence right beside the control. Facts about you, your goals, your gym and your data go in **Settings**.

**Why a fifth tab, rather than putting settings under Program or behind a header gear icon.**
- **Room on the bar.** Five tabs at 390 px give 78 px per tab, well above the 44 px minimum. The bar has room, and iOS conventions allow five.
- **Data safety.** Backups are the app's only protection against losing a phone's history. A Settings tab is where people look for them. A gear icon at the top right is both harder to find and harder to reach with one thumb.
- **Program stays a plan.** Program already holds the week layout, the block timeline and the plan settings. Adding Data, profile and units would turn it into a long mixed page, and Data has nothing to do with the plan.
- **Room for sign-in.** Future sign-in and sync need a home that doesn't move later, and Account at the top of Settings is that home.
- **Both mental models work.** Someone who looks in Settings to change their training days finds a **Your plan** row: "Hybrid · Intermediate · 5 days · 8-week blocks", with **Change in Program**. No control is duplicated.

**Other IA changes.**
- **Header.** The subtitle shows the real plan, for example "Hybrid · Intermediate · Week 4 of 8". This fixes the REVIEW.md bug where the header says "Hyrox" for every program. The header gains `padding-top: env(safe-area-inset-top)`, and the tab bar gains `padding-bottom: env(safe-area-inset-bottom)`.
- **Tab bar.** Today, Program, Lifts, Log, Settings, in that order. Labels go from 9 px to 11 px.
- **Banners.** Global banners (save failure, other tab open, day changed) sit above the content on **every** tab. Plan banners (test, deload, block start) appear only on Today.
- **Sheets, not native dialogs.** Every confirmation is an in-app bottom sheet, which replaces `confirm()`. A sheet can show reasons and previews and keeps its buttons in thumb reach.

---

## 2. Onboarding (first run)

### Shape

- **Full-screen steps.** No tab bar is shown during onboarding.
- **Top bar.** **Back** sits on the left (44 × 44), "Step {n} of {total}" in the middle, and a thin progress bar beneath.
- **One decision per step.** A sticky primary button sits at the bottom: **Next**, or the step's own verb.
- **Saved as you go.** Each answer is saved as a draft, so a reload or a closed tab resumes on the same step.
- **Changeable later.** Every answer can be changed later, and each step says so once in its helper text.
- **Step count.** There are 9 steps for a block level. For Beginner, the block-length step is skipped and the counter reads "of 8".

| # | Step | Required | Skipped when |
|---|---|---|---|
| 0 | Welcome | n/a | Not counted in the step total |
| 1 | Program (+ program options) | Yes | Never |
| 2 | About you: bodyweight, sex, training history | Bodyweight yes; sex optional | Never |
| 3 | Level (with suggestion) | Yes | Never |
| 4 | Days per week | Yes | Never |
| 5 | Which days | Yes | Never |
| 6 | Block length | Yes | Level is Beginner |
| 7 | Your gym (equipment) | Yes (a preset counts) | Never |
| 8 | Maxes | No; "I don't know my maxes" | Never (optional for Beginner) |
| 9 | Your plan (summary) | n/a | Never |

**Why "About you" comes before Level** (Decided input; Recommendation for order). The level suggestion needs bodyweight, sex and training history (Decided: onboarding captures bodyweight). Maxes come last, in the brief's order. They may refine the suggestion afterwards (see step 8).

### Step 0: Welcome
- Title "Iron Log". Body: "A training plan that adjusts to you, and a log for every set. Setup takes about two minutes."
- Primary: **Set up my plan**. Secondary link: **Restore from a backup file**, which runs the import flow from §7. This covers a friend moving to a new phone.
- Footnote: "Everything stays on this phone. You can download a backup any time in Settings."

### Step 1: Program
- Five selectable cards. Each shows the program name, a one-line description and "{min}-{max} days a week". The range is the widest across levels; step 4 narrows it.
- **Program options.** Selecting a card expands its options in place:
  - **CrossFit.**
    - Mode, a segmented control:
      - **Full programming** (default; Decided)
      - **Class supplement**, with the helper "Strength and skills only. You do your box's workout as well, and can paste it into the WOD section."
  - **Hyrox.**
    - Division, a select defaulting to **Open** (Decided).
    - Race date, an optional native date input. Helper: "Got a race booked? Add the date and the plan eases off before it so you arrive fresh."
- The other programs have no options.

### Step 2: About you
- **Bodyweight (kg).** A number input with a decimal keypad, required, 30-250. Helper: "Used to suggest your level and to work out bodyweight moves like pull-ups and dips."
- **Sex.** A segmented control: Female · Male · Prefer not to say. Helper: "Used for level suggestions and Hyrox weights." If the answer is "Prefer not to say", the level suggestion uses training history alone, and Hyrox asks for the division explicitly.
- **How long have you trained consistently?** Less than 1 year · 1-3 years · 3+ years · I compete.
- Footer: "This stays on this phone."

### Step 3: Level (with suggestion)
- **Title and subtitle.** Title "Pick your level". Subtitle: "This changes how your plan progresses, not just how hard it is."
- **Suggestion card** (green border), above the options:
  - "Suggested: {level}"
  - "Why: {reason}". The reason comes from the engine in plain words, for example "You've trained 1-3 years. Your bodyweight is 82 kg." When maxes are known (an upgrade, or a return to this step), they are included.
  - "Your maxes in step 8 can fine-tune this."
- **Four radio cards.** Each has a "How it works" line and a "Usually" line. The suggested card carries a **Suggested** chip and is preselected.
  - **Beginner.** "Add a little weight every session. No max tests." · "Usually: under a year of steady training."
  - **Intermediate.** "Blocks of 4-8 weeks with a lighter week, ending in a test of your new max." · "Usually: 1-3 years."
  - **Advanced.** "Longer blocks with more variety and planned lighter weeks." · "Usually: 3+ years, and progress has slowed."
  - **Elite.** "High volume, built to peak for competition." · "Usually: you compete."
- The exact block ranges per level come from the engine. The card copy uses the engine's numbers.

### Step 4: Days per week
- **Only valid counts are shown** (Decided). Each is a tall radio row (64 px):
  - The count in large Oswald type.
  - A one-line description of what that count gets you, from the engine.
  - A **Recommended** chip on the engine's default.
- **One line below the options** names the unavailable counts and why, from the engine. For example: "Not offered: 2 days (too few for strength and running) and 7 days (Intermediate needs at least one rest day)."
- If only one count is valid, it is preselected and the line reads "{program} at {level} runs on {n} days."
- See mock (a2).

### Step 5: Which days
- **Day toggles.** Seven 44 × 44 day toggles (M T W T F S S). The engine's recommended spread for the chosen count is preselected.
- **Counter.** "Pick {n} · {k} picked". **Next** stays disabled until exactly n are picked. The disabled button's label explains why: "Pick 1 more day" or "Untick 1 day".
- **Preview.** Below the toggles, a live preview of how the sessions land, for example "Mon Intervals + Lower A · Tue Upper A · Thu Tempo + Lower B · Fri Upper B · Sat Long run".
- **Arrangement.** The engine places sessions on the chosen days, avoiding blocked adjacency (§3).
  - If no valid arrangement exists, show an amber note: "With these days, two heavy leg sessions end up back to back. Try a gap, for example Wed instead of Tue." **Next** stays enabled; the user may accept the warning.
  - If the arrangement only triggers warnings, show the warning text and allow **Next**.

### Step 6: Block length (block levels only)
- **Title and explainer.** Title "How long is each block?" The explainer, shown once: "A block is a run of weeks that builds toward a test of your new max. Longer blocks include a deload week: a lighter week so your body catches up."
- **Options.** One pill per length in the level's range. The recommended length is preselected and carries a chip.
- **Shape preview.** The selected length shows its shape as a strip of week cells: building (grey), deload (blue, "D"), test (green, "T"). Under it, a sentence from the engine, for example "8 weeks: 3 building, 1 deload, 3 building, then test week."
- **Hyrox with a race date.** "Your race is {n} weeks away. Your plan will end this block with a taper (lighter weeks before the race)." Block length is then fitted by the engine, and the pills are replaced by that sentence.

### Step 7: Your gym
- **Title** "Where do you train?"
- **Four preset cards:**
  - Full gym
  - CrossFit box
  - Home gym (barbell, rack, dumbbells)
  - Minimal (bodyweight and bands)
- **Adjust the list.** Expands a grouped checklist of the library's `gear`, all items preselected from the chosen preset:
  - **Free weights:** barbell and plates, squat rack, bench, dumbbells, kettlebells, trap bar, safety squat bar, landmine.
  - **Machines and cables:** cable station, leg press, hack squat, belt squat, leg curl, leg extension, calf raise machine, hip thrust machine, Smith machine.
  - **Bodyweight:** pull-up bar, rings, dip bars, box, GHD.
  - **Cardio and sleds:** rower, SkiErg, bike erg, air bike, treadmill, sled.
  - **Other:** med ball and wall target, sandbag, bands, jump rope.
- **Footer.** "We'll only plan exercises you can do here. Change this any time in Settings."
- **Program-specific note.** For Hyrox without a sled or SkiErg: "No sled or SkiErg? We'll use stand-ins and mark them."

### Step 8: Maxes
- **Title and explainer.** Title "Your current maxes". Explainer: "A max is the most you can lift once with good form. Don't guess high: a max that's too high makes every session too heavy."
- **The lifts asked for.** Only the `percent1RM` lifts the generated plan uses, after equipment substitutions, plus the run benchmark when the program runs. Machine, dumbbell and cable work never asks for a max (Decided: loaded by reps left in the tank).
- **Each lift row:**
  - The lift name and a kg input.
  - An **Enter a set instead** toggle, which turns the row into `{kg} × {reps}`. The app estimates the max and shows it live: "≈ {x} kg estimated max". Sets over 10 reps are refused: "Use a set of 10 reps or fewer for a fair estimate."
  - A **Don't know** chip.
- **The skip button.** A secondary button above the list: **I don't know my maxes**. It marks every row "Don't know" and moves on.
- **What "Don't know" means**, shown under the row once:
  - "No problem. Your first {lift} session finds your working weight."
  - "You'll do sets of 5 and stop with about 2 reps left in the tank, meaning you could have done 2 more."
  - "We'll set your weights from there."
- **Run row** (Hybrid and Hyrox): "Recent 5k or 10k time". The input takes `mm:ss`, with a 5k/10k switch. Don't know: "Run the first sessions by feel. Log a 5k or 10k and we'll set your paces."
- **Beginner.** The title becomes "Starting weights (optional)", with the body "Beginners don't need a max. Leave this empty and your first session finds your starting weights." The primary button reads **Skip**, and changes to **Next** once anything is entered.
- **Level nudge.** If the entered maxes and bodyweight point to a level other than the chosen one, an amber card appears above **Next**:
  - Text: "Your numbers look more like {level}. {one-line what changes}."
  - Buttons: **Switch to {level}** and **Keep {current}**.
  - Switching re-checks steps 4-6. If the chosen days and block length are still valid, the user stays here. If not, they go back to the first invalid step, with the note "{level} runs on {min}-{max} days. Pick again."

### Step 9: Your plan
- **Summary card:**
  - The program with its mode or division.
  - The level.
  - "{n} days: Mon Tue Thu Fri Sat".
  - "8-week blocks" (omitted for Beginner).
  - The gym.
- **This week.** A day-by-day preview of the first week.
- **Primary: Start training.**
  - If today is a training day, Today opens on it.
  - Days earlier in this week show as "Not due this week (you started on {day})".
- **Secondary link:** **Change something**, which goes back to step 1 with all answers kept.

### Existing users: first load after the upgrade

**What's preserved (Decided).**
- **Data.** Every `ironlog:*` key migrates with nothing reset: logs, PRs, maxes, journal, ticks and WODs.
- **Block position.** The current block position (`slotState`) is kept for every program.

**Order of events.**
1. Migration runs before anything renders. Before writing, it saves a safety backup labelled "Before upgrade".
2. If migration fails, the old data is untouched and Today shows: "Couldn't upgrade your data. Nothing was changed. Download a backup and contact the person who shared Iron Log with you." This comes with **Download backup**.
3. The upgrade screen appears full screen, with no tab bar:
   - Title: "Iron Log has a new planner"
   - Body: "Kept: all {n} logged sessions, {m} PRs, your maxes and your place in the block (Week {w} of {total})."
   - "New: levels, choose your training days, swap any exercise, day notes and automatic backups."
   - Primary: **Check my plan (1 minute)**
   - Secondary link: **Not now, I'm training**
4. **Not now, I'm training.**
   - The app keeps running the old plan exactly: Intermediate (the current app's block-and-test model), the current days and the current block length.
   - Today shows a dismissible card: "Finish setting up: confirm your level and training days." with **Continue**.
   - Nobody is forced through a flow mid-workout.
5. **Check my plan** runs a short version of onboarding:
   - **About you.** Bodyweight and sex. Training history is preselected as "1-3 years" and the user can change it.
   - **Your program.** The old program is mapped (Recommendation; see §12 Q1):
     - `athlete` → **Hybrid**
     - `powerlifting` → **Powerlifting**
     - `crossfit` ("CrossFit / Hyrox", a strength-only plan with pasted WODs) → **CrossFit, class supplement**, with the note "Your old plan was strength work alongside class workouts, so it's now CrossFit: class supplement. Want full CrossFit programming or Hyrox instead?" and two links.
   - **Your level.** As in step 3, with the suggestion now using the stored maxes too. Helper: "Your current plan works like Intermediate."
   - **Your days.** "You train {n} days: {days}. Keep this?" with **Keep** and **Change**. **Change** opens steps 4-5.
   - **Check your maxes.** Shown only if some maxes equal the old defaults (squat 120, bench 100, deadlift 140, strict press 60) and have no logs behind them. "These look like starting defaults, not your numbers. Fix them or mark them 'Don't know'." This addresses the REVIEW.md issue with `DEFAULT_ONE_RMS`.
   - **Done.** "All set. You're on week {w} of {total}, same as before."
6. **Block length outside the new level's range.**
   - The current block keeps its length.
   - The new length applies from the next block: "{level} blocks are {min}-{max} weeks. This block finishes at {old} weeks; the next one will be {new}."
7. **No migration questions about implements.** The library's defaults are accepted silently (Overhead Triceps Extension → dumbbell, Lateral Raise → dumbbell, Chest-supported Row → dumbbell, Standing Calf Raise → machine). Users can swap anything that's wrong (Recommendation).

---

## 3. Program tab

### 3.1 Layout (top to bottom)

1. **Plan summary.**
   - The program name (Oswald, 24 px).
   - "{level} · {n} days a week · {weeks}-week blocks". Beginner shows "adds weight each session" instead of the block length.
   - A **Change plan** button (ghost, 44 px tall, right-aligned), which scrolls to Plan settings.
2. **Block card.**
   - "Block {b} · Week {w} of {total}" and a strip of week cells: grey building, blue **D**, green **T**, with the current week outlined in accent.
   - The status line, one of:
     - "Deload week now. Test in week {t}."
     - "Test in {n} weeks."
     - "Test week."
   - The **change week** link, which opens the existing week-picker pills in a sheet. Its behaviour is unchanged: "Missed a week? Tap the week you want to be on."
   - **Beginner** has no block card. It shows a "Progress" card instead: "You add weight each session. {n} sessions in a row with every rep done."
   - **Hyrox with a race:** "Race in {n} weeks ({date}). Taper starts {date}." with **Edit**, which opens Settings > Goals.
3. **Your week.**
   - Section title, plus a **Custom layout** chip whenever the layout differs from the recommended one.
   - Seven day rows (§3.2).
   - Under the rows, a hint: "Just this week? You don't need to move anything. Open the day on Today and log it whenever you train."
4. **Reset to recommended layout.** A link-style button, 44 px tall.
5. **Plan settings.** A grouped list of rows, each 52 px tall with value and chevron:
   - Program
   - Level
   - Training days ("5 · Mon Tue Thu Fri Sat")
   - Block length
   - Mode (CrossFit only)

   Each row opens a sheet. Mid-block consequences are covered in §3.5.

### 3.2 Day rows

**Collapsed row** (min 64 px):
- The weekday ("MON", Oswald).
- The session title, for example "Intervals + Lower A".
- Up to two fatigue chips in plain words, chosen by the engine as the most relevant tags:
  - `heavyLower` "Heavy legs"
  - `heavyUpper` "Heavy upper"
  - `explosive` "Explosive"
  - `keyRunHard` "Hard run"
  - `longRun` "Long run"
  - `sledHeavy` "Heavy sled"
  - Any other tag uses the engine's `label`.
- A **Move** button on training days.
- **Rest days** show "Rest" in muted text and have no Move button.
- **Icons.** An amber **!** shows when a warning was accepted for this day. A green check shows when the day is fully logged this week.

**Tapping the row (outside Move) expands it:**
- **Exercise list.**
  - Each exercise: name, "{sets} × {reps}" and a load hint ("@ 75%", "by feel", "find your weight").
  - Each has a **Swap** button (icon plus label, 44 × 44).
  - A swapped exercise shows the swap badge (§4.5).
- **Day notes** for this weekday (§5).
- **Accepted warnings.** Any warning accepted for this day, in full, with **Undo this move**, which is available only while the move is the most recent change.

### 3.3 Rearranging days

**Recommendation: tap-to-move ("Move" → tap a target day), not drag-and-drop.**

Why not drag:
- **iOS Safari fights it.** On iOS Safari, a long press competes with text selection, the callout menu and scrolling. A drag can't start until a long-press delay, and auto-scroll near the screen edge is unreliable inside a scrolling `main`.
- **No hover on touch.** Constraint feedback needs a "hover" state to show while you're over a target. Touch has none, so with drag-and-drop users would only see why a day is blocked after dropping and failing.
- **Accessibility.** Drag is not usable with VoiceOver or Switch Control. Tap-to-move is plain buttons.
- **Thumb reach.** Seven rows of about 64 px span most of the screen, which is a long thumb drag. Two taps cover any distance.

**Moving and swapping in one interaction.** Tapping an empty (rest) day **moves** the session there; the source becomes a rest day. Tapping a day that has a session **swaps** the two days. Users don't need to learn two modes.

**Move mode, step by step:**
1. **Enter move mode.**
   - Tap **Move** on a training day.
   - The source row gets an accent outline and the label "Moving".
   - The plan summary and the block card collapse into one dimmed line ("Hybrid · Block 2 · Week 4 of 8", plus a Deload chip). Plan settings dims. Both become inert. This keeps all seven days on screen at once on a 390 × 844 phone.
   - The tab bar is replaced by a docked move bar in the same spot: "Moving {session}. Tap a day to put it there." with a **Cancel** button (44 px). Switching tabs mid-move isn't possible, so it can't leave a half-finished move behind.
   - The browser back gesture and the Escape key also cancel.
2. **Every other row becomes a target button**, the whole row, at least 64 px. Its state comes from evaluating the **whole week after the change**:
   - The evaluation covers both changed days when two days swap.
   - It covers the wrap from Sunday to the next Monday.
   - It respects role exemptions, so a programmed light or volume day never trips a heavy rule.

   | State | Look | Right-hand label | Second line |
   |---|---|---|---|
   | OK, empty day | Green outline | "Move here" | none |
   | OK, occupied day | Green outline | "Swap days" | "Swap with {session}" |
   | Warn | Amber outline, ! icon | "Move here" or "Swap days" | the rule's `short` text |
   | Blocked | Dimmed (text stays at 4.5:1 or better), lock icon | "Can't" | the rule's `short` text, prefixed "Can't go here: " |

3. **Tapping a target:**
   - **OK.** The move commits immediately and move mode ends. A snackbar shows "{session} moved to {day}." with **Undo** for 8 s.
   - **Warn.** A sheet opens:
     - Title "Move anyway?"
     - Body: the rule's `long` text.
     - Primary: **Move anyway**. Secondary: **Cancel**.
     - On confirm, the move commits and the warning is stored on the day (the amber **!**). The same snackbar with Undo appears.
   - **Blocked.**
     - Nothing changes.
     - A toast repeats the full reason (`long`), and screen readers announce it.
     - The row is `aria-disabled="true"`, not `disabled`, so it can still be focused and its reason heard.
4. **Several reasons on one target.** Show the most severe (blocked before warn). If more apply: "{short} (+{n} more)". The confirm sheet lists them all.

**Generic rule contract.** The rules come from research and live in the engine (§11). The UI needs only this shape:

```js
checkLayout(layout) -> [{ level: "block" | "warn", ruleId, days: ["Mon","Tue"],
                          short: "Two heavy leg days in a row (Mon, Tue).",
                          long:  "Lower A and Lower B would be on back-to-back days. Your legs need about 48 hours between heavy sessions to keep making progress." }]
```

The UI builds each target's state by calling `checkLayout` on the week as it would be after the move.

**Where the rules come from.** For Hybrid, the rules are R1-R8 in `docs/research/hybrid-running.md` §C3. They depend on the level. For example, at Beginner and Intermediate a hard or threshold run within 2 days of heavy legs is **blocked** (R1), but a long run the day after heavy legs is only **warned** (R6). The mock's move-in-progress screen follows these rules.

**One conflict to settle.** The research's R5 treats two heavy leg days in a row as a warning, but `docs/PLAN.md` gives it as an example of a blocked move (§12 Q8). The UI doesn't care which level wins; it only renders what `checkLayout` returns.

**Same-day order.** A day that holds both a run and a lift lists them in the order they should be done, for example "Intervals + Lower A" when the run comes first. Today shows its sections in that order. The header note says "Run first. Lift 3+ hours later if you can." when the engine marks the gap as needed (R2).

**After a move.**
- **The standing layout changes.** Moves change the standing weekly layout from this week on. The **Training days** row updates to match, since moving a session onto a rest day changes which weekdays you train.
- **Logged sessions keep their tick.** Sessions are identified by session id, not by weekday (§11), so a session already logged this week stays logged wherever it moves.
- **Moving into the past is allowed.** Moving a session to an earlier day this week means "I did or will do it then". Today shows it as due if it isn't logged.
- **Notes stay put.** Day notes belong to the weekday and do not move with the session. If the source day has notes, the snackbar adds a second action: "{session} moved to {day}. Undo · Move notes too".

**Undo and reset.**
- **Undo.** The snackbar's **Undo** reverts the last change. There is an undo stack for the session, so repeated Undo works while the Program tab stays open. Each undo shows "Undone."
- **Reset to recommended layout.**
  - Opens a sheet. Title: "Reset your week?" Body: "Sessions go back to the recommended days for {n} days a week ({days}). Logged sessions and day notes are not affected."
  - Buttons: **Reset** and **Cancel**.
  - After a reset, a snackbar shows "Week reset." with **Undo**.
  - The link is disabled, with the label "Already on the recommended layout", when nothing differs.

**In a test week:**
- **This week only.** The move bar reads: "Test week: changes apply to this week only. Your normal layout comes back next week."
- **Test rules apply.** The engine adds test-specific rules, for example: no heavy legs the day before a lower-body test; deadlift and squat tests not on the same day unless the program does that (Powerlifting).
- **Tests stay in their week.** A test can't move into next week; tapping that target is blocked with "Tests have to happen this week. Use 'Postpone' on Today if you can't make it."

### 3.4 Swapping exercises from Program

Each exercise row in an expanded day has **Swap**, which opens the same sheet as on Today (§4). The difference is scope:
- **Main lifts** apply to the whole block. No scope control is shown; the sheet says "For a one-off, swap it on Today on the day."
- **Accessories** show **Everywhere** or **Only on {weekday}s**.

### 3.5 Changing the plan mid-block

Every change opens a sheet with three parts:
1. A **preview** ("What changes"), a few lines from the engine.
2. An **effective-date choice**, where one applies.
3. Buttons **Confirm** and **Cancel**, plus **Undo** in the snackbar afterwards.

**Nothing in history is ever rewritten.** Logs, PRs and maxes stay as they are.

| Change | What happens (Recommendation) | Confirmation copy |
|---|---|---|
| **Program** | **The current block pauses.** The current program's block pauses where it is. Each program already remembers its own position. **Resuming.** Switching back within 4 weeks resumes there. After longer, the block restarts at week 1 from current maxes. **Setup for the new program.** A short setup runs: level, then days, then which days, all prefilled from the old program and validated against the new program's limits. **Maxes and swaps.** Maxes are shared, since each exercise owns its max. Swaps belong to the program they were made in. | Title: "Switch to {new}?" Body: "Your {old} block pauses at week {w} of {total}. Switch back within 4 weeks to pick up where you left off. All your maxes and history stay." Button: **Switch to {new}** |
| **Level: between block levels** (Intermediate, Advanced, Elite) | **Effective date.** The default is **From the next block**: the current block finishes unchanged. The alternative is **Start now**, which begins a new block at week 1 next Monday. **Re-checking days.** If the current day count is outside the new level's range, the days step opens first. | Title: "Change level to {level}?" Body: "{level} {one-line difference}. Your current block finishes as planned, and {level} starts with your next block on {date}." Choice: **From the next block** · **Start a new block next Monday** |
| **Level: Beginner → a block level** | **A new block starts next Monday** at week 1. **Maxes.** Any missing maxes are estimated from the last 3 weeks of logged sets, flagged "estimated", and confirmed by the first test. | Title: "Move up to {level}?" Body: "From {date} you'll train in {weeks}-week blocks with a deload week and a test at the end. Your maxes are estimated from your recent sessions until you test." |
| **Level: a block level → Beginner** | **Applies from the next session.** Loads continue from your most recent working weights, then add weight each session. No more tests. **The block ends.** The current block is closed. Its position is kept in case the user moves back up. | Title: "Switch to Beginner?" Body: "From your next session, you'll add a little weight each time instead of following a block. No more max tests. Your maxes and history stay." |
| **Days per week** | **The block week is unchanged.** **The engine re-spreads sessions.** On fewer days, main lifts are kept and accessory or easy work is merged or dropped. On more days, sessions are added. **The preview** lists what's added, moved or dropped. **Custom layout resets** to the recommended layout for the new count, and the preview says so. **Effective date.** If nothing is logged this week yet, the change applies **this week**. Otherwise the choice is **From next Monday** (default) or **This week** (with logged sessions kept). | Title: "Train {n} days a week?" Body: "You stay on week {w} of {total}. {preview lines}. Your custom day order goes back to the recommended one." Buttons: **Change to {n} days** · **Cancel** |
| **Which weekdays** | Same as moving sessions onto other days. The engine re-places sessions and the preview shows them. | Title: "Train on {days}?" Body: "{preview}." |
| **Block length** | **Same week number.** The current block keeps its week number, and the deload and test weeks are re-placed for the new length. **Shorter than the current week.** If the new length is less than or equal to the week you're on, this week continues as a loading week and next week is the test week. This matches today's `respaceAllSlots` clamp. **Other programs.** Their blocks are re-fitted too, which fixes the REVIEW.md bug where only the active program was rescaled. | Normal: "Make blocks {n} weeks? You stay on week {w}. Deload moves to week {d}, test to week {n}." Short case: "You're already on week {w}, so next week becomes your test week." |
| **CrossFit mode** | Applies from next Monday. The block position is kept. | "Switch to {mode} from {date}? Your block position and maxes stay." |
| **Hyrox race date** (set in Settings) | **Re-fitting.** The engine re-fits the current and next blocks so the taper ends on race week. **Preview.** It shows the new shape. **Race inside the current block.** The current block shortens or stretches, and the preview says how. | "Race on {date}, {n} weeks away. {engine sentence, e.g. 'This block becomes 7 weeks and ends with a 2-week taper.'}" |

---

## 4. Swap flow

### 4.1 Entry points
1. **Today card.** A **Swap** button (swap icon plus the word "Swap", 44 px tall) at the top right of every strength, accessory, conditioning, Hyrox station and run card. On a logged card it moves into the collapsed card's menu.
2. **Program tab.** **Swap** on each exercise in an expanded day (§3.4).
3. **Swap badge.** Tapping the swap badge's **Change** link reopens the sheet in its "currently swapped" state.

The swap control is **not** offered on:
- **The 10k time trial.** It can't be swapped (library §6), and the card shows **Postpone** instead.
- **Pasted WOD movements.** They're free text.

### 4.2 The bottom sheet

It slides up to about 88% of the screen height. The content area scrolls and the action bar stays put. See mock (c).

**Top to bottom:**
1. **Header.**
   - Grab handle.
   - "Swap {exercise}" (Oswald 20).
   - A close **X** (44 × 44).
   - The context line: "{session} · {weekday} · {role} · Week {w} of {total}".
2. **Current swap** (only if swapped). "Now doing {substitute} in place of {original}." with **Switch back to {original}** (ghost button). See §4.6.
3. **Notices.** Zero or more amber or blue notices. See §4.4 and the program rules below.
4. **Scope control** (segmented, 44 px tall):

   | Opened from | Main lift | Accessory |
   |---|---|---|
   | Today | **Whole block** (default; Decided) · Today only | **Everywhere** (default) · Only {weekday}s · Today only |
   | Program | Whole block (no control; see §3.4) | **Everywhere** (default) · Only {weekday}s |

   Under the control, one sentence says exactly what will change:
   - **Whole block:** "Applies to every {original} session ({Mon, Thu}) until this block ends on {date}."
   - **Today only:** "Just today. Next session goes back to {original}."
   - **Everywhere:** "Replaces {original} on {Mon, Wed, Fri} from now on."
   - **Only {weekday}s:** "Replaces {original} on {weekday}s only."
5. **Filter chips** (a horizontal scroll row, 36 px visual and 44 px hit area):
   - **My gym** is on by default. It filters by the equipment profile, and bodyweight entries with no gear always pass.
   - Then the focus chips, single-select with **All** as the default:
     - Strength
     - Muscle size
     - Power
     - Easy on joints
     - Home gym
   - **The level filter is implicit.** Only entries whose `tierFit` includes the user's level are shown.
6. **Candidates.** Radio rows, at least 64 px tall, in the library's order (closest first). Each row has:
   - The name. Its equipment shows as a small muted suffix ("machine", "dumbbells").
   - The `reason`, at most 2 lines and clamped. Tapping **More** expands it.
   - At most two badges:

     | Badge | When |
     |---|---|
     | **Your max: {x} kg** (green) | The substitute already has a max |
     | **Estimated: about {x} kg** (amber) | A ratio exists and there's no max |
     | **New: first session finds your weight** (grey) | `rir-discovery`, or `rir` load mode |
     | **No equipment** (grey) | The substitute needs no gear (Hyrox and home use) |
     | **Different movement** (blue) | The substitute's pattern differs from the original's |
7. **Hidden footer.**
   - "{n} more hidden: not in your gym or not suited to your level." with **Show all**.
   - Hidden rows then appear dimmed, with the blocking reason ("Needs: belt squat machine", "Suited to Advanced and up"). They can still be picked, since users know their gyms better than the profile does.
   - **If filtering leaves nothing:**
     - "Nothing matches. Here's the next step down." followed by the next step from `progressions`.
     - For Hyrox, the first alternative whose `needs` are met.
8. **Sticky action bar.**
   - The primary **Swap to {name}**, disabled until a row is chosen. The disabled label reads "Choose an exercise".
   - Above it, a one-line consequence repeating the scope sentence.

**After confirming:**
- The sheet closes.
- A snackbar shows "{original} swapped for {substitute} {scope phrase}." with **Undo** for 8 s.
- The card re-renders in place. **Typed but unlogged values on other cards are kept** (REVIEW.md: `renderMain` wipes typed values. The swap flow must not trigger that).

**Program rules shown as notices** (Decided: warn, never block):
- **Powerlifting competition lift** (amber):
  - "{original} is one of your competition lifts. This block builds up to testing it."
  - "If you swap it, the test at the end measures {substitute} instead, and your {original} max stays at {max} kg."
  - A swap within the lift's family gets the softer blue note: "{substitute} is a close cousin of the {original}. Fine for a block, but your meet lift won't be tested this time."
- **Hyrox, last 4 weeks before the race**, on a station (amber): "Your race is in {n} weeks. Practising on the real {station} matters now for pacing and transitions. Swap only if you can't get to one."
- **Hybrid, more than 1 of 3 key runs swapped this week** (amber): "That makes {n} of this week's 3 key runs off your feet. Running is what improves your {distance} time; try to keep at least 2 as runs."
- **Hybrid clean leaving the clean family** (blue): "The clean is here for explosive power, away from your runs. {substitute} trains something different."
- **CrossFit, Advanced or Elite leaving an Olympic lift family** (blue): "At your level, staying with a {family} variation keeps your technique sharp."
- **Strength + Hypertrophy, crossing patterns** (blue): "{substitute} works a different movement than {original}. This day will have no {pattern word}."
- **Fatigue conflict created by the swap** (amber): the rule's `short` text (§3.3).

### 4.3 Hyrox stations

- **A station's sheet lists only its alternatives.** These come from `hyroxStations[].alternatives`, in order.
- **Each row shows what it needs.** "Needs: unpowered treadmill", or the **No equipment** badge.
- **The title names the race standard.** For example "Swap Sled Push (race: 50 m at {load} kg)".
- **Alternatives keep the station's place in a Hyrox simulation.** The run-station-run order is unchanged.

### 4.4 Estimates and "find your weight" (Decided: each exercise owns its max)

| Case | In the sheet (selected row) | On the Today card |
|---|---|---|
| **The substitute has its own max** | "Uses your {substitute} max: {x} kg." | Normal prescription. |
| **A ratio exists, no max** | "We'll estimate your {substitute} max at about {x} kg from your {original} ({y} kg). It's a starting guess: people vary by 10% or more, so your first session checks it." | An amber **Estimated max** chip. Prescription "3 × 5 @ 60% · about {kg} kg". Line: "Estimated from your {original}. If set 1 feels much easier or harder than the target, change the weight for the other sets. We'll correct your max from what you log." |
| **Bodyweight ↔ weighted calisthenics** (needs bodyweight; Decided) | "At your bodyweight of {bw} kg, that's about {n} reps, estimated from your {original}." | "About {n} reps (estimated)." |
| **No ratio** (`rir-discovery`) or a machine, dumbbell or cable exercise | "New to Iron Log: your first session finds your weight." | A grey **Find your weight** chip. Prescription "{sets} × {reps} · stop with about {r} reps left in the tank". The weight field is empty with the placeholder "Pick". The line: "Pick a weight you could lift {reps + r} times, and log it. Next session's weight comes from what you log." After logging: "Got it. Next time: {sets} × {reps} at {kg} kg, based on today." |
| **Test day, swap to a 1-rep-max lift** (Decided) | Replaces the scope control: **Test {substitute} instead** · **Postpone the test** | Test card for the substitute as normal. The result sets **only** the substitute's max. |
| **Test day, swap to a machine or `rir` lift** (Decided) | **Test {substitute} with a heavy set** · **Postpone the test** | "Heaviest clean set of 5-8 reps, with 0-1 reps left in the tank. Machines aren't tested for a single rep." The result is saved as an estimated max. |
| **Test day, postpone** (Decided) | "Do {substitute} today as normal training. Test {original} later this week, or skip the test and keep your {max} kg max." | The original's test card moves to "Still to do this week". If the week ends untested, see §10. |

**Estimates in the Lifts tab.**
- **Ratio estimates.** A ratio-based number shows as "about {x} kg · estimated from {original}". It is never a PR (library §7).
- **Replaced by your own sets.** It is replaced by "{x} kg · from your sets" after the first qualifying logged set (10 reps or fewer).
- **Provisional until confirmed.** Until two sessions agree within 5%, the max shows a "provisional" note: "Settling in: {n} more session to confirm."

### 4.5 How a swapped exercise is badged everywhere

| Place | Badge |
|---|---|
| **Today card** | Under the name: a chip with the swap icon and **SWAPPED** (**SWAPPED TODAY** for a today-only swap), then the text "in place of {original}", then a **Change** link (44 px hit area). |
| **Program day row** | "{substitute}", followed by a small muted "for {original}" and the swap icon. |
| **Log history** | Entries carry the exercise actually done, followed by a muted "in place of {original}". Search matches both names. |
| **Copy workout** | "Back Squat (for Front Squat) - 3 x 5 @ 70kg". |
| **Lifts** | No swap badge. Maxes belong to exercises, not slots. The substitute's tile shows "In your plan this block". |

### 4.6 Reverting

- **From the sheet.** The current-swap row has **Switch back to {original}**, shown in both the Today and Program sheets.
- **Confirmation (whole-block swap).**
  - Title: "Switch back to {original}?"
  - Body: "{original} returns from your next session at week {w}'s weights, from your {max} kg max. Your {substitute} sets stay in its own history."
  - Button: **Switch back**
- **Today only** reverts with no confirmation, just an Undo snackbar.
- **Block end** (Recommendation; see §12 Q3): on the first day of the next block, Today shows a card:
  - "New block. Keep {substitute} in place of {original}?"
  - Primary: **Keep {substitute}** (default). Secondary: **Go back to {original}**.
  - Swaps are never reverted silently.
- **Accessory swaps** with scope **Everywhere** persist until changed. There is no block-end prompt.

### 4.7 History and "Last time"

- **Logs record the real exercise.** Logs are keyed by the exercise actually done (library id in `movement`), with `swappedFrom` and `swapScope` recorded. `exerciseId` stays the slot-instance id (library §7).
- **"Last time" on a swapped card** shows the substitute's last log, never the original's. If there is none: "First time logging {substitute} in Iron Log."
- **After switching back,** "Last time" shows the original's last log with its date ("Last time · 3 weeks ago").
- **Progress across a swap.** The original's block progression does not advance while it is swapped out. When it comes back, it uses the current week's prescription from its own max.
- **"Logged this week"** for the slot counts the substitute's log, so the day still reads as done.

---

## 5. Day notes

- **What they are.** Free text per **weekday** (Decided), for warm-up and rehab/prehab. One note per weekday is shared across programs (Recommendation; see §12 Q2), since rehab follows the person, not the plan. The limit is 1,000 characters, with a counter from 900.
- **Where they're shown.**
  - On Today, at the top of that weekday's session.
  - They sit below the day header and any test or deload banner, and above the Strength section.
  - The card is titled "WARM-UP & REHAB" with a pencil **Edit** button (44 px).
  - Line breaks are kept. Notes longer than 6 lines collapse, with **Show all**.
  - See mock (d).
- **Where they're edited.**
  1. **Today.** Tapping the card or **Edit** turns it into a textarea in place, with **Done** and the keyboard. It also saves on blur. Font size is 16 px, so iOS doesn't zoom.
  2. **Program.** The expanded day row has the same field.
  3. **Copy to other days.** In the editor, **Copy to other days** opens day chips. Picking days overwrites their notes after a confirmation: "Replace notes on {days}?"
- **Empty state.**
  - On training days, a slim dashed row (44 px): "+ Add warm-up or rehab notes for {weekday}s".
  - On rest days, nothing is shown.
  - In the Program expanded row, the placeholder: "e.g. 5 min bike, 90/90 hips 2 × 8. Left knee: Spanish squat holds before squats."
- **In Copy workout.** The notes come first, under "Warm-up & rehab:" (§6.6).
- **When sessions move.** Notes stay on their weekday, and the move snackbar offers **Move notes too** (§3.3).

---

## 6. Today tab

### 6.1 What changes, top to bottom

1. **Global banners** (§7.4).
2. **Day pills.**
   - Unchanged, plus a 4 px dot under training days and a check on days fully logged this week.
   - Pill height grows to a 36 px visual with a 44 px hit area.
3. **Day header.**
   - The weekday (Oswald 24).
   - Then the session title and context: "Intervals + Lower A · Week 4 of 8 · change week".
   - Beginner: "Lower A · Session 12".
   - Rest day: "Rest".
4. **Plan banners.** At most one is shown, in this priority order:
   1. Test week (existing, reworded slightly)
   2. Deload week
   3. New block, with the keep-swap prompt
   4. Level-up suggestion
   5. Finish setting up (upgrade)
5. **Day notes** (§5).
6. **Strength & accessories, Run and WOD sections.** Unchanged structure, with these card changes:
   - **Swap button and badges** (§4).
   - **Calorie logging.** Erg and bike cards have a **Metres · Calories** switch (Decided: bikes and ergs can log calories). The set-row header changes to match, and the choice is remembered per exercise. The air bike defaults to calories.
   - **Logged cards collapse** (Recommendation). A logged card shrinks to a one-line summary ("Clean · 3 × 2 @ 60 kg ✓"); tap to expand and edit. Mid-session, this cuts scrolling by about half.
   - **Accepted warnings show on the day.** If the day has an accepted adjacency warning, a quiet amber line under the header reads: "Heads up: this comes the day after heavy legs. It's fine to run a little slower today."
7. **Copy workout** (§6.6).

### 6.2 Deload banner
- **Look.** A blue-bordered card (`--info`) with a trending-down icon. See mock (d).
- **Copy.** "**Deload week.** Lighter weights and fewer sets so your body can catch up. It should feel easy. That's the point. Back to full training next week."
- **Role chip.** On deload cards, the role chip reads **Deload** (blue), replacing Heavy, Medium or Light.

### 6.3 Test week banner (existing, kept)
- **Normal.** "**Test week.** Everything else is light. {plan of test days}. Your next block starts the week after you test."
- **Overdue.** "**Test week overdue.** Log your tests this week, or skip the test and your next block starts on Monday. Next week training carries on as normal, with the test still open." with a **Skip the test** button (beginners: "Skip the check-in"). Once pressed, the banner turns blue and the button goes: "**Test skipped.** Your next block starts on Monday off your current maxes. You can still log a test below this week." (beginners: "**Check-in skipped.** Keep adding weight each session; normal training is back on Monday."). The week after, a blue banner: "**Test still open.** This is a normal training week. Last week's tests are below if you still want to log one; your next block starts next week either way." and the open tests sit under "Still to do this week" with "Still open from last week's test." (audit M7).
- **Swapped lifts.** The plan line names the substitute where one applies: "Wed: Back Squat (for Front Squat), Bench, Deadlift".

### 6.4 Beginner progression messages
Beginner prescriptions show weights, never percentages. The engine supplies the numbers; the UI owns the words.
- **Before logging:** "3 × 5 at {kg} kg · +{inc} kg on last time". On the very first session: "3 × 5 · find your starting weight".
- **After logging, all reps done** (green): "All reps done. Next session: {kg} kg (+{inc} kg)."
- **After logging, missed reps** (grey): "Missed a few reps. Next session: same weight, {kg} kg."
- **Second miss in a row** (amber): "Two sessions at {kg} kg without every rep. Next session drops to {lower} kg so you can build back up."
- **Level-up card**, when the engine says progress has slowed on {n} lifts:
  - "Progress has slowed on {n} lifts. Ready for Intermediate? You'd train in blocks with a deload week and a test at the end."
  - Buttons: **Tell me more**, which opens the level sheet, and **Not yet**, which hides the card for 2 weeks.

### 6.5 Calibration sessions (no max)
- **The card.** A card whose lift has no max ("Don't know" in onboarding) shows the grey **Find your weight** chip, the prescription "{sets} × 5 · stop with about 2 reps left in the tank", and the placeholder "Pick".
- **The explainer.** Under the card, shown once per lift: "Reps left in the tank: how many more clean reps you could have done. 2 in the tank means stop when you could do 2 more."

### 6.6 Copy workout (replaces "Copy for WHOOP"; Decided)
- **Button.** A pill button at the bottom of the day.
  - When anything is logged for this day this week, the label is **Copy workout**.
  - When nothing is logged, it is **Copy plan** (Recommendation; see §12 Q5). It is never disabled.
  - After tapping, it reads **Copied** with a check for 1.6 s. **It must not re-render the page** (REVIEW.md bug: typed values wiped).
- **Content.** Plain ASCII, as today:

  ```
  Monday Workout - Intervals + Lower A
  Hybrid - Intermediate - Week 4 of 8 (deload)

  Warm-up & rehab:
  5 min easy bike
  90/90 hip switches 2 x 8
  Left knee: Spanish squat hold 3 x 45s before squatting

  Intervals - 4 x 800m - 5.1 km in 24:40
  Clean - 3 x 2 @ 60kg
  Back Squat (for Front Squat) - 3 x 5 @ 70kg
  Romanian Deadlift - 2 x 8 @ 80kg

  Notes:
  Knee fine on squats. Felt fresh.
  ```

- **Copy plan.** The same header, then the warm-up notes, then each exercise as its prescription: "Back Squat - 3 x 5 @ 70kg (planned)".
- **Omitted.** Unlogged exercises are left out of **Copy workout** but included in **Copy plan**.
- **Erg units.** Calorie results read "Row - 3 x 20 cal".

---

## 7. Settings and Data

The Settings tab, in group order. See mock (e).

### 7.1 Your plan
- **One row.** "Hybrid · Intermediate · 5 days · 8-week blocks", with **Change in Program**, which switches tab and scrolls to Plan settings.

### 7.2 Profile
- **Bodyweight.**
  - Shows "{kg} kg · updated {relative date}".
  - Tapping opens an inline number field (16 px font, decimal keypad, range 30-250).
  - After 8 weeks without an update, the row shows "Still {kg} kg?" in amber, because the level suggestion and bodyweight conversions use it.
- **Sex.** The same control as in onboarding.
- **Training history.** The same control as in onboarding.

### 7.3 Goals
- **Run goal** (editable; replaces the hardcoded 45:00).
  - Distance chips: 5k · 10k · Half · Marathon · Other ({km}).
  - A target time `h:mm:ss` or `mm:ss`, with live pace: "= {pace}/km".
  - The Lifts running card shows "Goal: 10k in 45:00", with **Edit**, which opens this row.
  - **Paces still come from your current time, not the goal.** Helper: "Your training paces come from your current time. The goal is what you're working toward."
  - **Clearing the field resets the goal**, with Undo. This fixes the REVIEW.md bug where clearing the 10k time is ignored.
- **Hyrox race** (shown only when the program is Hyrox).
  - **Race date.** A native date input with **Clear**.
  - **Division.** Open · Pro · Doubles · Relay, then Women · Men · Mixed where that applies. The default is Open (Decided).
  - **Preview.** A row shows the engine's sentence: "Race in {n} weeks. Taper starts {date}."
  - **Confirmation.** Changing either opens the mid-block confirmation from §3.5.
  - **A past race date** is cleared automatically the day after, with a Today card: "Race day was {date}. How did it go? Log your result in the WOD section. Your plan is back to normal training." (If the date is not cleared, the plan keeps tapering towards a race that has already happened.)

### 7.4 Your gym
- **Summary.** The preset name and "{n} items".
- **Opening it** shows the same preset cards and checklist as onboarding step 7.
- **Saving.** When saving would remove gear the plan uses, a preview sheet lists the automatic swaps: "3 exercises change: Hack Squat → Goblet Squat (Mon), Leg Curl → Nordic Curl (Wed, Fri) …". Buttons: **Save and swap** and **Cancel**.
- **Badging.** The new swaps are badged as normal and can be reverted individually.

### 7.5 Data
- **Save status.** A dot and one line:
  - Green: "Saved on this phone · {relative time}"
  - Amber: "Not saved: see the message at the top"
- **Download backup** (primary ghost button, 44 px).
  - Downloads `ironlog-backup-YYYY-MM-DD.json`, the name `exportFilename()` in `js/store.js` already uses.
  - If the Web Share API with files is available (iOS), the button opens the share sheet instead, so the file can go to Files or iCloud.
- **Restore from file** (ghost button). This is the import flow:
  1. A file picker that accepts `.json`.
  2. **Validation**, done before anything else.
     - Invalid file: "This file isn't an Iron Log backup, or it's damaged. Nothing was changed."
     - Newer version: "This backup is from a newer version of Iron Log. Update the app, then try again. Nothing was changed."
  3. **Summary sheet.** Title "Restore this backup?" It shows two columns, **In the file** and **On this phone now**:
     - Date saved
     - Program and week
     - Logged sessions
     - PRs
     - Journal notes
     - Maxes
  4. **Body:** "This replaces everything on this phone with the file. We'll back up your current data first, so you can undo this from Automatic backups."
  5. **Primary: Replace my data.** It is styled as destructive: an accent outline on a dark background, not a filled button, so a quick tap doesn't hit it by accident. Secondary: **Cancel**.
  6. **Unlogged values.** If there are unlogged typed values on Today, add: "You have unsaved sets on Today. They'll be lost."
  7. **Result.** On success: a snackbar "Backup restored. {n} sessions loaded." with **Undo**, which restores the pre-import backup.
  - Replace-only for now (Recommendation; see §12 Q4). Merging belongs with future sync.
- **Automatic backups.**
  - The helper reads "One a day, kept for 7 days."
  - **Daily backups.** Up to 7 daily rows ("Today 06:12 · 412 sessions · Week 4 of 8"), each with **Restore**. **Restore** runs the same summary-and-confirm sheet as import.
  - **Safety backups.** These are made before an import, a restore, a repair of damaged data, or the upgrade. They are listed under the daily ones with their reason ("Before restore · 28 Nov"), and the last 3 are kept.
  - **Change needed in the foundation store.** `js/store.js` currently keeps 7 backups **in total** (`BACKUPS_KEPT`), with daily and safety backups in one list. Three imports in a row would then push out three days of daily history. Keep the two pools separate: 7 daily backups plus the last 3 safety backups.
  - The list shows 4 rows, with **Show {n} more**.
  - **Empty:** "No backups yet. The first one is made today."
- **Repair notice.** If the store repaired damaged values at load (`store.repairs`), the Data group shows an amber line: "Fixed {n} damaged saved values when the app opened. A backup of the originals was saved first." This replaces the current "details in the browser console" wording: users can't open a console on a phone.
- **Where the card lives now.** The foundation's data card (`js/ui/data-card.js`) sits at the bottom of the Lifts tab for now, and its file comment already anticipates a Settings screen. It moves to Settings > Data, and its native `confirm()` calls become the summary sheet above. "Export backup" and "Import backup" are renamed **Download backup** and **Restore from file**.
- **Where data lives.** A footnote: "Your data is stored only on this phone. Download a backup before you clear your browser or change phones."

### 7.6 Units
- **A fixed row:** "Weight · kg" with the helper "Iron Log uses kilograms only." (Decided.) No control.
- **The row exists** so users looking for units get an answer instead of hunting.

### 7.7 About
- **Content.** The version and "Made for training with mates."
- **No account or sync copy** until it exists.

### 7.8 Global banners (all tabs)
| Banner | When | Copy | Actions |
|---|---|---|---|
| **Save failed** (amber card, top of every tab, not dismissible while failing) | Any storage write fails (quota, blocked) | "**Couldn't save your last change.** Your phone may be out of space for Iron Log, or private browsing is on. Download a backup now so nothing is lost." | **Download backup** · **Try again** |
| **Recovered** | The next write succeeds | Snackbar "Saved. All caught up." | none |
| **Private browsing** | Storage is unavailable at load | "Private browsing is on. Iron Log can't keep your data after you close this tab. Open it in a normal tab to keep your history." | **Got it** |
| **Another tab** | Another tab writes (`storage` event) | "Iron Log is open in another tab. Use one at a time so changes don't overwrite each other." | **Reload this tab** |
| **New day** | The app was left open past midnight and becomes visible again | "It's {weekday} now." | **Go to today** (auto-switches if the user hasn't picked a day in the last 30 min) |

---

## 8. Microcopy

Every new or changed string is listed here. Keys are suggestions for a `strings.js`. Punctuation is plain; the UI may use `·` as a separator, as it does today.

### 8.1 Global
| Key | String |
|---|---|
| `tab.today` / `tab.program` / `tab.lifts` / `tab.log` / `tab.settings` | Today / Program / Lifts / Log / Settings |
| `hdr.sub` | {program} · {level} · Week {w} of {total} |
| `hdr.sub.beginner` | {program} · Beginner · Session {n} |
| `common.undo` | Undo |
| `common.undone` | Undone. |
| `common.cancel` | Cancel |
| `common.done` | Done |
| `common.next` | Next |
| `common.back` | Back |
| `common.edit` | Edit |
| `common.change` | Change |
| `common.showAll` | Show all |
| `common.showMore` | Show {n} more |
| `save.fail.title` | Couldn't save your last change. |
| `save.fail.body` | Your phone may be out of space for Iron Log, or private browsing is on. Download a backup now so nothing is lost. |
| `save.fail.download` | Download backup |
| `save.fail.retry` | Try again |
| `save.recovered` | Saved. All caught up. |
| `save.private` | Private browsing is on. Iron Log can't keep your data after you close this tab. Open it in a normal tab to keep your history. |
| `save.otherTab` | Iron Log is open in another tab. Use one at a time so changes don't overwrite each other. |
| `save.otherTab.action` | Reload this tab |
| `day.changed` | It's {weekday} now. |
| `day.changed.action` | Go to today |
| `input.weight.range` | Enter a weight from 0 to 500 kg. |
| `input.bodyweight.range` | Enter your bodyweight in kg, from 30 to 250. |
| `input.time.format` | Use minutes and seconds, like 45:00. |
| `input.reps.range` | Enter reps from 1 to 100. |
| `log.empty.blank` | Enter at least one set before logging. |

### 8.2 Onboarding
| Key | String |
|---|---|
| `onb.welcome.body` | A training plan that adjusts to you, and a log for every set. Setup takes about two minutes. |
| `onb.welcome.start` | Set up my plan |
| `onb.welcome.restore` | Restore from a backup file |
| `onb.welcome.foot` | Everything stays on this phone. You can download a backup any time in Settings. |
| `onb.step` | Step {n} of {total} |
| `onb.program.title` | What are you training for? |
| `onb.program.days` | {min}-{max} days a week |
| `onb.program.crossfit` | Strength, gymnastics and conditioning workouts. Or just the strength side, alongside your box's classes. |
| `onb.program.hyrox` | Running plus the 8 Hyrox stations, built on strength that holds up when you're tired. |
| `onb.program.powerlifting` | Squat, bench and deadlift, trained often and built up to a max test. |
| `onb.program.hybrid` | Lift heavy and run well: strength work plus key runs every week. |
| `onb.program.sh` | Get stronger and build muscle. Gym-based, no running. |
| `onb.crossfit.full` | Full programming |
| `onb.crossfit.supp` | Class supplement |
| `onb.crossfit.supp.help` | Strength and skills only. You do your box's workout as well, and can paste it into the WOD section. |
| `onb.hyrox.division` | Division |
| `onb.hyrox.race` | Race date (optional) |
| `onb.hyrox.race.help` | Got a race booked? Add the date and the plan eases off before it so you arrive fresh. |
| `onb.about.title` | A bit about you |
| `onb.about.bw` | Bodyweight (kg) |
| `onb.about.bw.help` | Used to suggest your level and to work out bodyweight moves like pull-ups and dips. |
| `onb.about.sex` | Sex |
| `onb.about.sex.opts` | Female / Male / Prefer not to say |
| `onb.about.sex.help` | Used for level suggestions and Hyrox weights. |
| `onb.about.history` | How long have you trained consistently? |
| `onb.about.history.opts` | Less than 1 year / 1-3 years / 3+ years / I compete |
| `onb.about.privacy` | This stays on this phone. |
| `onb.level.title` | Pick your level |
| `onb.level.sub` | This changes how your plan progresses, not just how hard it is. |
| `onb.level.suggested` | Suggested: {level} |
| `onb.level.why` | Why: {reason} |
| `onb.level.why.foot` | Your maxes in step {n} can fine-tune this. |
| `onb.level.chip` | Suggested |
| `level.beginner.how` | Add a little weight every session. No max tests. |
| `level.beginner.who` | Usually: under a year of steady training. |
| `level.intermediate.how` | Blocks of {min}-{max} weeks with a lighter week, ending in a test of your new max. |
| `level.intermediate.who` | Usually: 1-3 years. |
| `level.advanced.how` | Longer blocks with more variety and planned lighter weeks. |
| `level.advanced.who` | Usually: 3+ years, and progress has slowed. |
| `level.elite.how` | High volume, built to peak for competition. |
| `level.elite.who` | Usually: you compete. |
| `onb.days.title` | How many days a week can you train? |
| `onb.days.sub` | {program} · {level} |
| `onb.days.chip` | Recommended |
| `onb.days.unavailable` | Not offered: {list}. (Each item is "{n} days ({reason})", joined by " and ".) |
| `onb.days.only` | {program} at {level} runs on {n} days. |
| `onb.which.title` | Which days? |
| `onb.which.count` | Pick {n} · {k} picked |
| `onb.which.more` | Pick {n} more day / Pick {n} more days |
| `onb.which.fewer` | Untick {n} day / Untick {n} days |
| `onb.which.clash` | With these days, {short}. Try a gap, for example {suggestion}. |
| `onb.block.title` | How long is each block? |
| `onb.block.explain` | A block is a run of weeks that builds toward a test of your new max. Longer blocks include a deload week: a lighter week so your body catches up. |
| `onb.block.shape` | {n} weeks: {engine sentence} |
| `onb.block.race` | Your race is {n} weeks away. Your plan will end this block with a taper: lighter weeks before the race. |
| `onb.gym.title` | Where do you train? |
| `onb.gym.presets` | Full gym / CrossFit box / Home gym (barbell, rack, dumbbells) / Minimal (bodyweight and bands) |
| `onb.gym.adjust` | Adjust the list |
| `onb.gym.foot` | We'll only plan exercises you can do here. Change this any time in Settings. |
| `onb.gym.hyrox` | No sled or SkiErg? We'll use stand-ins and mark them. |
| `onb.max.title` | Your current maxes |
| `onb.max.explain` | A max is the most you can lift once with good form. Don't guess high: a max that's too high makes every session too heavy. |
| `onb.max.skipAll` | I don't know my maxes |
| `onb.max.dontKnow` | Don't know |
| `onb.max.useSet` | Enter a set instead |
| `onb.max.estimate` | ≈ {kg} kg estimated max |
| `onb.max.tooManyReps` | Use a set of 10 reps or fewer for a fair estimate. |
| `onb.max.dontKnow.help` | No problem. Your first {lift} session finds your working weight. You'll do sets of 5 and stop with about 2 reps left in the tank, meaning you could have done 2 more. We'll set your weights from there. |
| `onb.max.run` | Recent 5k or 10k time |
| `onb.max.run.dontKnow` | Run the first sessions by feel. Log a 5k or 10k and we'll set your paces. |
| `onb.max.beginner.title` | Starting weights (optional) |
| `onb.max.beginner.body` | Beginners don't need a max. Leave this empty and your first session finds your starting weights. |
| `onb.max.skip` | Skip |
| `onb.max.nudge` | Your numbers look more like {level}. {difference}. |
| `onb.max.nudge.switch` | Switch to {level} |
| `onb.max.nudge.keep` | Keep {current} |
| `onb.max.nudge.recheck` | {level} runs on {min}-{max} days. Pick again. |
| `onb.plan.title` | Your plan |
| `onb.plan.start` | Start training |
| `onb.plan.change` | Change something |
| `onb.plan.notDue` | Not due this week (you started on {weekday}) |

### 8.3 Upgrade
| Key | String |
|---|---|
| `upg.title` | Iron Log has a new planner |
| `upg.kept` | Kept: all {n} logged sessions, {m} PRs, your maxes and your place in the block (Week {w} of {total}). |
| `upg.new` | New: levels, choose your training days, swap any exercise, day notes and automatic backups. |
| `upg.go` | Check my plan (1 minute) |
| `upg.later` | Not now, I'm training |
| `upg.card` | Finish setting up: confirm your level and training days. |
| `upg.card.action` | Continue |
| `upg.crossfitMap` | Your old plan was strength work alongside class workouts, so it's now CrossFit: class supplement. Want full CrossFit programming or Hyrox instead? |
| `upg.levelHelp` | Your current plan works like Intermediate. |
| `upg.days` | You train {n} days: {days}. Keep this? |
| `upg.days.keep` | Keep |
| `upg.defaults` | These look like starting defaults, not your numbers. Fix them or mark them "Don't know". |
| `upg.blockLen` | {level} blocks are {min}-{max} weeks. This block finishes at {old} weeks; the next one will be {new}. |
| `upg.done` | All set. You're on week {w} of {total}, same as before. |
| `upg.failed` | Couldn't upgrade your data. Nothing was changed. Download a backup and contact the person who shared Iron Log with you. |

### 8.4 Program tab
| Key | String |
|---|---|
| `prog.summary` | {level} · {n} days a week · {weeks}-week blocks |
| `prog.summary.beginner` | Beginner · {n} days a week · adds weight each session |
| `prog.changePlan` | Change plan |
| `prog.block` | Block {b} · Week {w} of {total} |
| `prog.block.deloadNow` | Deload week now. Test in week {t}. |
| `prog.block.testIn` | Test in {n} weeks. / Test next week. |
| `prog.block.testNow` | Test week. |
| `prog.block.changeWeek` | change week |
| `prog.block.weekHelp` | Missed a week? Tap the week you want to be on. |
| `prog.beginner.card` | You add weight each session. {n} sessions in a row with every rep done. |
| `prog.race` | Race in {n} weeks ({date}). Taper starts {date}. |
| `prog.week.title` | Your week |
| `prog.week.custom` | Custom layout |
| `prog.week.hint` | Just this week? You don't need to move anything. Open the day on Today and log it whenever you train. |
| `prog.day.rest` | Rest |
| `prog.day.move` | Move |
| `prog.day.notes` | Day notes |
| `tag.heavyLower` / `tag.heavyUpper` / `tag.explosive` / `tag.keyRunHard` / `tag.longRun` / `tag.sledHeavy` | Heavy legs / Heavy upper / Explosive / Hard run / Long run / Heavy sled |
| `move.bar` | Moving {session}. Tap a day to put it there. |
| `move.bar.test` | Test week: changes apply to this week only. Your normal layout comes back next week. |
| `move.source` | Moving |
| `move.ok.empty` | Move here |
| `move.ok.swap` | Swap days |
| `move.ok.swapWith` | Swap with {session} |
| `move.blocked.label` | Can't |
| `move.blocked.prefix` | Can't go here: {short} |
| `move.more` | {short} (+{n} more) |
| `move.warn.title` | Move anyway? |
| `move.warn.confirm` | Move anyway |
| `move.done` | {session} moved to {weekday}. |
| `move.swapped` | {a} and {b} swapped days. |
| `move.notesToo` | Move notes too |
| `move.testWeekOnly` | Tests have to happen this week. Use "Postpone" on Today if you can't make it. |
| `move.undoThis` | Undo this move |
| `rule.example.consecutiveHeavyLower.short` | Two heavy leg days in a row ({a}, {b}). |
| `rule.example.consecutiveHeavyLower.long` | {s1} and {s2} would be on back-to-back days. Your legs need about 48 hours between heavy sessions to keep making progress. |
| `rule.example.wrapHeavyLower.short` | Heavy legs on Sunday, then {session} on Monday. |
| `rule.example.hardRunAfterLegs.short` | Hard run the day after heavy legs ({a}, {b}). |
| `rule.example.hardRunAfterLegs.long` | {run} on {day} would come the day after {session}. Heavy legs slow your running for about 2 days, so the run wouldn't do its job. |
| `rule.example.runAfterLegs.short` | Long run the day after heavy legs ({a}, {b}). |
| `rule.example.runAfterLegs.long` | {run} on {day} would come the day after {session}. You can do it, but expect tired legs: run by effort and accept slower splits. |
| `today.runFirst` | Run first. Lift 3+ hours later if you can. |
| `rule.example.beforeTest.short` | Heavy legs the day before your {lift} test. |
| `reset.link` | Reset to recommended layout |
| `reset.disabled` | Already on the recommended layout |
| `reset.title` | Reset your week? |
| `reset.body` | Sessions go back to the recommended days for {n} days a week ({days}). Logged sessions and day notes are not affected. |
| `reset.confirm` | Reset |
| `reset.done` | Week reset. |
| `settings.row.program` / `.level` / `.days` / `.block` / `.mode` | Program / Level / Training days / Block length / Mode |
| `change.program.title` | Switch to {new}? |
| `change.program.body` | Your {old} block pauses at week {w} of {total}. Switch back within 4 weeks to pick up where you left off. All your maxes and history stay. |
| `change.program.confirm` | Switch to {new} |
| `change.level.title` | Change level to {level}? |
| `change.level.body` | {level}: {difference}. Your current block finishes as planned, and {level} starts with your next block on {date}. |
| `change.level.optNext` | From the next block |
| `change.level.optNow` | Start a new block next Monday |
| `change.levelUpFromBeginner.title` | Move up to {level}? |
| `change.levelUpFromBeginner.body` | From {date} you'll train in {weeks}-week blocks with a deload week and a test at the end. Your maxes are estimated from your recent sessions until you test. |
| `change.toBeginner.title` | Switch to Beginner? |
| `change.toBeginner.body` | From your next session, you'll add a little weight each time instead of following a block. No more max tests. Your maxes and history stay. |
| `change.days.title` | Train {n} days a week? |
| `change.days.body` | You stay on week {w} of {total}. {preview} Your custom day order goes back to the recommended one. |
| `change.days.confirm` | Change to {n} days |
| `change.days.optNextWeek` | From next Monday |
| `change.days.optThisWeek` | This week (logged sessions stay) |
| `change.weekdays.title` | Train on {days}? |
| `change.block.body` | Make blocks {n} weeks? You stay on week {w}. Deload moves to week {d}, test to week {n}. |
| `change.block.short` | You're already on week {w}, so next week becomes your test week. |
| `change.mode.body` | Switch to {mode} from {date}? Your block position and maxes stay. |
| `change.race.body` | Race on {date}, {n} weeks away. {engine sentence} |
| `change.confirm` | Confirm |

### 8.5 Swap
| Key | String |
|---|---|
| `swap.btn` | Swap |
| `swap.title` | Swap {exercise} |
| `swap.title.hyrox` | Swap {station} (race: {standard}) |
| `swap.context` | {session} · {weekday} · {role} · Week {w} of {total} |
| `swap.current` | Now doing {substitute} in place of {original}. |
| `swap.revert` | Switch back to {original} |
| `swap.scope.block` | Whole block |
| `swap.scope.today` | Today only |
| `swap.scope.everywhere` | Everywhere |
| `swap.scope.weekday` | Only {weekday}s |
| `swap.scope.block.desc` | Applies to every {original} session ({days}) until this block ends on {date}. |
| `swap.scope.today.desc` | Just today. Next session goes back to {original}. |
| `swap.scope.everywhere.desc` | Replaces {original} on {days} from now on. |
| `swap.scope.weekday.desc` | Replaces {original} on {weekday}s only. |
| `swap.scope.programNote` | For a one-off, swap it on Today on the day. |
| `swap.filter.gym` | My gym |
| `swap.filter.all` | All |
| `swap.filter.focus` | Strength / Muscle size / Power / Easy on joints / Home gym |
| `swap.badge.ownMax` | Your max: {kg} kg |
| `swap.badge.estimate` | Estimated: about {kg} kg |
| `swap.badge.new` | New: first session finds your weight |
| `swap.badge.noEquip` | No equipment |
| `swap.badge.diffMove` | Different movement |
| `swap.needs` | Needs: {gear} |
| `swap.tierHidden` | Suited to {level} and up |
| `swap.hidden` | {n} more hidden: not in your gym or not suited to your level. |
| `swap.empty` | Nothing matches. Here's the next step down. |
| `swap.confirm` | Swap to {name} |
| `swap.confirm.disabled` | Choose an exercise |
| `swap.done.block` | {original} swapped for {substitute} for this block. |
| `swap.done.today` | {original} swapped for {substitute} today. |
| `swap.done.everywhere` | {original} swapped for {substitute} everywhere. |
| `swap.done.weekday` | {original} swapped for {substitute} on {weekday}s. |
| `swap.est.ownMax` | Uses your {substitute} max: {kg} kg. |
| `swap.est.ratio` | We'll estimate your {substitute} max at about {kg} kg from your {original} ({y} kg). It's a starting guess: people vary by 10% or more, so your first session checks it. |
| `swap.est.bodyweight` | At your bodyweight of {bw} kg, that's about {n} reps, estimated from your {original}. |
| `swap.est.find` | New to Iron Log: your first session finds your weight. |
| `swap.test.substitute` | Test {substitute} instead |
| `swap.test.heavySet` | Test {substitute} with a heavy set |
| `swap.test.postpone` | Postpone the test |
| `swap.test.postpone.desc` | Do {substitute} today as normal training. Test {original} later this week, or skip the test and keep your {max} kg max. |
| `swap.warn.pl` | {original} is one of your competition lifts. This block builds up to testing it. If you swap it, the test at the end measures {substitute} instead, and your {original} max stays at {max} kg. |
| `swap.note.plFamily` | {substitute} is a close cousin of the {original}. Fine for a block, but your meet lift won't be tested this time. |
| `swap.warn.hyroxRace` | Your race is in {n} weeks. Practising on the real {station} matters now for pacing and transitions. Swap only if you can't get to one. |
| `swap.warn.hybridRuns` | That makes {n} of this week's 3 key runs off your feet. Running is what improves your {distance} time; try to keep at least 2 as runs. |
| `swap.note.hybridClean` | The clean is here for explosive power, away from your runs. {substitute} trains something different. |
| `swap.note.cfOly` | At your level, staying with a {family} variation keeps your technique sharp. |
| `swap.note.shPattern` | {substitute} works a different movement than {original}. This day will have no {pattern}. |
| `swap.tt.noSwap` | The 10k time trial sets all your run paces, so it can't be swapped. You can postpone it. |
| `swap.tt.postpone` | Postpone |
| `swap.badge.card` | SWAPPED / SWAPPED TODAY |
| `swap.badge.card.for` | in place of {original} |
| `swap.badge.row` | for {original} |
| `swap.history.for` | in place of {original} |
| `swap.revert.title` | Switch back to {original}? |
| `swap.revert.body` | {original} returns from your next session at week {w}'s weights, from your {max} kg max. Your {substitute} sets stay in its own history. |
| `swap.revert.confirm` | Switch back |
| `swap.blockEnd` | New block. Keep {substitute} in place of {original}? |
| `swap.blockEnd.keep` | Keep {substitute} |
| `swap.blockEnd.revert` | Go back to {original} |
| `swap.gym.preview` | {n} exercises change: {list} |
| `swap.gym.confirm` | Save and swap |

### 8.6 Today
| Key | String |
|---|---|
| `today.context` | {session} · Week {w} of {total} |
| `today.context.beginner` | {session} · Session {n} |
| `today.deload` | Deload week. Lighter weights and fewer sets so your body can catch up. It should feel easy. That's the point. Back to full training next week. |
| `today.test` | Test week. Everything else is light. {plan}. Your next block starts the week after you test. |
| `today.warnHeadsUp` | Heads up: this comes the day after heavy legs. It's fine to run a little slower today. |
| `role.deload` | Deload |
| `card.estimatedMax` | Estimated max |
| `card.estimatedMax.line` | Estimated from your {original}. If set 1 feels much easier or harder than the target, change the weight for the other sets. We'll correct your max from what you log. |
| `card.find` | Find your weight |
| `card.find.rx` | {sets} × {reps} · stop with about {r} reps left in the tank |
| `card.find.line` | Pick a weight you could lift {total} times, and log it. Next session's weight comes from what you log. |
| `card.find.placeholder` | Pick |
| `card.find.after` | Got it. Next time: {sets} × {reps} at {kg} kg, based on today. |
| `card.tank.explain` | Reps left in the tank: how many more clean reps you could have done. 2 in the tank means stop when you could do 2 more. |
| `card.lastTime.first` | First time logging {exercise} in Iron Log. |
| `card.lastTime.ago` | Last time · {relative} |
| `card.units.metres` / `card.units.cal` | Metres / Calories |
| `card.machineTest` | Heaviest clean set of 5-8 reps, with 0-1 reps left in the tank. Machines aren't tested for a single rep. |
| `card.stillToDo` | Still to do this week |
| `beg.before` | 3 × 5 at {kg} kg · +{inc} kg on last time |
| `beg.first` | 3 × 5 · find your starting weight |
| `beg.allDone` | All reps done. Next session: {kg} kg (+{inc} kg). |
| `beg.missed` | Missed a few reps. Next session: same weight, {kg} kg. |
| `beg.missedTwice` | Two sessions at {kg} kg without every rep. Next session drops to {lower} kg so you can build back up. |
| `beg.levelUp` | Progress has slowed on {n} lifts. Ready for Intermediate? You'd train in blocks with a deload week and a test at the end. |
| `beg.levelUp.more` | Tell me more |
| `beg.levelUp.later` | Not yet |
| `copy.workout` | Copy workout |
| `copy.plan` | Copy plan |
| `copy.done` | Copied |
| `copy.fail` | Couldn't copy. Long-press the text below to copy it instead. (Shows the text in a sheet.) |
| `rest.body` | Rest day. Recover, eat, sleep. |
| `rest.next` | Next session: {weekday} · {session} |
| `open.body` | Nothing planned today. Your call: rest, or add your own workout below. |
| `empty.session` | This day's session is empty. |
| `empty.session.reset` | Reset {weekday} to the recommended session |
| `empty.noFit` | No exercise for this slot fits your gym. |
| `empty.noFit.choose` | Choose one |
| `race.after` | Race day was {date}. How did it go? Log your result in the WOD section. Your plan is back to normal training. |

### 8.7 Day notes
| Key | String |
|---|---|
| `notes.title` | Warm-up & rehab |
| `notes.empty` | + Add warm-up or rehab notes for {weekday}s |
| `notes.placeholder` | e.g. 5 min bike, 90/90 hips 2 × 8. Left knee: Spanish squat holds before squats. |
| `notes.counter` | {n} / 1000 |
| `notes.copyTo` | Copy to other days |
| `notes.copyTo.confirm` | Replace notes on {days}? |
| `notes.copyTo.done` | Notes copied to {days}. |
| `notes.copyHeader` | Warm-up & rehab: |

### 8.8 WOD (changed strings)
| Key | String |
|---|---|
| `wod.offline` | You're offline, so the workout can't be broken down right now. Save the text and break it down when you're back online. |
| `wod.offline.save` | Save text |
| `wod.fail` | Couldn't read this workout. Save it as text and add your result below. |
| `wod.raw.saved` | Saved as text. |
| `wod.raw.parse` | Break it down |
| `wod.raw.parse.offline` | Break it down (needs internet) |
| `wod.result` | Your result |

### 8.9 Settings and Data
| Key | String |
|---|---|
| `set.plan.change` | Change in Program |
| `set.profile` | Profile |
| `set.bw.row` | {kg} kg · updated {relative} |
| `set.bw.stale` | Still {kg} kg? |
| `set.goals` | Goals |
| `set.runGoal` | Run goal |
| `set.runGoal.dist` | 5k / 10k / Half / Marathon / Other |
| `set.runGoal.pace` | = {pace}/km |
| `set.runGoal.help` | Your training paces come from your current time. The goal is what you're working toward. |
| `set.race` | Hyrox race |
| `set.race.date` | Race date |
| `set.race.division` | Division |
| `set.race.preview` | Race in {n} weeks. Taper starts {date}. |
| `set.race.clear` | Clear |
| `set.gym` | Your gym |
| `set.gym.row` | {preset} · {n} items |
| `set.data` | Data |
| `set.data.ok` | Saved on this phone · {relative} |
| `set.data.bad` | Not saved: see the message at the top |
| `set.data.download` | Download backup |
| `set.data.restore` | Restore from file |
| `set.data.includes` | Includes your plan, every log, maxes, notes and settings. |
| `set.data.where` | Your data is stored only on this phone. Download a backup before you clear your browser or change phones. |
| `imp.invalid` | This file isn't an Iron Log backup, or it's damaged. Nothing was changed. |
| `imp.newer` | This backup is from a newer version of Iron Log. Update the app, then try again. Nothing was changed. |
| `imp.title` | Restore this backup? |
| `imp.col.file` / `imp.col.phone` | In the file / On this phone now |
| `imp.rows` | Saved / Program / Logged sessions / PRs / Journal notes / Maxes |
| `imp.body` | This replaces everything on this phone with the file. We'll back up your current data first, so you can undo this from Automatic backups. |
| `imp.unsaved` | You have unsaved sets on Today. They'll be lost. |
| `imp.confirm` | Replace my data |
| `imp.done` | Backup restored. {n} sessions loaded. |
| `bak.title` | Automatic backups |
| `bak.help` | One a day, kept for 7 days. |
| `bak.row` | {when} · {n} sessions · {position} |
| `bak.safety` | Before {reason} · {date} (reason: upgrade / import / restore / repair) |
| `set.data.repaired` | Fixed {n} damaged saved values when the app opened. A backup of the originals was saved first. |
| `bak.restore` | Restore |
| `bak.empty` | No backups yet. The first one is made today. |
| `set.units` | Units |
| `set.units.row` | Weight · kg |
| `set.units.help` | Iron Log uses kilograms only. |
| `set.about` | Made for training with mates. |

### 8.10 Lifts and Log (changed strings)
| Key | String |
|---|---|
| `lifts.title` | Your maxes |
| `lifts.help` | Tap the pencil to set or correct a max. Beating one on Today updates it automatically. |
| `lifts.inPlan` | In your plan |
| `lifts.other` | Other lifts |
| `lifts.src.tested` | Tested {date} |
| `lifts.src.sets` | From your sets |
| `lifts.src.ratio` | about {kg} kg · estimated from {original} |
| `lifts.src.provisional` | Settling in: {n} more session to confirm. |
| `lifts.none` | No max yet |
| `lifts.add` | Add a max |
| `lifts.goal` | Goal: {distance} in {time} |
| `prs.empty` | No PRs yet. Beat a previous best on Today to set one. |
| `log.history.empty` | Nothing logged yet. Log a set on Today and it shows up here. |
| `log.history.noMatch` | No matches for that search. |
| `log.untitled` | Untitled workout |
| `log.journal.empty` | No notes yet. Jot down how a session felt, a niggle, or a PR. |
| `log.journal.edit` / `log.journal.delete` | Edit / Delete |
| `log.journal.deleted` | Note deleted. |

---

## 9. Accessibility and ergonomics

### 9.1 Tap targets (44 × 44 CSS px minimum)

Visual size may stay smaller. The hit area is enlarged with padding or a `::before` inset. Current offenders to fix:

| Element | Now | Change |
|---|---|---|
| `.settick` | 22 px box | Keep the 24 px visual; make the whole first grid column a 44 px label hit area |
| `.pill` (day pills, week pills, filters) | About 28 px tall | 36 px visual, 44 px hit area |
| `.linkbtn` ("change week", "Save raw text", "Cancel") | About 20 px | `min-height: 44px; padding: 12px` |
| `.edit-lift-btn` (pencil, 13 px icon, `padding: 0`) | About 13 px | 44 × 44 button, icon centred |
| `.hist-del-btn` (trash in history) | About 13 px | 44 × 44, and delete gets Undo instead of no feedback |
| Tab bar labels | 9 px | 11 px; the button is already tall enough |
| `.btn` | About 36 px | `min-height: 44px` |

**Spacing.** Keep at least 8 px between destructive and primary buttons. The current 46 px trash next to Update is fine.

### 9.2 One-thumb reach
- **Primary actions at the bottom.** These include **Log sets**, the sheet actions, the move bar's **Cancel**, onboarding **Next** and **Copy workout**.
- **Top-of-screen controls are rare actions.** Day pills qualify: Today opens on today.
- **Bottom sheets, not centred dialogs.** Every choice list and confirmation is a bottom sheet.
- **Move mode targets** are full-width rows, so any part of a row is a target.
- **No swipe-only actions.** Every gesture has a visible button: sheets close with **X** as well as by dragging down.

### 9.3 Contrast (dark theme, WCAG AA)

The ratios were measured for this spec.

| Pair | Ratio | Verdict / change |
|---|---|---|
| `#F2F0EA` text on `#1C1E22` card | 14.65 | OK |
| `#8B8F96` muted on `#1C1E22` card | 5.14 | OK |
| `#8B8F96` muted on `#26292E` sub-card/input | **4.49** | Fails by a hair. Use `--muted-2 #9AA0A8` (5.54) inside sub-cards and inputs |
| `#6b7280` placeholder on `#26292E` | **3.02** | Fails. Use `#9AA0A8` for placeholders |
| `#E4572E` accent text on `#1C1E22` | 4.53 | OK for text |
| `#E4572E` accent text on `#26292E` / `#23262B` | **3.96 / 4.12** | Fails for small text. Use `--accent-text #F07A52` (5.29 / 5.50) for accent-coloured small text inside sub-cards and section bodies |
| `#121316` on `#E4572E` (primary button) | 5.04 | OK. Never use white on accent (3.23) |
| `#7FB069` good on `#1C1E22` | 6.61 | OK |
| `#5c6067` trash icon on `#1C1E22` | **2.64** | Fails 3:1 for icons. Use `#8B8F96` |
| `#4A4E56` tick-box border on `#26292E` | **1.75** | Fails 3:1 for UI boundaries. Use `#6E737B` (3.06) |
| New `--warn #E9B949` on `#1C1E22` | 9.14 | Amber warnings and estimate badges |
| New `--info #8FB8E8` on `#1C1E22` | 8.10 | Deload and information notes |

**Never colour alone.** Blocked targets carry a lock icon and the word "Can't". Warnings carry **!** and text. Swapped exercises carry an icon and the word "SWAPPED". Tests carry "Test".

### 9.4 No hover, ever
- **All information is visible or one tap away.** No `title` tooltips carry meaning; the current history trash's `title="Delete"` becomes `aria-label`.
- **Blocked targets explain themselves** inline, not on hover (§3.3).

### 9.5 Inputs
- **Font size.** Every input and textarea uses `font-size: 16px` or more. Below 16 px, iOS Safari zooms the page on focus; the current inputs are 14 px.
- **Keyboards.** Numbers use `inputmode="decimal"` (weights) and `inputmode="numeric"` (reps). Times use `inputmode="numeric"` with a `:` inserted automatically after 2 digits.
- **Range caps.** Every numeric field has the range caps from §8.1, which fixes the REVIEW.md bug "99999999999 kg becomes the 1RM".

### 9.6 Screen readers and motion
- **Day rows in move mode** are `<button>`s with full labels: "Tuesday, Upper A. Can't go here: two heavy leg days in a row." Blocked rows use `aria-disabled`.
- **Live regions.** Snackbars and toasts use `role="status"`. The save-failure banner uses `role="alert"`.
- **Sheets.** Sheets trap focus, return focus to their trigger on close, and are labelled by their title.
- **Reduced motion.** With `prefers-reduced-motion`, sheets and the chevron rotation appear without animation.
- **Collapsed sections** expose `aria-expanded`.

### 9.7 Gym conditions
- **Glanceable numbers.** Set numbers, weights and the current week are large (Oswald, 16-24 px) and tabular.
- **Undo instead of confirm** for routine destructive taps: deleting a log, a journal entry or a WOD. Explicit confirmation is kept for replacing data (import, restore) and resetting the layout.
- **Keep typed values.** No re-render may discard typed values (REVIEW.md). This includes logging another card, toggling a section, copying, swapping and moving.

---

## 10. Edge cases

| Case | Behaviour | Copy |
|---|---|---|
| **Rearranging during a test week** | **This week only.** Moves apply to this week only, and the normal layout returns next week (§3.3). **Rules.** Test rules are added: no heavy legs the day before a lower-body test, and none of the `lowBackFatigue`/`gripHeavy` work the day before a deadlift test. **Tests stay in the week.** A test can't leave the week. **Logged tests** can't be moved (the row says "Done"). | `move.bar.test`, `move.testWeekOnly`, `rule.example.beforeTest.short` |
| **A test that never happens** | **Next block.** At week rollover with a test not logged, the next block starts from the unchanged max. **Today card:** "Your {lift} test didn't happen, so your max stays at {kg} kg. Log a heavy set any time and we'll update it." No PR and no `testedWeek` are written (library §6). **Overdue test.** The existing "test week overdue" path remains for programs that allow late tests. | as quoted |
| **Swapping mid-block** | **The substitute joins at the current week.** It gets week {w}'s prescription. **Load source.** It loads from its own max, a ratio estimate (with the "Estimated max" chip), or a first "find your weight" session (§4.4). **The original's progression pauses.** If the user switches back mid-block, the original resumes at the current week from its own max. **The test at block end** tests the substitute (Decided). **A machine substitute** in a block-scope swap follows the block's "reps left in the tank" targets for the week instead of percentages. | `swap.scope.block.desc`, `card.estimatedMax.line` |
| **Swapping on test day** | The scope control becomes **Test {substitute} instead** (or **with a heavy set** for machines) · **Postpone the test** (Decided). | `swap.test.*` |
| **Reducing days per week mid-block** | **Unchanged.** Block week, maxes and logs. **Re-spread.** The engine re-spreads sessions and keeps the main lifts. The preview names dropped and merged work. **Layout.** The custom layout resets. **Timing.** If sessions are already logged this week, the default is **From next Monday**. **History.** Sessions on days that disappear keep their logs in history. **Test week.** If the change lands in a test week, tests are placed first and anything that won't fit becomes "Still to do this week". | `change.days.*` |
| **Increasing days per week to above the level's maximum** | Not offered. The days sheet shows only valid counts and the one-line reason, the same as onboarding. | `onb.days.unavailable` |
| **An empty program day** | Four kinds of empty day: **(1) An open day** in the program (Hybrid Sunday): "Nothing planned today. Your call: rest, or add your own workout below." The WOD section opens by default. **(2) A rest day:** "Rest day. Recover, eat, sleep." plus "Next session: {weekday} · {session}". The WOD section is collapsed but available. **(3) A training day left with no exercises** (a data or generator bug, or every exercise removed by a gym change with no substitute): "This day's session is empty." with **Reset {weekday} to the recommended session**. **(4) A slot with no fitting exercise:** a placeholder card "No exercise for this slot fits your gym." with **Choose one**, which opens the swap sheet with **Show all** on. | `open.body`, `rest.*`, `empty.*` |
| **Offline WOD parse** | **Before sending.** Check `navigator.onLine`. If offline, skip the request and show `wod.offline` with **Save text** (primary) and **Try again**. **A failed request** (network error, timeout after 20 s, or server error) shows `wod.fail`, never a raw JS or server error (REVIEW.md). **Saved text.** A raw-text WOD saves to the day it was started on: the draft is keyed by day (REVIEW.md bug). It shows **Break it down**, disabled offline with the label "Break it down (needs internet)", and it **can take a result** (REVIEW.md bug). **Online again.** When the connection returns, nothing auto-parses. The user taps **Break it down**. | `wod.*` |
| **WOD with no title** | Displayed and searchable as "Untitled workout" (REVIEW.md crash). | `log.untitled` |
| **A Hyrox race date in the past or very close** | **In the past.** The date is cleared the day after the race, and Today shows the post-race card. **Under 2 weeks away when set.** The engine starts the taper immediately. The preview says "Your race is in {n} days, so your plan switches straight to a taper." | `race.after` |
| **Changing the gym so the current swap is no longer possible** | The save preview lists the affected swaps and their automatic replacements (§7.4). | `swap.gym.preview` |
| **Switching level when maxes are missing** | Moving to a block level with missing maxes uses estimates from logged sets. Where there are no logs, the first session for that lift is a "find your weight" session. | `change.levelUpFromBeginner.body` |
| **Import during an unlogged session** | The import sheet warns that typed sets will be lost (§7.5). | `imp.unsaved` |
| **Two tabs open** | The "Another tab" banner appears; the last write still wins until sync exists. | `save.otherTab` |
| **Left open past midnight** | The "New day" banner appears, and the app auto-switches if the user hasn't picked a day in the last 30 min. | `day.changed` |
| **Week boundary** | All copy says "new week starts Monday". The engine fixes the 23:00 vs 00:00 mismatch (REVIEW.md). The UI never shows the hour. | n/a |
| **Corrupt values** | Never render "NaN", "undefined" or "Invalid Date". The UI shows "-" for an unknown number and "No date" for an unknown date. | n/a |

---

## 11. What the UI needs from the engine (hand-off)

These are interface needs, not implementations. The engine spec (`docs/spec/engine.md`) should define them.

1. **Stable session ids that don't contain the weekday.** `exerciseId` is currently `program:Monday:slot`, which breaks when a session moves. Logs, ticks and "logged this week" must follow the session, not the weekday. Migration has to map old weekday-based ids to session ids.
2. **`validDayCounts(program, level)`** → `{ options: [{ n, description, recommended }], unavailable: [{ n, reason }] }`.
3. **`suggestLevel(profile, maxes)`** → `{ level, reason }`, with the reason in plain words.
4. **`blockShape(level, weeks, raceDate?)`** → `[{ week, kind: "build" | "deload" | "test" | "taper" }]`, plus a one-sentence description, and the valid lengths for the level.
5. **`arrange(program, level, weekdays)`** → a layout, and **`checkLayout(layout, { testWeek })`** → issues `[{ level: "block" | "warn", ruleId, days, short, long }]`, with role exemptions applied.
6. **`previewPlanChange(change)`** → `{ lines: [...], effectiveOptions: [...], resetsLayout }` for every row in §3.5.
7. **`swapCandidates(slot, { level, gym, focus, scope })`** → ordered rows `{ id, name, reason, badges, estimate: { kind: "ownMax" | "ratio" | "bodyweight" | "find", value, fromId }, patternDiffers, hidden: { reason } | null }`, plus program-rule notices `{ severity: "warn" | "note", text }`.
8. **`nextLoad(exercise, lastLogs)`** for Beginner → `{ weight, delta, outcome: "up" | "same" | "down" }`.
9. **`dayFatigueChips(session)`** → up to two tag keys.
10. **Per-exercise unit options** (reps / m / s / cal) and the default unit.

---

## 12. Questions for the owner

1. **Old "CrossFit / Hyrox" users.** The old plan is strength-only with pasted class WODs, so it maps most faithfully to **CrossFit: class supplement**. Is that right, or should those users default to full CrossFit programming (the new default for new users)?
2. **Day notes.** Should notes be per weekday and shared across programs (recommended, because rehab follows the person), or kept separately for each program?
3. **Swaps at block end.** Ask "Keep {substitute}?" with Keep as the default (recommended), or carry swaps over silently?
4. **Import.** Replace-only for now (recommended), or do you want "merge into my data" before sync exists?
5. **Copy before logging.** Should the button copy the planned session when nothing is logged ("Copy plan", recommended), or stay disabled as now?
6. **Powerlifting squat.** The app's powerlifting program peaks the front squat; a meet uses the back squat. Which one gets the "competition lift" warning?
7. **A fifth tab.** Is a Settings tab acceptable to you, or would you rather have a gear icon in the header? This spec recommends the tab (§1).
8. **Two heavy leg days in a row: block or warn?** `docs/PLAN.md` says "blocked". The Hybrid research (R5) says "warn" and keeps blocking for same-day doubles. The UI supports both; the engine needs one answer.
