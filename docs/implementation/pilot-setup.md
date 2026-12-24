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
