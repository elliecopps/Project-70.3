# ADR 0001 — M0 local foundation

Date: 2026-12-22

## Context

M0 needs a reviewable mobile foundation without credentials or a backend. Later milestones need athlete-scoped persistence.

## Alternatives

A backend-first implementation would add unneeded infrastructure now. A screen-only prototype would mix navigation and domain behavior.

## Decision

Use Expo Router with thin routes, shared UI primitives, a typed calendar feature, and explicitly fabricated local data. Calendar moves update memory only. Keep actual activities distinct from planned sessions in later milestones.

## Consequences

The five-tab navigation and rescheduling interaction can be reviewed immediately. There is no account, sync, saved plan, live coaching, or real athlete data in M0. Persistence and RLS are deferred to M1.
