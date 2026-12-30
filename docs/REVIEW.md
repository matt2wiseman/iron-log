# Iron Log review (2026-12-30, commit f952c2a)

A second full review: code read line by line, 260 tests, simulated blocks for every program, and headless-browser runs at 320 and 390 px. Everything listed as fixed has a test in `test/gen/review-dec30.test.js` or `test/gen/intro-course.test.js`, or was checked in the browser.

## Fixed
- **Accessory weights went up too early.** One of three sets at the top of the range was enough. Now every planned set has to get there.
- **Lifts you can't do.** Changing program with a limited gym planned lifts that need missing equipment. Gym swaps are now made with the program, and undone when the gym gets better.
- **Bodyweight-only gyms.** Push-ups and air squats in place of a barbell lift said "find your weight", and Deadlift stayed in with nothing to replace it. They now ask for as many good reps as you can, and Deadlift has dumbbell and band stand-ins.
- **Wrong cue on a swap.** A swapped lift or accessory kept words written for the original ("dead hang to chin over bar" on a lat pulldown).
- **Training days lost.** A new program ignored the weekdays you already train on.
- **"Next time" cue after a light or test week** measured from the light sets and showed jumps such as +20 kg.
- **Reps after a weight increase** were prefilled with last time's top reps.
- **Another program's logs** counted as misses in the beginner progression.
- **A made-up 10k goal.** 45:00 was shown as your own goal and used for beginners. Assumed goals now depend on level and say they are assumed.
- **WOD delete** had no undo and no label for screen readers.
- **Lighter bars and slower runs.** Loads were floored at 20 kg even with a lighter bar logged, and runs slower than 15:00/km were refused (now 20:00/km).
- **Day bar.** From Friday to Sunday, today's button sat off the right edge.
- **Plan change waiting for Monday.** The Program tab showed the new settings over the old week without saying so.
- **Setup** kept a day count the newly picked program doesn't offer.
- **Backup summary** said "Week n of m" for beginners, who have no such weeks.

## Known and left
- Everything is stored on one phone. Backups are files you download yourself.
- Gym swaps cover lifts and accessories. Conditioning that needs a missing machine has to be swapped by hand.
- Beginner Strength drops to 1.25 kg steps on bench and press after a first miss, which needs small plates.
- The public WOD parser depends on the Vercel firewall rule for its rate limit; that rule can't be checked from here.

---

# Iron Log review (2026-12-02, commit 0392acf)

The review comes from reading the code line by line and from a headless-browser run at 390×844. The browser scripts are not committed.

## Risks
- **Data.** All history is stored only in one browser's localStorage. There is no export or backup, and `saveKey` swallows errors such as a full quota (index.html:661). With two tabs open, the last one to write wins.
- **API.** `/api/parse-wod` has no auth, no rate limit and no input size cap, so anyone with the URL spends the Anthropic credits. It also leaks the upstream error body and does not validate the model's output.
- **New users.** `DEFAULT_ONE_RMS` (bench 100, deadlift 140, OHP 60) drives prescriptions before any max is entered. Staggered seeding starts deadlift at week 5/6 on day one. A test with no max says "aim for 2.5kg" (line 1116).

## Crashes
- **Untitled history entry.** A customWod with no title makes `renderLogResults` throw (line 2330). The throw happens inside `render()` before the tab handlers are wired, so the whole tab bar dies until reload and the entry can't be deleted.
- **Blank screen on load.** `init` has no guard, so wrongly typed stored JSON (`prs` = null or {}, `logs` = {} or [null], `blockWeeks` = "abc") leaves an empty page.

## Data loss and corruption
- **Quotes break saved text.** `esc()` doesn't escape `"`, but it is used inside `value="..."` attributes. A result like `24"` box gets truncated on re-render, and Update then saves the truncated text. `numInput` doesn't escape at all.
- **Accessory max lost on edit.** Editing an accessory log reverts its estimated-max PR and never re-applies it (lines 1457 and 1471).
- **Typed values wiped.** Any `renderMain` call wipes unlogged values typed into other cards: logging another card, toggling a section, or the Copy button's re-render after 1.6s.
- **WOD saved to the wrong day.** The WOD draft is not keyed by day. A parse started on Monday saves to whichever day is selected when it finishes.
- **Duplicate history.** A WOD edited after "Save to History" is added again as a duplicate.

## Wrong numbers
- **Week boundary mismatch.** Logs, ticks and WODs roll over at Sunday 23:00 (`weekBoundary`); cycles roll over at Sunday 00:00 (`startOfWeekSunday`). All of Sunday, next week's sessions show last week's logs, and Update overwrites them.
- **Set ticks ignored.** Ticks are not used at log time: logging with 2 of 4 sets ticked records 4 sets with `hitTarget:true`, which feeds load progression.
- **Block length only rescales the active program.** The other programs can then show "test week overdue".
- **Run stages don't scale.** `distributeWeeks` can't fit 5 run stages into 4 working weeks, so the last stage never appears on 5-week blocks. Longer blocks repeat the early stages instead of the peak.
- **No input caps.** For example, 99999999999 kg becomes the 1RM.
- **NaN and undefined in the UI.** Corrupt fields render as "NaN:NaN/km", "Week NaN/6", "undefined x undefined" and "Invalid Date".

## Programming (research agents are verifying)
- "Powerlifting" uses front squat, not back squat, and tests four true 1RMs every 5-6 weeks.
- Blocks have no mid-block deload; a 10-week block has 9 straight loading weeks.
- Inverse-Epley loading is about 3% light at 1-2 reps compared with RPE tables.

## UX
- Raw JS errors are shown in the WOD parse UI.
- A raw-text WOD can never be given a result.
- The pencil needs a double tap.
- Clearing the 10k time is ignored.
- An empty Log does nothing silently, and a blank weight is saved as 0.
- Long text overflows horizontally.
- Journal entries can't be edited or deleted.
- If the app is left open past midnight, it stays on the previous day.
- The header says "Hyrox" for every program.
- The 10k goal is hardcoded.
- The weighted pull-up history doesn't carry across programs.

## Works
- Every tab, program and block length renders with no console errors.
- Test logging, cycle restart and delete-restore all work.
- Double-taps don't duplicate entries.
- Legacy migration works.
- Production is at HEAD with 0 runtime errors in the last 7 days.
