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
