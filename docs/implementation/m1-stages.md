# M1 delivery stages

Review and merge these branches in sequence. Each subsequent PR targets the preceding branch; after merging its parent, retarget to main. No automatic merges.

## Stage 1 — authentication and onboarding

Supabase email/password sign-in for invited accounts, native credential storage, session restoration, sign-out, profile creation/editing and runtime profile validation. Web sessions are memory-only and require sign-in after a page reload. Without backend configuration the existing labeled demo remains available. Persistent calendar integration follows in stage 2.

Setup: create a Supabase project, apply the committed migrations, disable public signups, and create two confirmed test users using Supabase's administrator UI. Set a password for each using the administrator's supported invitation/reset workflow. Copy the project URL and publishable key into `.env.local` using `.env.example`, then restart Expo. Never put a service-role key in the app. No account automatically receives demo workouts.

Manual review: sign in as A, save a profile, sign out, sign in as B and verify independent onboarding. Retry with invalid credentials and while disconnected. Restart the native app to check session restoration. Native device verification requires an iOS/Android device; the cloud cannot validate OS credential-store behavior. The owner cannot run database checks locally until Docker is available; CI runs the pgTAP suite.

Validation: strict typecheck, lint, formatting, dependency audit high-severity gate and web export pass. All 9 tests pass (4 suites), including failed sign-in and invalid profile inputs. One existing UI test timed out during the concurrent cold web build; it passed when rerun without competing build work. No live account or native device verification has been performed.

## Stage 2 — personal plans and persistent calendar

Authenticated Today/Calendar now load athlete-scoped records rather than demo workouts. Add individual workouts, set/edit a race goal, navigate weeks, or paste a structured plan for full preview and explicit confirmation. An import commits its plan and sessions in one transaction. Calendar moves wait for the audited server RPC, then update shared state immediately. Failed saves retain the form and existing data. JSON is validated strictly; the documented format supports intervals, distances, durations, rests and instructions. Imported content is data only, never executable instructions.

Manual review: import the fabricated example in `plan-format.md`, move its date in Calendar, verify Today updates, then restart and refresh. Repeat as a different account and verify an empty calendar. Invalid JSON/date/time/zone must not import. Disconnect before saving and verify there is no success message. The app requires the stage 2 migration before plan import is available. These flows add workouts; they do not yet support editing details, undoing a move, or recording actual activities (stage 3).

Stage 2 application validation: 12 tests in 6 suites pass; lint, strict typecheck, formatting and web export pass. Dependency declarations are unchanged from stage 1's passing audit. Local database image initialization is still running; database assertions also run in CI.

## Stage 3 — actual activities and reversible scheduling

Record actual elapsed time, optional distance and notes, linked to a workout or as an unplanned activity. Actuals start blank rather than copying plan values. One manual completion per workout is enforced in PostgreSQL. Incorrect records can be deleted after explicit confirmation; planned workouts remain. Completed records cannot be edited. Progress shows weekly actual/plan totals, labels unknown distances, and does not invent missing planned duration or include rest as exercise duration. Totals use the explicitly displayed device timezone.

Workouts can be edited using typed JSON steps, skipped/restored, and moved back to their previous schedule. Undo writes a new history record. Failed writes retain the form and never display a save confirmation. Activity drafts are retained only while their form stays open; durable drafts across app termination are still a limitation.

Review: log an activity with no distance and verify Progress shows “Distance unknown”. Attempt a second completion of the same workout; it must be rejected. Delete an erroneous record only after confirmation and verify totals change. Move a workout, undo it, refresh and verify the restored date. Test as a different athlete. These flows require all migrations and a working backend. Native and live two-account app verification remain required before production use.

Stage 3 validation: all 14 application tests in 8 suites pass. Lint, strict typecheck, formatting, web export and high-severity dependency audit gate pass. New SQL assertions are checked by the stage's CI job. Stage 1 and stage 2 CI application/database jobs are all green.
