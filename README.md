# Project 70.3

An Expo Router and TypeScript foundation for an endurance training app. M0 contains clearly fabricated, local-only demo sessions. Calendar moves reset when the app closes. There is no account, persistence, sync, or AI integration yet.

## Setup

Use Node 24 and npm. Run `npm ci`, then `npm start`. Open the app in a supported Expo client, iOS or Android simulator, or run `npm run web`. No credentials are required for M0. See `.env.example`.

## Quality checks

Run `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm test`, and `npx expo export --platform web`. CI runs these commands and `npm audit --audit-level=high`.

## Architecture

Expo Router files under `app/` contain navigation and thin screens. Shared UI is under `src/components/ui/`. The calendar feature owns its typed planned-session model and pure rescheduling function under `src/features/calendar/`. See `docs/adr/0001-m0-foundation.md`. Future athlete data requires authentication and row-level security before persistence is introduced.
