# M2 coaching delivery

M2 is split into reviewable slices. M2a is conversation and context only; it does not edit training plans or schedules. M2b must add explicit plan lineage, proposals, version history, and athlete-approved application before the coach can change an existing plan. Scheduled weekly automation remains M6.

## M2a — private coaching conversations

The Coach tab offers four distinct topics: Technique & Questions, Workout Log & Feedback, Weekly Planning & Review, and Nutrition & Fueling. The athlete can save and edit their experience/baseline, weekly availability/travel, equipment/facility access, preferences, and recovery constraints. Saved context is athlete-reported, not measured by the app.

Before sending any message or training context to OpenAI, the athlete must enable AI coaching after seeing a disclosure. The function verifies the Supabase JWT and consent, retrieves context with the same athlete-scoped JWT/RLS boundary, loads only the selected conversation's latest 8 messages, and limits context to records relevant to the chosen topic. Imported steps and athlete notes are treated as untrusted text. The function validates the structured reply before storing it; the app cannot insert assistant messages. Each reply records the provider model, input/output token counts, and IDs/timestamps of the context sources; the app displays the model, token counts, and source categories under the reply. A failed provider response leaves the user message saved and retryable. Retries reuse an existing reply when one has already been stored.

An initial server-side quota allows 30 requests per athlete per UTC day. `COACH_DAILY_REQUEST_LIMIT` can be set in Supabase function secrets to a value from 1 through 1000. The default model is `gpt-4.1-mini`; `OPENAI_MODEL` can override it. Output is capped at 800 tokens per request, and the app limits each message to 4,000 characters.

### Configure live replies

1. Apply `supabase/migrations/20261224000100_m2_coaching_memory.sql` after the M1 migrations, or deploy the migration with the linked Supabase CLI.
2. In Supabase project settings, add `OPENAI_API_KEY` as an Edge Function secret. Optionally set `OPENAI_MODEL` and `COACH_DAILY_REQUEST_LIMIT`. Never add these values to `.env.local`, `EXPO_PUBLIC_*`, source control, or a client build.
3. Deploy the `coach` Edge Function from `supabase/functions/coach/` using the Supabase CLI or dashboard. The function also requires its standard Supabase URL, anonymous/publishable key, and service-role key environment values; these remain server-side.
4. Sign in, open Coach, review the data-sharing disclosure, and enable AI coaching. Enter and save context, then try each topic. Confirm replies persist after refresh. Turn off coaching and verify a new message cannot reach the provider. Test a second account and verify it cannot see or continue the first account's conversations or context.
5. To test missing configuration, remove `OPENAI_API_KEY` in a non-production project and verify the app reports setup incomplete and leaves the user message retryable. Do not test this by exposing or pasting a provider secret into the app.

No API key is committed or required by CI. Edge request validation and persistence boundaries are tested with injected dependencies; database tests cover consent, conversation/context isolation, and client inability to write assistant replies. Live OpenAI behavior requires the owner's provider account and secret and is not claimed by mocked tests.

## M2b — weekly recovery review and explicit plan approval

Activity logs can include optional athlete reports about fatigue and pace targets. The Coach tab reviews the current and previous calendar weeks in the profile timezone. Two distinct reports of unusual fatigue or missed pace targets in a week prompt a recovery check-in. That count is a product rule for starting a conversation. It does not estimate fitness, diagnose overtraining, or imply that an unlogged workout was missed.

The initial recovery option drafts a single skip on a future, uncompleted workout the athlete selects from an active plan. The athlete can see the saved source session and proposed change before approving or rejecting. Approval applies the change atomically, keeps the session identifier and history, advances that plan's version, and records before and after states. After an interrupted response, confirming the same approval returns its original applied version without applying the changes again. If the source workout changed before approval, approval fails and the athlete can reject and start over. Rejection preserves the reason, shows it in subsequent reviews and filters rejected sessions from the current draft options. The local check-in and approval flow require no provider key.

See the [private pilot setup](pilot-setup.md) for credentials and a late-week smoke test. The current draft rule offers a bounded recovery option. It cannot author a full week, prescribe new run workouts, infer interval pace from session averages, or pick a scientifically optimal change from incomplete feedback.

### Remaining personalized plan authoring

Build on the athlete's active plan and current training state. A proposal must preserve progression and history, account for completed/missed sessions and context, explain changes and their sources, and ask about missing critical inputs. The athlete can revise, approve, or reject it. Approval must apply the complete proposal atomically as a new plan version; an unapproved proposal cannot mutate the calendar. Add regression tests starting from a later plan week and multi-account privacy tests before enabling this workflow.
