# Initial block rehearsal

Run the fictional cases with `npm test -- --runTestsByPath tests/initial-block-rehearsal.test.ts`. The cases exercise a first-week review for a runner and a triathlete. They reuse the [weekly placement simulation](weekly-planner-simulation.md) and stay in the test suite.

The fixture supplies the starting phase, chosen template revision, workout steps, total time including rest, confirmed daily time and sport access, protected commitments, goal date and safety state. Placement uses dates with no start times. It preserves existing commitments, avoids protected rest days, and checks access and hard-workout spacing. The conservative search places at most one new workout per otherwise open date. It returns a question or reason when any example cannot be placed. It does not establish that a feasible schedule is impossible.

A workout requires explicit opt-in for its sport. The triathlon fixture protects a self-directed run while placing cycling and swimming examples around a work trip. Held or unknown safety states produce no example plan. Neither the fixture phase nor its workout content is a prescription. The app does not import the test helper, use it with private records or apply its output.

## Release evidence still required

Each future prescription rule needs an evidence record with its population, outcome, supported dose, source passages, uncertainty, exclusions and fallback. A qualified endurance coach reviews the actual templates and progression behavior. Clinical review covers screening and escalation. Record the approved rule revision before building the release path and rehearse sparse inputs, return to training, close race dates and protected disciplines. See the [adaptive planning evidence](adaptive-planning-evidence.md).
