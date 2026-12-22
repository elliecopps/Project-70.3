# Project 70.3

A clean, motivating, AI-supported endurance training mobile app for athletes preparing for races, initially Ironman 70.3. Built initially for one athlete, with multi-user isolation and self-service onboarding designed from day one.

## Product priorities
1. Mobile-first daily training, flexible weekly calendar and clear, expandable workout instructions.
2. Durable athlete data, workout imports, coaching context and adaptive weekly reviews.
3. Fueling, work-menu and pantry planning that minimize waste.
4. Useful, restrained motivation: race countdown, milestones, distance challenges, evidence-based race projections.

Read docs/PRODUCT.md, docs/ARCHITECTURE.md, docs/COACHING.md, docs/DESIGN.md, docs/ROADMAP.md and AGENTS.md before implementation.

Start with an Expo + React Native + TypeScript app, modular navigation and representative local demo data. Then add Supabase authentication and per-user persistence. Never commit secrets or real personal records. Treat existing historic plans as reference inputs, not hardcoded product defaults.

## Immediate next task for Codex
Read all repo docs; propose a concise architecture and first milestone; scaffold Expo Router with TypeScript, five tabs (Today, Calendar, Progress, Nutrition, Coach), realistic reusable UI components and an interactive rescheduling flow. Ensure basic lint/typecheck, README setup, .env.example and clear demo-data labels. Make a pull request for review rather than pushing unreviewed changes to main.
