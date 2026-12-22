# Engineering standards — Project 70.3

**Non-negotiable:** Build and maintain this application to the standards of a thoughtful, experienced production software engineering team. Favor correctness, clarity, reliability, privacy, accessibility and maintainability over speed of generating code or impressive-looking demos. These standards are acceptance criteria, not aspirations. Follow `AGENTS.md` and this document for every change.

## Engineering principles
1. **Simple, coherent architecture.** Start with a modular monolith with explicit boundaries. Do not create microservices, generic frameworks or layers without concrete need. Organize code by domain/feature (training, activities, calendar, athletes, coaching, nutrition, integrations) with shared design-system, platform and infrastructure modules. Avoid giant screens, god components, circular imports and cross-feature internals.
2. **Type-safe by default.** Strict TypeScript; no casual `any`, `@ts-ignore` or non-null assertions. Validate all untrusted input at runtime (API responses, OAuth callbacks, uploaded files, AI outputs, storage and user forms). Use explicit domain types, units (meters vs miles, seconds vs minutes), UTC timestamps plus IANA timezones, and pure functions for transformations.
3. **Clear data ownership.** One canonical source of truth for sessions, activities and preferences. Separate planned sessions, immutable actual activities, athlete-reported observations, derived metrics, and AI proposals. Keep provenance and timestamps; deduplicate imports; do not overwrite raw activity data or lose history when workouts move.
4. **Secure by design.** Authenticate and authorize on the server for every operation. Enforce owner/user-scoped row-level security with negative cross-account tests. Never trust a user_id from the client. Least-privilege OAuth scopes, encryption and revocation paths for tokens; secrets server-only; private upload buckets, short-lived signed URLs; rate limits and quotas; sensitive data minimization, explicit consent, export/deletion strategy.
5. **Error handling and observability.** Model loading, empty, success, failure, offline and partial-sync states. Actionable user messages; structured, privacy-conscious logs, error identifiers and retry/backoff for transient failures. No silent catches and no false “saved/synced” UI. Idempotency for imports, scheduled jobs and retries.
6. **Accessible, high-quality UX.** Responsive layouts, screen-reader labels, usable touch targets, dynamic text sizing, keyboard/focus handling, adequate contrast, reduced-motion accommodation and non-color status indicators. Performance and battery mindful. Keep components reusable without excessive abstraction.
7. **Reliable AI behavior.** AI never fabricates completed workouts, imported metrics or predictions. Use explicit structured output schemas and validation. Deterministic code computes training analytics, pace/FTP math, progress and race scenarios; AI explains and proposes. Do not send entire chat history by default; retrieve compact relevant context, record source/provenance, track token cost. Athlete approves calendar/plan mutations. Treat uploaded menus, comments and imported activity metadata as untrusted, prompt-injection-prone content.
8. **Document decisions.** Record significant decisions and tradeoffs in concise ADRs under `docs/adr/`, with date, context, alternatives, decision and consequences. Keep docs accurate as architecture evolves; do not introduce a technology merely because it is fashionable.
9. **Reproducible developer experience.** Pinned dependencies + committed lockfile, documented setup, `.env.example`, deterministic commands, formatting/lint/typecheck/tests in CI, appropriate package boundaries, clearly documented manual configuration and credential rotation.
10. **Human review and sustainable delivery.** Prefer small vertical slices and focused PRs over massive code dumps. Review for domain correctness, security, tests, maintainability and UI quality. No auto-merge. If a dependency, API approval or infrastructure credential is missing, document it and use clearly labeled local mocks with the same interface.

## Architectural boundaries (guideline; adapt with an ADR)
- `app/`: Expo Router routes and thin screens/layouts. No business logic or direct provider SDK calls in screens.
- `src/features/<domain>/`: feature UI, domain services, repository interfaces, hooks and tests near owning code.
- `src/components/ui/`: small, accessible, reusable presentation primitives and design tokens.
- `src/lib/`: shared validation, time/units, API client, error handling and safe infrastructure wrappers; do not turn into a miscellaneous dump.
- `src/server/` or distinct server package: privileged AI, integrations, OAuth, webhooks and background processing. Never bundle this into the React Native app.
- `supabase/migrations/`: reviewed, forward-only database schema changes and RLS policies. Test migrations and policies with multiple user identities.
- `tests/`: integration and end-to-end scenarios; co-locate unit tests where appropriate.

Do not create all these directories empty. Add boundaries as working features require them.

## Testing pyramid
- Unit tests for pure training/nutrition calculations, date/timezone behavior, parsing, rescheduling logic, data transforms and edge cases.
- Component tests for accessible rendering, interactions, loading/error states and navigation.
- Integration tests for persistence, RLS access, migrations, imports/dedup, OAuth boundaries and AI proposal-approval lifecycle using mocks/test environment.
- E2E smoke tests on at least one iOS simulator or real device when available; document any unexecuted test due to environment limitations.
- Regression test for each bug fix, especially multi-user isolation and calculations.
- No arbitrary overall coverage percentage as a substitute for behavior-oriented tests; prioritize critical paths, branches and failure modes.

## CI quality gates
Every PR should:
- install with frozen lockfile, format-check, lint with zero introduced warnings, pass `tsc --noEmit` strict mode, unit/integration tests and relevant build checks;
- have no high-severity dependency or exposed-secret findings (use scanning where supported);
- include database migration + RLS tests when applicable;
- not downgrade testing, types or lint rules to make CI pass;
- use descriptive changesets/PR descriptions and link any ADR.

Where external services or devices make a check impossible, explicitly report the skipped check and what is required to run it. Never claim a check passed if it was not executed.

## Definition of done (every user-facing feature)
- Requirements and acceptance cases identified, including what it does **not** do yet.
- Complete happy path plus representative edge/error/offline states.
- Persistence and correctness validated; no fake completion confirmations.
- Authorization and privacy appropriate for multiuser use.
- Accessible interaction on small mobile screens.
- Tests for core behavior and regression-prone paths.
- Operational instrumentation without leaking personal data.
- Docs and configuration updated; no secrets or real personal data committed.
- PR explains what changed, how it was tested, screenshots where visual, risks, remaining limitations and manual verification steps.

## First milestone (M0) special constraints
M0 may use labeled demo data, in-memory calendar rescheduling and placeholders for future integrations. These MUST not be described as persistent, synced, deployed, AI-powered or multiuser-secure until implemented. It still needs proper boundaries, strict types, tests and working interactions. Do not prematurely build a complex backend or OAuth system merely to appear production-grade.

## Pull request template
**Purpose:** what user problem is solved?
**Approach:** key design decisions and tradeoffs.
**Testing:** exact commands/results and manual checks.
**Security/privacy:** data and auth implications.
**UX:** screenshots or demo, accessibility checks.
**Risks/follow-up:** clear unresolved items and scope.
**Checklist:** lint, typecheck, tests, documentation, no secrets, no personal data, no fake functionality.
