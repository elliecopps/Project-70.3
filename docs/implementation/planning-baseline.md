# Athlete-owned planning baseline

Open **Account settings → Training baseline** in the connected app. Choose an existing active plan or use guided setup from recent training. If you have a plan file, review and confirm it through the existing Calendar import flow before selecting it as your source. Dates, workouts, and the plan's confirmed phase and week stay with the plan.

Confirm the phase and week for an existing plan in **Coach → Current plan position**. Keep the race date in **Account settings → Race goal** and recurring access or travel in **Account settings → Training access**. The baseline event category identifies the kind of training being planned. It is separate from the dated race goal.

In either path, select the discipline and optional event distance, report what you know about recent training, and choose which sports Coach may suggest new workouts and targets for once that feature is available. Blank measurements mean unknown. An explicit zero is recorded as zero. Review and save the baseline. Reopen the screen to check or edit the latest saved revision. If another device saved changes, reload the baseline and review the latest values before saving again.

Use **Save for later on this device** to resume incomplete setup. Native devices use private device storage, and the web draft lasts for the browser tab session. Drafts are scoped to the athlete's account and the revision opened in the editor. Saved baselines are available across devices.

The baseline is a separate athlete-owned record. Saving it does not create workouts, set training targets, update a race goal, send data to an AI provider, or apply anything to Calendar. A deliberate plan import is a separate action with its own preview and confirmation. Each sport starts with workout authorship off. Future drafting and approval must both enforce the most recent permissions.

## Release sequence

The first generation pilot covers adult runners from 5K through marathon and adult triathletes from sprint through 70.3. After baseline intake, the next focused changes add benchmark and target provenance, a reviewed initial plan, weekly adaptation, and opt-in proactive drafts. Each change uses date-only scheduling and preserves athlete approval before any proposed calendar writes. See the [evidence and release gates](adaptive-planning-evidence.md).

[Performance benchmarks](training-benchmarks.md) record the athlete's measured tests and show a recent result beside relevant workout instructions. Personalized target prescriptions have a separate release gate.

## Data and privacy

Recent training is athlete-reported and stored separately from measured activities, race-goal details, saved availability and Coach chats. Baseline data uses account ownership and is deleted with the athlete account. The web training export has an explicit versioned scope. It does not currently include the planning baseline.

## Test on a private project

Apply the new baseline migration after the day-only schedule migration. In a test account, save a guided baseline with at least one blank field and one explicit zero, reload the app and verify both. Import or choose an existing plan, confirm the exact plan in the baseline review, and verify its existing week and workouts. Leave one sport opted in and another opted out. Saving the baseline should leave Calendar unchanged.

The [mobile web captures](../verification/planning-baseline.jpg) use a fictional athlete and intercepted Supabase responses. They cover the baseline editor and both review paths. The browser walkthrough also checks draft restoration, exact imported-plan selection and explicit confirmation before saving. Native keyboard and screen-reader verification remains open.
