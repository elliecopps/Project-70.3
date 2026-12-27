# Private pilot setup

Use a separate Supabase test project and two test athlete accounts for permission checks. Apply the repository migrations in filename order from the branch you are testing. A hosted project works without Docker.

## Connection settings

Copy `.env.example` to `.env.local`. In Supabase, open **Connect** and copy the **Project URL** and **Publishable key** into these local settings:

```dotenv
EXPO_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<project-publishable-key>
```

Restart with `npm start -- --clear`. Sign in, save a profile and race, and import or create training records. Expo's public variables are embedded in the client. Account isolation is enforced by Supabase policies.

## Live Coach replies

In the same Supabase project, open **Edge Functions → Secrets** and add:

| Secret                      | Value                                                           |
| --------------------------- | --------------------------------------------------------------- |
| `OPENAI_API_KEY`            | API key from a dedicated OpenAI project                         |
| `COACH_DAILY_REQUEST_LIMIT` | Optional. Start with `5` per athlete per UTC day while testing. |
| `OPENAI_MODEL`              | Optional. Defaults to `gpt-4.1-mini`.                           |

Deploy the function from the branch using the Supabase CLI:

```sh
npx --yes supabase@3.8.0 functions deploy coach --project-ref <project-ref>
```

Store the OpenAI key in Supabase only. Use a project spending alert alongside the app quota. CI and the deterministic weekly recovery review do not need an OpenAI account.

## Weekly recovery smoke test

1. Import a test plan with sessions later this week or in the next seven days. Use a later training week to test continuity.
2. Record two completed workouts in the same current or prior calendar week. Mark both **Unusually tired**, or both **Missed pace target**, in optional feedback.
3. Open **Coach → Weekly plan review**. Check the evidence summary, answer the recovery question, choose a lower priority future workout and create a draft. Check Calendar before making a decision.
4. Reject the draft with a reason and check that the next review can show that reason. Prepare another draft, then approve it. Confirm that only the selected workout is marked skipped and prior activities and sessions remain visible.
5. Prepare a draft, then manually move that workout before approving. The approval should report a stale proposal and leave your manual change intact.
6. Check the second account cannot see or approve the first account's proposals.

## Review an athlete-selected set of moves

1. In a test plan, create two future workouts in the same local week. In Coach, open the manual weekly move controls. Choose a different future date or time for each workout and put both in the same draft.
2. Review each current and proposed date and time. Remove one move to confirm it drops out of the preview, then add it again. Save the proposal for review and confirm both Calendar entries still show their original times.
3. Open the pending proposal. Review both server-captured changes and confirm approval. Check that both Calendar entries moved and the plan version advanced once.
4. Repeat the setup and link an actual activity to one target from another signed-in session before approving. Approval should leave both workout dates unchanged. A second athlete cannot open or apply the first account’s proposal.

## Availability and travel smoke test

1. In Coach, open **Training availability → Manage availability**. Select your usual pool days and set the default pool and bike access for work trips. Save and reload to verify the defaults persist.
2. Choose **Add work trip**, or send a phrase such as “I’m away for work Tuesday through Thursday” and use **Review work trip dates and access** in the conversation. Check the displayed date range and adjust the access if this trip is an exception. Cancel first to verify no trip was saved. Reopen, confirm, and verify only the trip is added. Workouts stay on their existing dates.
3. Under **Manage availability**, set the number of full days you want between hard workouts and choose any protected rest weekdays. Save and reopen the screen. A blank spacing value means unknown. Zero means you require no full day between hard workouts. **No protected rest days** is an explicit preference. Saving these values records constraints for future planning and leaves scheduled workouts as they are.
4. To include availability in live weekly planning replies, turn on **Availability sharing** and save. Only the weekly planning topic includes shared pool days, work travel access, and up to six upcoming or ongoing confirmed trips. Turn off sharing to exclude this structured availability from future requests. Sending details directly in a chat message follows the normal chat disclosure.
5. Check that a second account starts with its own settings and cannot see the first account’s trips.

## Confirm phase and week for an existing plan

1. Open **Coach → Current plan position**. If several plans are active, choose the one you want to update. The card shows the plan name and version.
2. Select the phase you have reached and enter a Monday and the plan week number on that date. For a synthetic later-week test, use your current planning week as the anchor and enter week 8. Save and reload to verify the confirmed phase, anchor and calculated week.
3. Change the position in a second signed-in session. Check that the first session must reload before saving different values. Also confirm that position edits preserve workout dates, workout history and the plan revision number.
4. Check that a second athlete cannot read or edit the first athlete's position.
