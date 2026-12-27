# Weekly planner simulation

This is a developer simulation for step 4 of the [adaptive coaching roadmap](../ADAPTIVE_COACHING.md). It evaluates a synthetic week on an existing plan, with the current plan version and training phase supplied by the caller. Run the focused Jest scenarios with:

```sh
npm test -- --runTestsByPath src/features/coaching/weekSimulation.test.ts src/features/coaching/adaptiveWeek.test.ts
```

## Week-eight rehearsal

The fixture keeps the plan in week eight at version three, with swim access on Monday and Saturday, a Tuesday–Thursday work trip, and a protected athlete-authored run. A proposed move uses a confirmed eligible date and keeps the workout steps. A missed session from the prior week stays outside the draft. An earlier workout with no confirmed outcome prompts a question. Overlapping or unknown access warrants a question when it prevents placement. A safety hold or stale plan snapshot stops the draft.

All dates are local calendar days in the simulation's planning timezone. The caller supplies confirmed eligible slots per workout, including gym and other equipment access. The simulator asks for a replacement when a clock change skips or repeats an eligible start time. Recovery spacing uses local calendar days. Untimed slots represent a date rather than an instant. The simulation preserves fixed pairs with distinct start times. It places at most one movable workout on an otherwise open day and uses supplied priority order. If that order leaves a workout unscheduled, the result can ask for another slot or suggest deferring it. Before connecting it to athlete data, confirm actual workout windows and durations, adjacent weeks' hard sessions, complete trip coverage, and timezone semantics across travel.

## Release boundary

Clinical escalation and individual training prescriptions require reviewed rules. The lower-level `simulateWeek` function evaluates placement of existing sessions with athlete-entered recovery spacing; it does not consume fatigue reports or prescribe volume. The `draftAdaptiveWeek` wrapper validates a reconciled prior-week review and blocks for repeated fatigue or pace misses with a focused question. It does not infer recovery, interpret recovery metrics, or alter workout content or training phase.

`draftAdaptiveWeek` is a developer-only orchestration around the placement simulator. It derives the target from the next Monday after the supplied as-of local date in the supplied planning timezone, and the target week number and phase from the active plan's athlete-confirmed position. The caller supplies that position revision and its expected current revision, explicit evidence covering the immediately prior calendar week as of the planning date, a safety state, the active plan/version, and confirmed slots as in the lower-level simulator. It blocks if any snapshot is stale or missing, if evidence is empty or includes invalid/out-of-week planned dates, or if existing review reconciliation cannot identify a usable structured report. Future planned rows alone are not evidence. An unknown safety state and a hold both block before date validation or review construction. Repeated fatigue or pace misses return a matching question with evidence IDs and no placements; the function does not infer recovery or adjust workload. Runs stay in their existing confirmed slots and keep their original workout content. This module makes no run prescription, plan mutation, persistence write or provider request. A missing future week is blocked; it is never copied from another week.

The existing approval transaction already checks the owner, active plan version, session snapshot and newly linked activities. The full-week path should extend those checks to the availability snapshot, any current safety hold and other constraints used to draft the week, then preserve the existing revision history. Repeated approvals already return the original committed version. The orchestration remains a local developer simulation with no athlete-facing entry point.

Coach provides a manual move proposal: an athlete stages one or more future sessions from the same active plan and local week, then enters a future local date and optional time for each. The proposal trigger captures the authoritative before state, and the athlete reviews before/after values before explicit approval. This manual path does not run the simulator or validate access, recovery spacing, collisions, or daylight-saving transitions.
