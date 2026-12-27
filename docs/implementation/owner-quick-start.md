# Owner quick start

## Open the pilot on your Mac

Use Node 24 and npm. In the project terminal, check out the top of the pilot stack and install its pinned dependencies.

```sh
git fetch origin
git switch --track origin/fix/availability-stale-settings
npm ci
```

If you already have the branch locally, use `git switch fix/availability-stale-settings` and `git pull --ff-only`.

Use your hosted **test** Supabase project so Docker is optional. Apply the branch's outstanding migrations in filename order to that project. The migrations already recorded as applied stay in place. In `.env.local`, set `EXPO_PUBLIC_SUPABASE_URL` to the Project URL and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` to its publishable key. Start the web app with `npm run web` and open the URL Expo prints. Sign in with a test account and save an athlete profile and race. [Hosted pilot setup](pilot-setup.md)

Keep public signups disabled in Supabase Authentication for an invite-only pilot. Create or invite your test account in the dashboard.

## Try one complete test session

1. **Calendar.** Create two fictional future workouts in the same local week, within the next seven days, on an active plan. The plan importer can add both in one preview. Open a workout and check its steps. [Plan format and example](plan-format.md)
2. **Coach.** Check your plan phase and week anchor. Open training availability, confirm a work trip, and check access on a date within it. Stage a move for each workout and save one proposal. Confirm both Calendar entries still show their original times, then explicitly approve the proposal and verify both moved. [Weekly review and availability checks](pilot-setup.md)
3. **Progress.** Import a fictional recorded FIT or TCX activity. Confirm the summary, review a planned match separately, and add optional workout feedback. Import the same file again and check that it does not create another record. [Sample activity and device testing](device-owner-test-guide.md)
4. **Nutrition.** Enter your own fictional product label and servings, compare planned and consumed amounts, and save the rehearsal. Reload and check that the data return. The built-in fictional example is for practice and stays local. [Fueling rehearsal](m3a-pantry-inventory.md)
5. **Account settings.** Download your training JSON and inspect it locally. Repeat with a separate test account to check that each account sees its own records. [Export scope and limits](private-data-export.md)

To verify Coach sharing with two tabs, enable availability sharing and open Manage availability in both. Turn sharing off and save in the first tab. Edit a pool day and try saving in the second tab. The second tab should ask you to reload, then show that sharing is off.

For a basic local check, run `npm test`. The hosted smoke test above works without Docker or an OpenAI key. Live Coach chat needs a server-side key and a deployed Coach function. Garmin FIT file download and manual activity import are available to try now. Direct Forerunner 255 delivery and live Strava sync still need provider access and device validation. [Coach setup](pilot-setup.md#live-coach-replies) · [Provider guide](device-owner-test-guide.md)
