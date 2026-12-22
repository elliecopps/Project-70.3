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

## Dependency security follow-up

Expo's `xcode` tooling brings in `simple-plist`, which declares `plist` 3.x. An npm audit reported a high-severity recursion advisory affecting `plist` versions below 5.0.1. We override only the `simple-plist` copy to the patched 5.x line. This crosses its declared major-version range, so XML and binary property-list round trips, the Expo web export, and the full quality checks must pass on a clean install. Revisit the override when Expo or `simple-plist` declares a patched dependency. Moderate transitive `minimatch` advisories remain visible in audit output.
