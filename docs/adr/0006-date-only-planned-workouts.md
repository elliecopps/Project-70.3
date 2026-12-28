# ADR 0006 — Date-only planned workouts

Date: 2026-12-28

## Context

Athletes schedule workouts by local calendar day. A planned start clock caused
time edits to behave like schedule identity, even though completed activities
need precise timestamps for elapsed duration, matching, and reporting. Existing
plans, RPC clients, proposals, and history may still contain clock values.

## Decision

Keep `scheduled_date` and `time_zone` as the planned schedule source of truth.
New planned sessions, proposal patches, and new audit states persist no
`scheduled_time`. Validate and ignore the legacy import `time` field, and retain
the database column/RPC parameters temporarily for rolling compatibility. A
forward migration clears legacy live planned times while preserving old
`previous_time` audit values. Old pending proposals with clock patches cannot
approve; they must be reviewed as new date-only proposals. Actual activity
timestamps and elapsed durations remain unchanged.

Manual same-date moves are no-ops. Multiple workouts may share a date. Import
duplicate review uses date, sport, and timezone and remains a warning so the
athlete can append intentional same-day sessions.

## Consequences

Hiding the time in the app alone would leave the server accepting timed work.
Apply the migration before deploying the updated app. Previously imported plans
can be retried exactly. Fingerprints for new imports ignore the retired time.

The app reads legacy schedule values during rollout but writes `null`; deployed
clients can keep using the old function signatures until they are retired. The
isolated adaptive-week rehearsal may still use relative start and finish
windows internally. It remains a developer simulation, not a timed planner.
