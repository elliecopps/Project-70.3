# Milestones and acceptance criteria

See the [adaptive coaching and fueling plan](ADAPTIVE_COACHING.md) for the proposed M2–M6 delivery order, evidence limits and pilot criteria.

## M0 — documented foundation
Read product docs. Scaffold Expo Router TS app with coherent five-tab UI, labeled fake demo data and .env.example. Add lint/typecheck/tests and setup docs. Test layout on narrow mobile screens. A PR allows review.

## M1 — useful personal app
Athlete onboarding and profile; auth; RLS tables; persistent calendar planned/completed sessions; workout cards with easy-to-understand swim/bike/lift detail; editable/reversible rescheduling; manual activity entry and actual-vs-plan totals. Must work for two isolated test accounts.

## M2 — coaching memory and personalized plan authoring
Four topic-specific conversations with shared structured athlete context and coach responses via a server-side OpenAI API. Use validated output schemas and deterministic services for calculations. Build and evolve a user's training plan from their stated goals, experience and current baseline, available training time, travel, equipment and facility access, preferences, and athlete-reported recovery or injury constraints. A user may start from their own imported plan or ask the coach to help create one; plan generation must not depend on re-importing a new JSON plan each week.

The [athlete-owned planning baseline](implementation/planning-baseline.md) supports guided setup and existing-plan entry. The [planning review](implementation/initial-plan-review.md) shows the saved inputs and the selected plan's current and next weeks. This provides the starting context for reviewed pace targets, initial generation and ongoing weekly adaptation.

Weekly reviews compare planned sessions with recorded activities and the athlete's feedback, then propose the next appropriate changes to the existing plan. Keep the active phase, progression, current baseline and full plan history: a review or adjustment must continue from the athlete's current training state, not silently restart them at week one or replace their plan with a generic beginner plan. Show a concise explanation of proposed changes and their inputs; ask the athlete when important information is missing instead of inventing it. The athlete reviews and explicitly approves, edits or rejects every proposal that changes a plan or calendar. Verify multiuser isolation, continuity across plan versions, and that no workout metrics are fabricated.

## M3 — nutrition
Paste and image-upload menus, dietary preferences, at-home inventory and expiration, restaurant/travel plans, practical fueling around workouts, approximate meal logs and shopping suggestions optimized for low waste / 14+day storage. Verify suggested foods against safety/storage constraints.

## M4 — connected activities
Strava OAuth with verified policy and scopes, scheduled/import-on-demand activity sync, dedup, laps/splits where supported; manual FIT/TCX/GPX; performance metrics and selective missing-data questions. Clear sync status and errors.

## M5 — motivation & foresight
Race countdown, phase progress, discipline trends, virtual cumulative challenges with maps/graphics, personal bests, realistic model-driven prediction ranges, confidence, assumptions, calibration with actual benchmarks; no fabricated achievements.

## M6 — automation & invites
Opt-in scheduled reminders and adaptive weekly review should let the app maintain an ongoing training plan without requiring the athlete to paste or re-enter a plan every week. From the active plan, current phase, actual activities, feedback and availability, prepare a next-week proposal; carry forward training continuity and explain changes instead of resetting to week one. Ask only for missing decisions or information that materially affects the proposal. The athlete remains in control: automation may analyze and draft, but must not apply plan or calendar changes without explicit approval. Support invited athletes with their own onboarding, personalized starting context, plans and private training history. Add privacy controls and deployment guides; prepare for TestFlight/production only after privacy and security verification.

## Development quality
Incremental PRs; no generic placeholder controls that claim to save when they do not; docs and test suite updated. Verify provider requirements before enabling connected features.

## Ongoing plan acceptance criteria
- One active, versioned plan can be continued and adjusted over time; routine weekly updates do not require a fresh plan import.
- Plan proposals are grounded in athlete-provided goals, baseline, training history, schedule and access constraints, preferences, and reported recovery. Missing critical context is requested; unsupported metrics or assumptions are not presented as facts.
- Proposals preserve progression and prior versions, account for completed, missed and skipped sessions, and explain meaningful changes. They must not silently reset the athlete to week one or stack missed work to catch up.
- The athlete can review, edit, approve or reject proposed changes. No AI or scheduled job mutates an active plan or calendar before approval.
- A continuity regression scenario starts from a later week of an existing plan and confirms the next proposal builds from that current state. Multiuser tests confirm each athlete's plan and context remain isolated.
