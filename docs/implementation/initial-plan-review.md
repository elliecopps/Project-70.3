# Review your planning inputs

Open **Coach → Open planning review** in the connected app. The review has two paths based on your saved Training baseline.

- **Existing plan.** Review the exact plan linked to the baseline. The phase and week number follow the athlete-confirmed position in Coach. The review displays scheduled workouts for the current local week and the next local week, including empty weeks and skipped workouts. A missing anchor leaves week numbers unknown. If the linked plan is missing or no longer active, return to Training baseline to select a plan.
- **Guided setup.** Review the saved event, reported training, experience, sport permissions, race goal, and available training access. Enter missing information using the existing account settings. Your reported training and saved calendar remain separate.

The review is read-only and makes no AI request. It does not change a workout, set a pace or intensity, write a proposal or treat missing information as clinical clearance. New prescriptions need the qualified coaching and safety review described in the [release evidence](adaptive-planning-evidence.md).

## Verify on a private test project

1. Apply the preceding baseline and benchmark migrations. Create two fictional plans and link one explicitly in **Account → Training baseline**.
2. Confirm that plan's current phase and week in **Coach → Current plan position**. Use week eight as an example.
3. Open the planning review. Confirm that it shows weeks eight and nine for the chosen plan only. A workout from the other plan should be absent. Check the dates and empty-week messages.
4. Save a guided baseline with one explicitly zero training measurement and one blank. Return to the review and check that they remain distinct. Confirm that the review does not add any workouts.
5. Sign in as a second test athlete. Opening the planning review should show that athlete's baseline or prompt them to create one.

The [mobile web captures](../verification/initial-plan-review.jpg) show the existing-plan and guided paths at 390 and 320 px with fabricated data. Native accessibility and keyboard behavior still need device testing.
