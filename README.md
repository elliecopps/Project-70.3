# Project 70.3

A clean, motivating, AI-supported endurance training mobile app for athletes preparing for races, initially Ironman 70.3. The product is designed to grow from its first athlete to multi-user use with athlete-isolated data and self-service onboarding.

## Product direction

The app is being built in phases. M0 is the documented foundation: Expo Router, five-tab navigation and clearly labeled local demo data. Calendar moves in M0 are temporary and reset when the app closes. No athlete account, persistence, provider sync or AI coaching is implemented yet.

The intended product includes a useful daily training view, flexible calendar and workout guidance, durable athlete data and activity imports, coaching informed by approved training context, practical nutrition and fueling, and evidence-based progress and race projections. The full staged scope and acceptance criteria remain in [docs/ROADMAP.md](docs/ROADMAP.md), with product behavior in [docs/PRODUCT.md](docs/PRODUCT.md), coaching requirements in [docs/COACHING.md](docs/COACHING.md), and design guidance in [docs/DESIGN.md](docs/DESIGN.md).

Development proceeds through reviewable milestones. M1 adds onboarding, authentication and persistent, athlete-scoped training records. Later phases add coaching, nutrition, connected activities, motivation and automation. M0 screens and demo state are starting points, not the completed product.

## Setup

Use Node 24 and npm. Run `npm ci`, then `npm start`. Open the app in a supported Expo client, iOS or Android simulator, or run `npm run web`. No credentials are required for M0. See `.env.example`.

## Quality checks

Run `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm test`, and `npx expo export --platform web`. CI runs these commands and `npm audit --audit-level=high`.

## Architecture

The M0 implementation uses thin Expo Router screens under `app/`, shared UI under `src/components/ui/`, and a typed calendar feature under `src/features/calendar/`. The broader target architecture and data ownership model are described in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Personal records will require authentication and row-level security before persistence. See [the M0 architecture decision](docs/adr/0001-m0-foundation.md) for the current implementation tradeoffs.

## M0 screen review

Run `npm start` and check Today and Calendar on a narrow iOS or Android simulator/device. Automated interaction tests and a static web export run in CI. See [screen verification notes](docs/verification/m0-screens.md).

## Local Supabase database checks

M1 migrations and two-athlete RLS tests use the local Supabase stack. Start Docker, then run `npm run db:start` and `npm run db:test`. Run `npm run db:stop` when finished. These commands use the pinned Supabase CLI 3.8.0 through `npx`; they do not need a hosted project or production credentials. The current M1 slice defines the database boundary only. App authentication and persistence are added in follow-up slices.

## M1 personal training implementation

Review the stacked M1 stages in order: authentication/onboarding, personal plan/calendar persistence, activity tracking/reschedule undo, and setup/draft/visual verification. See [stage summaries and hosted setup without Docker](docs/implementation/m1-stages.md), [bring-your-own-plan JSON format](docs/implementation/plan-format.md), and [visual verification and limitations](docs/verification/m1/README.md). Leave backend configuration empty for the labeled M0 demo; configure a Supabase project to use personal data. Server-side ChatGPT coaching and conversation memory remain M2; Nutrition and advanced predictions remain later milestones.
