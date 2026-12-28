# ADR 0006 — Planned workouts use training days

## Context

Athletes may train at any time on a scheduled day. Storing arbitrary start times implied a prescription and created conflicts around dates and clock changes.

## Decision

A planned workout has a civil date and training timezone. Creation, plan import, manual moves, undo and approval write day-level schedules. Multiple workouts can share a day. The app keeps their elapsed prescriptions, distances, repetitions and rests, and retains the actual timestamp of each recorded activity.

A forward migration clears legacy clock times on active workout rows and normalizes writes at the storage boundary. The migration preserves the compatibility column and deployed RPC signatures. It leaves historical decision and move records intact. A pending proposal containing legacy clock changes requires fresh review before approval. Previously imported payloads can be retried exactly, while new plan fingerprints canonicalize the retired clock field.

## Alternatives and consequences

Hiding the clock only in the app would let older clients and background paths continue assigning times. Dropping the column and parameters immediately would break deployed clients. Apply the migration before deploying the updated app. Calendar and Coach continue using authenticated, owner-scoped transactions. Date-only scheduling does not add a new availability or training-load rule. Fueling and recorded activity timing keep their existing meanings.
