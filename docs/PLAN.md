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
- [ ] Phase 1 research (running)
- [ ] Phase 2 foundation
- [ ] Phase 3 UX spec
- [ ] Phase 4 engine spec
- [ ] Phase 5 build
- [ ] Phase 6 QA
- [ ] Phase 7 API hardening
