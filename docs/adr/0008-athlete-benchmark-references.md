# ADR 0008 — Athlete benchmark references

Date: 2026-12-29

## Context

Workout authoring needs dated, comparable observations with provenance. A benchmark's normalized value is different from a target prescribed for a specific workout. The current research brief establishes a professional review gate for prescription rules.

## Decision

Keep manually confirmed run, pool swim and tested FTP results in a separate athlete-owned history. Store source measurements in explicit units and normalize them using a versioned pure calculation when the app needs a reference. Use the athlete's local date when validating and displaying recent results. Use workout instructions as the fallback when a current benchmark is unavailable.

Preserve existing workout steps and FIT export behavior. Future target suggestions will carry their own rule and observation references and enter the existing athlete approval flow. They will require a fresh check of authorship permissions before application.

## Alternatives and consequences

Deriving thresholds from unreviewed race or activity averages could make initial target generation look more complete, while confusing comparable units with physiological validity. Requiring a new benchmark for every workout would burden the athlete and could encourage unnecessary testing. Optional recorded results keep the first slice useful for athletes who already have test data and preserve an effort-based path for everyone else.
