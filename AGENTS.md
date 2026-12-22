# Coding agent instructions

Read all docs under docs/ before modifying the app. Follow the documented product scope and implement in iterative, reviewable pull requests.

- Expo, React Native, TypeScript, Expo Router; favor simple, maintainable components and clear accessibility. Use a coherent mobile-first visual system. Do not overengineer.
- Build for multiple athletes via user_id ownership and Supabase row-level security, even when the initial account is the only one. Never expose one athlete's training, nutrition, chat or raw provider data to another.
- Never commit secrets, OAuth tokens, identifiable health/training records, full private chats, or production API credentials. Use .env.example placeholders. Only use fabricated labeled demo fixtures in the repository.
- External provider OAuth (Strava) and OpenAI requests must be server-side where appropriate; never put secret keys in mobile bundle. Verify API terms, rate limits and consent before integrating or sharing provider data with AI.
- LLMs explain and suggest. Deterministic services own totals, pace math, training metrics, predictions and calendar rules. Forecasts must show assumptions, ranges and uncertainty and must not fabricate power/HR or conversions.
- No automatic mutation of a plan after AI advice without explicit athlete approval. Preserve historical versions and an audit trail. Manual changes are reversible.
- Athlete owns their running workouts; the app may schedule their runs and review loads but should not prescribe run sessions unless they request it.
- Swim sessions need beginner-readable instructions, lengths for 25m pool, rest times and drill cues.
- Flexible rescheduling must respect gym/pool availability, travel, high-intensity spacing and recovery days.
- Nutrition guidance should prioritize adequately fueling training, performance and recovery; do not enforce restrictive calorie deficits, infer precise nutrition from photos, or treat rough meal estimates as measurements.
- Food inventory expiration must be configurable; avoid promising any perishable item will keep two weeks without checking package and storage conditions.
- Maintain demo seed and production athlete data separately. Include tests for calculations, access controls and rescheduling rules.
- Make small, reviewable PRs; run formatter, lint, typecheck and tests. If credentials unavailable, implement honest mock adapters rather than pretending an integration is live.

<<<<<<< HEAD
Read `docs/ENGINEERING_STANDARDS.md` and `docs/COST_EFFICIENT_DEVELOPMENT.md` for every implementation task. Engineering quality requirements remain mandatory.
=======
## Mandatory engineering quality gate

**Read and comply with [`docs/ENGINEERING_STANDARDS.md`](docs/ENGINEERING_STANDARDS.md) before designing, generating, editing or reviewing code.** The requirements there are binding acceptance criteria for every milestone and PR. Favor expert-grade production engineering—simple coherent modular architecture, strict types and validation, actual tests, privacy/security, accessibility, observability, honest error states, maintainable documentation, and human review. Do not sacrifice foundations for demo speed. Reject changes that do not meet the definition of done, and disclose any temporarily unavailable validation. Never mark unimplemented mock features as production-capable.
>>>>>>> 80047e1 (docs: make engineering quality standards mandatory for agents)
