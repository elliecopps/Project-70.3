# Weekly planner simulation

This is a developer simulation for step 4 of the [adaptive coaching roadmap](../ADAPTIVE_COACHING.md). It evaluates a synthetic week on an existing plan, with the current plan version and training phase supplied by the caller. Run the focused Jest scenarios with:

```sh
npm test -- --runTestsByPath src/features/coaching/weekSimulation.test.ts
```

## Week-eight rehearsal

The fixture keeps the plan in week eight at version three, with swim access on Monday and Saturday, a Tuesday–Thursday work trip, and a protected athlete-authored run. A proposed move uses a confirmed eligible date and keeps the workout steps. A missed session from the prior week stays outside the draft. An earlier workout with no confirmed outcome prompts a question. Overlapping or unknown access warrants a question when it prevents placement. A safety hold or stale plan snapshot stops the draft.

All dates are local calendar days in the simulation's planning timezone. The caller supplies confirmed eligible slots per workout, including gym and other equipment access, with nonexistent or ambiguous local times resolved before simulation. The simulator validates date and clock syntax and compares local calendar days. It does not resolve daylight-saving transitions. The simulation preserves fixed pairs with distinct start times. It places at most one movable workout on an otherwise open day and uses supplied priority order. If that order leaves a workout unscheduled, the result can ask for another slot or suggest deferring it. Before connecting it to athlete data, confirm actual workout windows and durations, adjacent weeks' hard sessions, complete trip coverage, and timezone semantics across travel.

## Release boundary

Clinical escalation and individual training prescriptions require reviewed rules. This slice evaluates placement of existing sessions with athlete-entered recovery spacing. It does not yet incorporate recent tolerated workload or repeated-fatigue signals. It does not use fatigue or discomfort to prescribe volume, interpret recovery metrics, or infer a new training phase.

The existing approval transaction already checks the owner, active plan version, session snapshot and newly linked activities. The full-week path should extend those checks to the availability snapshot, any current safety hold and other constraints used to draft the week, then preserve the existing revision history. It needs an authoritative source for phase and week position, plus an idempotent response for an approval retried after a lost connection. The simulation itself has no persistence or athlete-facing entry point.
