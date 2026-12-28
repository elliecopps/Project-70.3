# Proposed technical architecture

## Platform
Expo + React Native + TypeScript; Expo Router tabs. Start with lightweight local demo/state adapters; migrate persistence to Supabase PostgreSQL/Auth/Storage/Edge Functions. Use development builds where necessary for native modules; Expo Go only when supported. Configure consistent environment-based backend endpoints. Use private GitHub repository, PR-based changes and CI typecheck/lint/tests.

## Tables / conceptual model
- profiles (id, user_id, preferences, timezone, units, pool_length)
- goals (id, user_id, sport, race_date, target_times, statuses)
- training_plans (id, user_id, name, start/end, source_upload_id, version, status)
- planned_sessions (id, user_id, plan_id, sport, local date and timezone, structured steps, duration/distance, state, sort_order)
- completed_activities (id, user_id, provider, provider_activity_id, sport, timestamps, summary_metrics, raw_file_pointer)
- activity_laps/splits (activity_id, order, metrics)
- workout_feedback (activity_id, user_id, subjective_rpe, pain/recovery, notes)
- availability_constraints (user_id, date range, travel, pool/gym/bike access)
- athlete_metrics (user_id, key, measured_at, value, source, confidence)
- conversations/messages (user_id, topic, text, summaries, metadata)
- coaching_reviews and plan_proposals (user_id, observations, proposed_changes, accepted state, plan_version)
- menus/menu_items, pantry_items, dining_plans, meal_logs, meal_plans (all user scoped)
- notifications_preferences, reminder_deliveries, oauth_connections, imports/audit_logs (all user scoped)
- milestones/challenges (definitions global; user progress scoped)

Every personal table needs ownership enforcement and RLS tests. Provider OAuth tokens server-only, encrypted at rest and revocable. User data export/delete paths; file upload validation and signed private storage URLs. API budget controls per user and telemetry excluding sensitive content where possible.

## Integrations
Strava OAuth2 preferred first for ease if verified terms allow required processing; Garmin → Strava initial sync. Strava rate limits, scopes, revocation and data usage restrictions must be reviewed before implementation. Manual FIT/TCX/GPX supported, with file type limits and detailed parsing; GPX may lack HR/power. Dedup and sync state. No fabricated provider metrics. Consent before sharing imported activity detail with AI. OpenAI API via server function with retrieval of only pertinent athlete profile, recent logs, plan and approved notes; persisted context and chat transcripts per athlete. Restrict prompt injection from imported menus/activities/docs.

## Performance models
Deterministic calculators: splits/pace conversions, swim CSS benchmark when valid, bike FTP zones when tested, training loads and cautiously calibrated race scenarios. All projections cite source inputs and formulas/assumptions, display wide ranges and a forecast date. Model expertise separate from LLM narrative.

## Calendar
Sessions are mutable with version/audit trail; high-level AI schedule requests yield proposals with user approval. Support scheduling constraints, recurring preferences, travel and manual overrides. Post-completion actuals attach to original planned session without deleting history. Lock time zone semantics correctly.

## Security
No third-party API keys in app, secrets only in server environment. RLS + auth tests before supporting multiusers. Never copy seed user's real data into shared demo. Consent and clear disclosures for wellness AI, provider imports, sharing and retention. Do not infer medical diagnosis.
