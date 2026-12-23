# M1 visual verification

Chromium renders at 390 × 844: [sign-in](sign-in.png), [Today](today.png), [Calendar](calendar.png). These capture the production screen components with synthetic data and mocked Supabase HTTP responses, including signing in and expanding workout instructions. They verify rendering and interactions only; they do not verify real authentication, RLS or persistence. Account controls were moved into a settings sheet after the initial narrow-screen pass to leave more space for training.

Application tests cover sign-in errors, invalid profile/plan inputs, date/timezone boundaries, shared calendar state, failed writes, actual/plan totals and account-scoped device drafts. CI runs the PostgreSQL migrations and 29 pgTAP assertions (ownership, atomic import rollback, history/undo and duplicate-completion protection).

Local Cloud Supabase startup failed while extracting the PostgreSQL image with `no space left on device` using Docker's vfs storage driver. Downloaded images from that attempt were removed to recover space. Local database tests were not executed. CI database jobs for the first three stages passed. The owner's Mac cannot run database tests until Docker is available.

Required before production use: real hosted-project sign-in and two-account application checks; native iOS/Android secure session and draft restoration; keyboard, VoiceOver/TalkBack and dynamic text checks. No simulator or real mobile device was available in this cloud task. Use the owner setup checklist in `docs/implementation/m1-stages.md`.
