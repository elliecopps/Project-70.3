# M1 delivery stages

Review and merge these branches in sequence. Each subsequent PR targets the preceding branch; after merging its parent, retarget to main. No automatic merges.

## Stage 1 — authentication and onboarding

Supabase email/password sign-in for invited accounts, native credential storage, session restoration, sign-out, profile creation/editing and runtime profile validation. Web sessions are memory-only and require sign-in after a page reload. Without backend configuration the existing labeled demo remains available. Persistent calendar integration follows in stage 2.

Setup: create a Supabase project, apply the committed migrations, disable public signups, and create two confirmed test users using Supabase's administrator UI. Set a password for each using the administrator's supported invitation/reset workflow. Copy the project URL and publishable key into `.env.local` using `.env.example`, then restart Expo. Never put a service-role key in the app. No account automatically receives demo workouts.

Manual review: sign in as A, save a profile, sign out, sign in as B and verify independent onboarding. Retry with invalid credentials and while disconnected. Restart the native app to check session restoration. Native device verification requires an iOS/Android device; the cloud cannot validate OS credential-store behavior. The owner cannot run database checks locally until Docker is available; CI runs the pgTAP suite.

Validation: strict typecheck, lint, formatting, dependency audit high-severity gate and web export pass. All 9 tests pass (4 suites), including failed sign-in and invalid profile inputs. One existing UI test timed out during the concurrent cold web build; it passed when rerun without competing build work. No live account or native device verification has been performed.
