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

## Stage 4 — setup safeguards and private drafts

Incomplete backend configuration now shows a setup error instead of the demo. Saved writes invalidate older refresh requests so a stale response cannot replace confirmed local state. Activity entry supports explicit save/restore/discard of a private draft: native drafts use encrypted device credential storage; web drafts use account-scoped tab-session storage. No draft is automatically submitted. After a successful activity write its draft is cleared; a cleanup failure is disclosed and repeat recording is disabled. This supersedes stage 3's open-form-only draft limitation. Native storage behavior still needs a device check.

### Owner setup without Docker

1. Review/merge PRs in order, retargeting each child PR to `main` after its parent merges.
2. Create a Supabase project. Apply the committed migration SQL files in filename order using Supabase's SQL editor, or link the Supabase CLI and deploy migrations. Do not execute test fixture SQL against a production project.
3. Disable public signups. Create two synthetic confirmed accounts in the Auth administrator UI and use its supported password/invitation workflow. Configure email delivery/reset handling before inviting real athletes. In-app self-service registration and password reset are not available yet.
4. Copy `.env.example` to `.env.local`. Enter the project URL and its public publishable/legacy anon key. Never use the secret/service-role key. Restart Expo after changing configuration.
5. Run `npm ci`, then `npm start`. Sign in, complete your profile, enter your race goal, and add a workout or import a reviewed plan using `plan-format.md`.
6. Verify account A's plan persists after signing out/in. Account B must start with a separate profile and empty training records. Log actual minutes without distance, verify unknown-distance labeling, try a failed/offline save and restore a draft, move/undo a workout, and refresh. Use the same backend for web and mobile to check shared persistence.

No Docker is required for this hosted-project path. CI runs the local-stack database tests. Native OS session/draft storage, accessibility with VoiceOver/TalkBack, email delivery and hosted two-account flows need owner/device verification before production use. M2a's private topic conversations and athlete-editable context are implemented in `docs/implementation/m2-stages.md`; live replies require the owner's server-side OpenAI API secret. Personalized plan generation, approved plan-version updates and scheduled weekly automation remain later M2/M6 work. Nutrition and advanced predictions remain later milestones; plan JSON remains supported for bringing in a plan prepared with ChatGPT.

Stage 4 validation: all 16 application tests in 10 suites pass; lint, strict typecheck, format check, high-severity dependency audit gate and configured web export pass. Chromium mocked-backend renders of sign-in, Today and Calendar are committed under `docs/verification/m1/`. CI database tests for stages 1–3 passed (27 assertions at stage 3). Local Cloud database startup failed extracting PostgreSQL with `no space left on device`; local SQL tests were not executed. Task-downloaded images were cleaned up. No real athlete data or credentials were used for visual verification.

Final retry safeguards: identical plan JSON/name imports return the existing plan without duplicating workouts or overwriting later edits. Actual activities cannot duplicate the same athlete/sport/start timestamp. These require migration 004. Database suite count is now 29 assertions, including identical-import retry behavior.

## Manual TCX activity summaries

From Progress, an athlete can select one `.tcx` file (maximum 10 MB) from the device document picker. The parser accepts exactly one activity in the expected TCX root and one of Running, Biking, or Swimming, a valid start timestamp with a UTC marker or offset, and positive `TotalTimeSeconds` for every structured lap; those fractional lap times are summed and rounded to the nearest second in the app's elapsed-seconds field, and shown as TCX recorded time. Distance is retained only when every lap supplies a valid distance; otherwise it remains unknown. The summary is previewed for review before saving through the existing actual activity repository. The original file and GPS/trackpoint details are not stored; a picker copy is deleted only when its URI is verified to be inside the app cache, so an original picked file is never deleted. The activity keeps its timestamp offset and uses the device's explicit IANA timezone for display and weekly totals. It stays unlinked until the athlete separately reviews a planned-workout match.

Migration `20261229000100_tcx_activity_source.sql` allows the explicit `tcx` source while preserving the `manual` default and the existing per-session and same-start uniqueness constraints. Coaching context currently includes only manually entered activity summaries; TCX imports stay visible in the app but are excluded from coaching until import-sharing consent is specified.
