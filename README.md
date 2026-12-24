# Project 70.3

A clean, motivating, AI-supported endurance training mobile app for athletes preparing for races, initially Ironman 70.3. The product is designed to grow from its first athlete to multi-user use with athlete-isolated data and self-service onboarding.

## Product direction

The app is being built in phases. M0 established the Expo Router foundation and five-tab UI; M1 added sign-in and Supabase-backed, athlete-scoped training data. M2a now adds private coaching conversations and structured athlete context. Calendar moves and training records persist in the athlete's Supabase account.

The intended product includes a useful daily training view, flexible calendar and workout guidance, durable athlete data and activity imports, coaching informed by approved training context, practical nutrition and fueling, and evidence-based progress and race projections. The full staged scope and acceptance criteria remain in [docs/ROADMAP.md](docs/ROADMAP.md), with product behavior in [docs/PRODUCT.md](docs/PRODUCT.md), coaching requirements in [docs/COACHING.md](docs/COACHING.md), and design guidance in [docs/DESIGN.md](docs/DESIGN.md).

Development proceeds through reviewable milestones. M1 adds onboarding, authentication and persistent, athlete-scoped training records. Later phases add coaching, nutrition, connected activities, motivation and automation. M0 screens and demo state are starting points, not the completed product.

## Setup

Use the [private pilot setup guide](docs/implementation/pilot-setup.md) for the public app connection, server secrets and recovery review smoke test.

Use Node 24 and npm. Run `npm ci`, configure `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` from `.env.example`, then run `npm start`. Open the app in a supported Expo client, iOS or Android simulator, or run `npm run web`. Live Coach replies also require the server-side OpenAI secret described in [M2 setup](docs/implementation/m2-stages.md); never put that secret in the app environment.

## Quality checks

Run `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm test`, and `npx expo export --platform web`. CI runs these commands and `npm audit --audit-level=high`.

## Architecture

Expo Router screens live under `app/`, shared UI under `src/components/ui/`, and typed features under `src/features/`. Supabase owns persisted athlete data and enforces account isolation with row-level security. Coach replies run in a JWT-verified Edge Function; the OpenAI secret is server-only. The broader target architecture is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), with the M0 foundation decision in [ADR 0001](docs/adr/0001-m0-foundation.md) and the M2 coaching boundary in [ADR 0004](docs/adr/0004-m2-coaching-boundary.md).

## M0 screen review

Run `npm start` and check Today and Calendar on a narrow iOS or Android simulator/device. Automated interaction tests and a static web export run in CI. See [screen verification notes](docs/verification/m0-screens.md).

## Local Supabase database checks

M1 migrations and two-athlete RLS tests use the local Supabase stack. Start Docker, then run `npm run db:start` and `npm run db:test`. Run `npm run db:stop` when finished. These commands use the pinned Supabase CLI 3.8.0 through `npx`; they do not need a hosted project or production credentials. The current M1 slice defines the database boundary only. App authentication and persistence are added in follow-up slices.

## M1 personal training implementation

Review the stacked M1 stages in order: authentication/onboarding, personal plan/calendar persistence, activity tracking/reschedule undo, and setup/draft/visual verification. See [stage summaries and hosted setup without Docker](docs/implementation/m1-stages.md), [bring-your-own-plan JSON format](docs/implementation/plan-format.md), and [visual verification and limitations](docs/verification/m1/README.md). The current Coach screen supports consent-based private topic conversations and editable athlete context. Personalized plan creation and versioned, athlete-approved plan updates are still planned for M2b; scheduled ongoing weekly reviews remain M6. See [M2 implementation and setup](docs/implementation/m2-stages.md). Nutrition and advanced predictions remain later milestones.
