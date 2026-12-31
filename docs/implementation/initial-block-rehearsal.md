# Initial block rehearsal

Run the fictional first-week cases for runners and triathletes with `npm test -- --runTestsByPath tests/initial-block-rehearsal.test.ts src/features/coaching/initialBlockPlacement.oracle.test.ts`. The oracle independently checks 576 combinations of daily time and sport eligibility against all possible assignments in a small two-day scenario.

The fixture supplies the starting phase, chosen template revision, workout steps, total time including rest, confirmed daily time and sport access, protected commitments, goal date and safety state. Placement uses dates with no start times. The bounded search can backtrack when an earlier choice blocks a later workout. It can place more than one workout on a date if their total duration fits, after accounting for existing commitments. It respects protected rest, facility and trip access, and confirmed spacing between harder sessions.

The result is either a complete date assignment or a reason to defer. An unknown budget or relevant unknown access can leave a case unresolved. Hitting the search limit also leaves a case unresolved. A confirmed lack of placement applies only to the supplied week, workouts and constraints. The solver evaluates fit across days and does not select a training dose or infer progress from mileage.

A workout requires explicit opt-in for its sport. The triathlon fixture protects a self-directed run while placing cycling and swimming examples around a work trip. Held or unknown safety states produce no example plan. Neither the fixture phase nor its workout content is a prescription. The app does not import the test helper, use it with private records or apply its output.

## Release evidence still required

Each future prescription rule needs an evidence record with its population, outcome, supported dose, source passages, uncertainty, exclusions and fallback. A qualified endurance coach reviews the actual templates and progression behavior. Clinical review covers screening and escalation. Record the approved rule revision before building the release path and rehearse sparse inputs, return to training, close race dates and protected disciplines. See the [adaptive planning evidence](adaptive-planning-evidence.md).
