# Review your planning inputs

Open **Coach → Open planning review** in the connected app. The review has two paths based on your saved Training baseline.

- **Existing plan.** Review the exact plan linked to the baseline. The phase and week number follow the athlete-confirmed position in Coach. The review displays scheduled workouts for the current local week and the next local week, including empty weeks and skipped workouts. A missing anchor leaves week numbers unknown. If the linked plan is missing or no longer active, return to Training baseline to select a plan.
- **Guided setup.** Review the saved event, reported training, experience, sport permissions, race goal, and available training access. Enter missing information using the existing account settings. Your reported training and saved calendar remain separate.

In guided setup, **Usual training time** asks how much time is usually available for training on each weekday. Enter whole minutes for the total time available that day. Leave an unknown day blank and enter `0` for a day you cannot train. Saving records a recurring preference. Individual trips, rest preferences and sessions keep their own records.

The **Coach planning snapshot** brings recent reported distance, time and frequency together with the latest dated test for each applicable sport. Run references use pace per kilometer, pool swim references use pace per 100 meters with the test pool length, and cycling shows tested FTP in watts. Benchmark references older than 42 days remain in history. Reported weekly volume and measured references help explain a future draft. The app requires separately reviewed rules to turn them into athlete-facing pace or power targets.

This workflow makes no AI request. Saved weekday minutes support future day-level scheduling without assigning a start time, creating a workout or approving a plan. New prescriptions need the qualified coaching and safety review described in the [release evidence](adaptive-planning-evidence.md).

## Verify on a private test project

1. Apply the preceding baseline and benchmark migrations. Create two fictional plans and link one explicitly in **Account → Training baseline**.
2. Confirm that plan's current phase and week in **Coach → Current plan position**. Use week eight as an example.
3. Open the planning review. Confirm that it shows weeks eight and nine for the chosen plan only. A workout from the other plan should be absent. Check the dates and empty-week messages.
4. Save a guided baseline with one explicitly zero training measurement and one blank. Return to the review and check that they remain distinct. Confirm that the review does not add any workouts.
5. Sign in as a second test athlete. Opening the planning review should show that athlete's baseline or prompt them to create one.

Apply the weekly training time migration. In guided setup, save `45` on Monday and `0` on Tuesday and leave Wednesday blank. Reopen the review and confirm all three states. Edit the values from a second tab before saving in the first tab and confirm it offers a refresh. Open Calendar to confirm the original workouts are preserved.

The [planning review](../verification/initial-plan-review.jpg), [training time](../verification/coach-training-time.jpg) and [sport snapshot](../verification/coach-planning-snapshot.jpg) captures use fabricated data at 390 and 320 px. Native accessibility and keyboard behavior still need device testing.
