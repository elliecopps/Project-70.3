# Milestones and acceptance criteria

## M0 — documented foundation
Read product docs. Scaffold Expo Router TS app with coherent five-tab UI, labeled fake demo data and .env.example. Add lint/typecheck/tests and setup docs. Test layout on narrow mobile screens. A PR allows review.

## M1 — useful personal app
Athlete onboarding and profile; auth; RLS tables; persistent calendar planned/completed sessions; workout cards with easy-to-understand swim/bike/lift detail; editable/reversible rescheduling; manual activity entry and actual-vs-plan totals. Must work for two isolated test accounts.

## M2 — coaching memory
Four topic-specific conversations with shared structured athlete context, coach responses via server-side OpenAI API, lightweight tool/output schemas for analysis, user-confirmed plan proposals, adaptive weekly review questionnaire, version history. Verify no cross-athlete leakage and no made-up workout metrics.

## M3 — nutrition
Paste and image-upload menus, dietary preferences, at-home inventory and expiration, restaurant/travel plans, practical fueling around workouts, approximate meal logs and shopping suggestions optimized for low waste / 14+day storage. Verify suggested foods against safety/storage constraints.

## M4 — connected activities
Strava OAuth with verified policy and scopes, scheduled/import-on-demand activity sync, dedup, laps/splits where supported; manual FIT/TCX/GPX; performance metrics and selective missing-data questions. Clear sync status and errors.

## M5 — motivation & foresight
Race countdown, phase progress, discipline trends, virtual cumulative challenges with maps/graphics, personal bests, realistic model-driven prediction ranges, confidence, assumptions, calibration with actual benchmarks; no fabricated achievements.

## M6 — automation & invites
Opt-in scheduled notifications after workouts, adaptive Saturday assessment and Sunday proposal, invited athletes, privacy controls and deployment guides; TestFlight/production preparation after privacy/security verification.

## Development quality
Incremental PRs; no generic placeholder controls that claim to save when they do not; docs and test suite updated. Build M0 now; avoid third-party accounts beyond GitHub until necessary.
