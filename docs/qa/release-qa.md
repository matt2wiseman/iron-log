# Release QA (2026-12-04)

Branch `claude/practical-lovelace-aj74tz`. Headless Chromium with a fake clock at 390×844 and 320 wide. On every checked view:
- zero console errors;
- no NaN, undefined, Invalid Date or [object Object];
- no horizontal scroll.

Stored logs are compared after every step. They may change only through the user's own log, edit or delete. The browser scripts are not committed.

**Verdict: ship.** All ten jobs ran. Every bug found is fixed, with a regression test where the logic is pure. The items left are low risk and listed below.

## What was tested

| Job | What | Checked views |
|---|---|---|
| 1. Fresh install, a full block per program | Six users lived day by day through 9 to 12 weeks, with misses and partial days, tests and the next block: CrossFit, Powerlifting elite 7 days, Strength, CF Class beginner (320 wide), Hybrid advanced 7 days, Hyrox advanced with a race. Reruns after the fixes: Powerlifting at 320, and CrossFit, Strength, Hybrid and Hyrox after the last logging fix (#11). | 1,721 |
| 2. Upgrade user | v1 fixture to v2, at 390 and 320: maxes, logs, WODs, ticks, setup card, Lifts. | 104 |
| 3. Swaps across time | Lift and Hyrox station swaps (program, today and session scopes; test substitute and postpone; change and revert), checked across weeks. | 47 |
| 4. Day editor and plan changes | Moving logged and ticked days, days per week mid-block, program change and back. | 50 |
| 5. Data | Export and import, v1 import, IndexedDB auto, safety and before-upgrade backups and restore, the quota banner, two tabs. | 22 + two-tab scenario |
| 6. Time edges | Sydney, London and Brisbane: Sunday 23:00 with the app open, midnight, DST days hour by hour, a week off, 5 weeks away. | 87 |
| 7. WOD parse UI, API mocked | 200, 413, 422, 504, a 500 HTML page, network failure, a slow reply while switching day, Save to History then edit. | 27 |
| 8. REVIEW.md | 20 browser checks at 390 and 320, all pass. Data, API, week boundary and WOD items were covered in jobs 5 to 7 and by unit tests. | 40 checks |
| 9. Accessibility | Every screen and sheet at 390 and 320: hit areas probed with real taps, input labels, focus after 8 re-render actions, reduced motion. | about 40 screens |
| 10. CrossFit/hybrid RIR ladder | Engine sweep plus unit tests. | n/a |
| Post-race (found during job 9) | Hyrox race to the day after, at 390 and 320. | 32 |

`npm test`: 245 pass. This QA added 12 regression tests.

## Bugs found and fixed

| # | Bug | Commit |
|---|---|---|
| 1 | CrossFit, Hybrid and Hyrox: week 2 of a long block repeated week 1's effort (RIR). Now uses a linear ladder. | 4ce86f0 |
| 2 | CF Class: lifts with only medium parts never got a check-in. A beginner's LP stalled while another lift was testing. | 734664c |
| 3 | A beginner's rep-max check-in could be set below their current LP weight (it used a stale max). AMRAP check-in reps were prefilled with 1. | d06fd24 |
| 4 | History showed only the newest 60 entries, with no way to see older ones. | d8ff306 |
| 5 | Lifts said "No max yet" while Today was already training from an estimate. | a95af1b |
| 6 | With two tabs open, the last tab to save wiped the other's logs. Each tab now takes the other's saves. | 754774c |
| 7 | After reverting a swap, Last time still showed the substitute. Metres and seconds were missing from history lines. | 202e8ae |
| 8 | A blank weight was saved as 0 kg (REVIEW). | a70c2d9 |
| 9 | The WOD parser had no rate limit (REVIEW API). It now allows 20 per 10 minutes per IP. | 74f0ff9 |
| 10 | Accessibility (ux §9). Fixed: tap targets under 44 px; inputs without labels; focus dropped to the page after Log and after adding a journal note; the set tick still animated with reduced motion; low-contrast placeholders, icons and tick borders. | ce25b77 |
| 11 | **A session planned twice in one week showed the first one's log.** This hit Hybrid advanced and elite easy runs, Hyrox elite easy work, and every Hyrox race week. Logging Tuesday's easy run marked Friday's as done, so Friday could not be logged and Update would overwrite Tuesday. In race week, logging Monday marked race day as done. | 99f7151 |
| 12 | After a Hyrox race there was no post-race card, and Settings said "Race in 0 weeks". Today now shows the ux §7.3 card, and Got it clears the date. | 7155437 |
| 13 | The race-week banner still said "then race. Good luck." after race day. | 120ded9 |

## Not fixed

- **Rate limit is per warm instance.** A cold start resets it. The durable fix is a Vercel firewall rate-limit rule on `/api/parse-wod`, which is a dashboard setting, not code.
- **Origin check.** Non-browser clients can fake a localhost Origin. The size cap and rate limit bound the cost.
- **Day change while the app sits open.** Sunday 23:00 and midnight apply on focus, on visibility, or on the next tap, not on a timer. This is by design, and every action rolls over first.
- **Race-week Last time.** Race-week days share one slot, so a race-week card's Last time can show another race-week day's session. Cosmetic only.
- **Days sheet at 320 px.** Seven weekday pills can't each be 44 px wide in one row (about 41 px each). Their hit areas tile edge to edge.
- **No "welcome back" card after 2+ missed weeks.** The plan simply carries on. engine.md k.1 marks this as a guess.

## Assumptions

- Hyrox uses the same linear RIR ladder as CrossFit and Hybrid.
- When a CF Class lift has no test part, its fallback check-in is the lift's first part.
- A beginner rep-max check-in is at least the LP weight plus one increment.
- AMRAP check-in reps start blank.
- A blank weight is an error ("type 0 if there was none"). Added-load lifts (weighted pull-up) treat a blank as bodyweight.
- Two tabs: a tab whose save is failing doesn't take the other tab's data. That tab's banner still offers its own download. While the user is typing, the sync doesn't re-render.
- The rate limit is 20 parses per 10 minutes per IP.
- Changing days per week "this week" keeps logged sessions in history (spec).
- The race date is cleared when the user taps Got it, not silently. The engine already ignores a past race date, so the plan is the same either way (tested).
- If a session planned twice in one week was logged and then moved, its log goes to the nearest planned day without its own log.
- After Log, Update or Delete, focus moves to that card's main button.
