# Iron Log rebuild plan

Branch: `claude/practical-lovelace-aj74tz`. `main` stays live on Vercel until this branch is merged.

## Decisions (from the owner, 2026-12-02)
- Users: the owner and their mates now, public later. Build so cloud sync and logins can be added later; no backend yet.
- Data: JSON export/import plus automatic local backups now. The storage layer is abstracted so a sync backend can be dropped in later.
- Code: plain ES modules with no build step, `node --test` unit tests, and Vercel preview deploys from this branch.
- Existing localStorage data (`ironlog:*`) must migrate with nothing reset.
- CrossFit: full programming (with metcons) by default. "Class supplement" (strength and skill alongside class WODs) is an option.
- Hyrox: Open division by default (any division selectable), with an optional race date that adds a taper.
- Levels: 4 tiers. The user picks their tier and the app suggests one from bodyweight, sex and maxes. A tier changes the progression model, not just the volume.
- Days per week: 2-7, with a min and max per program and per tier.
- Rearranging days: sessions carry fatigue tags. Bad adjacency is blocked or warned (e.g. two heavy lower days in a row is blocked), not governed by a blunt "no back-to-back legs" rule.
- Substitutions: every exercise can be swapped. A swap applies everywhere in the program, with a per-day override. Each exercise keeps its own max. Machine, DB and cable work is loaded by RIR, not %1RM.
- Blocks are 4-12 weeks long, with deloads inside longer blocks.
- Programs: CrossFit, Hyrox, Powerlifting, Hybrid (strength + running), Strength + Hypertrophy.
- Per-day free-text notes for warm-up and rehab/prehab are included in the copied text.
- "Copy for WHOOP" becomes a plain-text "Copy workout".
- Units: kg only.

## Owner instruction (2026-12-04)
- "Merge when ready and you have permission to change anything. Just make me a doc at the end with all changes and assumptions made." Ready = audit fixes done, full end-to-end QA clean, one live WOD-parse test on a preview. Then merge to `main`, check the production deploy, and write the changes-and-assumptions doc.

## Defaults chosen during research (owner can override)
- Powerlifting's squat slot is the back squat. Front squat is available as a swap.
- Onboarding asks for bodyweight and sex. Both feed the tier suggestion and default loads, and the user can pick a load set directly instead.
- Hyrox onboarding asks for division and sex (default Open) and an optional goal time. There is one race date at a time. Doubles and relay use the same training with the division's loads.
- Existing users of the old `crossfit` program migrate to `crossfitClass`, which is like-for-like. The new full `crossfit` program is opt-in for them; it is the default for new users.
- When a tier has double sessions, the Today tab shows them as AM and PM sections.
- Erg and bike work can be logged in calories.
- Hybrid has separate strength and running tiers, because a strong lifter who is new to running is common. Run goals can be 5k, 10k or half marathon, editable. Paces come from the VDOT formula, not fixed offsets. Time trials must be 3-21.1 km.
- Rearranging days blocks on hard rules and warns on soft ones, per the research adjacency tables.
- Per-block emphasis (strength / run / balanced) is deferred. Cross-training is logged through the WOD/open-day section for now.
- Exercise and session IDs must NOT include the weekday. Rearranging days must not orphan history, so a migration rewrites the old `program:Day:slot` IDs.

## Phases
1. **Research** (4 agents) → `docs/research/`: strength-hypertrophy, crossfit-hyrox, hybrid-running, exercise-library (.md + .json).
2. **Foundation** (1 coding agent): split into modules, add the storage layer (validation, repair, export/import, backups), add tests, and fix the bugs that don't depend on the engine (see REVIEW.md). Behaviour stays the same apart from those fixes.
3. **UX spec** (1 design agent) → `docs/spec/ux.md` plus an HTML mock of the key screens.
4. **Engine spec** (1 calculation agent, after phase 1) → `docs/spec/engine.md`: a single program-generator spec with test vectors.
5. **Build** (after phases 2-4), with separate file ownership: an engine agent (generator + tests) and a UI agent (screens per the UX spec).
6. **QA**: browser harness across every program × tier × day count, plus migration of a copy of real-shaped data.
7. **API hardening**: auth/abuse limits, size cap, structured output, model choice.

## Status
- [x] Review (see docs/REVIEW.md)
- [x] Phase 1 research: all 4 docs are in `docs/research/`
- [x] Phase 2 foundation: modules, store, backups, 15 bug fixes, 60 tests (d34e26e)
- [x] Phase 3 UX spec: `docs/spec/ux.md`, `ux-mock.html`
- [x] Phase 4 engine spec: `docs/spec/engine.md` (D1-D40), `program-data/`, validator clean, `engine-vectors.json`
- [ ] Phase 5 build: 5a engine `js/gen/` done (125 tests, all vectors); 5b Settings/day notes/copy done; 5c-A integration done (storage schema 2 under `ironlog:v2:*` + one-time upgrade with backup first and old keys untouched; Today, Lifts, Program read-only from `js/gen`; old engine and golden tests removed); 5c-B1 Program tab done (36f7f78: day editor, preview-first plan changes, program pause/resume, classic offer; 160 tests; 101 seeds x 2 widths clean); 5c-B2 swap sheet, onboarding/upgrade and profile settings done (b644a5f); fix-up pass running (swap conditioning/run/Hyrox stations, swap scope, postponed test, suggestLevel, gear ids, day-count text, block-length guidance, beginner card); programming audit done (`docs/qa/programming-audit.md`, 462 combinations: 7 safety, 9 progression, 7 missing, 6 cosmetic findings); audit fixes running
- [ ] Phase 6 QA: audit fixes done (3899190, 233 tests, 462-block sweep re-run); release QA running → `docs/qa/release-qa.md`
- [x] Phase 7 API hardening: claude-haiku-5-5, structured outputs, 20s timeout, vercel.json maxDuration 30; live preview test 2026-12-04: real WOD parsed in 2.2 s (200), wrong origin 403, 4100 chars 413

## Departures from the spec found during the build (to settle in QA)
- Beginners get a block card and max tests from the engine, but the UX spec says they get neither. For now the card shows at every level.
- A level change can apply "from the next block" (the UX default) or "from next Monday" (the engine default). The sheet offers both. Risk: if a test is never logged, the old block stays overdue and the new level's block never starts.
- CrossFit Mode (full or class) is a switch between programs, so each mode keeps its own block position. The spec says Mode keeps the position.
- Every level allows 4-12 week blocks. There is no per-level range.
- Switching program has no guided level → days → which-days setup; the user changes those rows right after.
- Logs from before the upgrade, made in the week of the upgrade, still match by weekday only.
