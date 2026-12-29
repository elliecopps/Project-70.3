# ADR 0007 — Athlete-owned planning baseline

Date: 2026-12-29

## Context

The planner needs a structured, athlete-confirmed starting point for initial plans and weekly adaptation. Profile, activities, race goals and plan position already have separate owners in the data model.

## Decision

Store one current, revisioned baseline per athlete, with a source of guided setup or an exact active plan reference. Use a single validated review and save flow. Record athlete-reported values with explicit units and preserve the difference between missing data and zero. Authorship preferences are per sport and start off. Make saves owner-scoped and conditional on the reviewed revision.

## Consequences

Baseline edits do not replace training history or change the plan's phase and workouts. Current training actuals and race-goal details still come from their owning features. A later proposal will reference the revision it used and revalidate current authorship permission before approval. The first release uses individual athlete accounts and keeps baseline entry within each athlete's account.
