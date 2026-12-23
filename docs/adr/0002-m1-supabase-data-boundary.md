# ADR 0002 — M1 Supabase data boundary

Date: 2026-12-23

## Context

M1 needs authentication, durable personal training data, and proof that two accounts cannot read or mutate each other's records. The product already selects Supabase Auth and PostgreSQL. No hosted credentials are needed to build or test the data boundary.

## Decision

Develop against the Supabase local stack and keep migrations in `supabase/migrations/`. Every athlete-owned table stores `user_id` referencing `auth.users` and has RLS policies that compare it with `auth.uid()`. Composite owner keys prevent plans and sessions from being linked across athletes. Planned sessions and completed activities are separate tables. Planned schedule changes are append-only records written atomically by a narrowly scoped `SECURITY DEFINER` RPC. The function has an empty search path, resolves the session only when its `user_id` matches `auth.uid()`, and is executable only by authenticated users. Direct inserts into the change history and updates to schedule columns are not granted, so client rescheduling cannot bypass the audit record. Planned local date/time values retain an IANA timezone. Completed timestamps use `timestamptz` and keep the athlete timezone separately.

## Consequences

Local and CI pgTAP checks use two synthetic users. Auth screens and app repositories will be added in the next M1 slice. `workout_steps` is constrained to JSON arrays at the database boundary and will receive runtime shape validation in the app before reads and writes. Completed activities have insert/read/delete policies and no update policy. This preserves recorded actuals while allowing explicit user deletion.

## Alternatives considered

A client-only local store cannot meet two-account isolation or persistence requirements. A service-role server for ordinary CRUD would add privileged infrastructure without need because RLS can authorize direct Supabase requests. Date/time values are stored as local civil time plus timezone for future sessions, avoiding an incorrect UTC conversion when timezone or daylight-saving rules change.
