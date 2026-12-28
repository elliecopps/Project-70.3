# Owner test guide: Forerunner 255 and Strava

This guide separates checks that can run with the current app from checks that need provider access or a physical watch. It does not establish Garmin or Strava approval. Keep provider credentials out of the app bundle, repository, screenshots, and issue reports.

## Status at this review

| Area                   | Status                                        | What is established                                                                                                                                                                                                             |
| ---------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Manual activity import | **Available; hosted test pending**            | The app parses one `.fit` or `.tcx` activity up to 10 MB, asks the athlete to review its summary, and saves the summary. It discards the source file and GPS points.                                                            |
| Planned workout file   | **Available; physical-device test pending**   | On web, eligible run and bike sessions can download a FIT workout. This does not deliver it to Garmin Connect or the watch.                                                                                                     |
| Garmin Connect sync    | **Not implemented; partner approval pending** | No Garmin OAuth, Garmin API calls, or automatic watch delivery exists. Garmin Training API access and approval are prerequisites for evaluating that route.                                                                     |
| Strava connection      | **Not implemented; current rules unverified** | No Strava OAuth, activity polling, webhook, or provider token storage exists. The official developer and terms pages could not be fetched from this environment (HTTP tunnel 403).                                              |
| Device behavior        | **Pending**                                   | No Forerunner 255 has been used to validate transfer, workout display, or execution. Do not infer direct file transfer steps from the general Garmin manuals index.                                                             |
| Provider data in AI    | **Not enabled**                               | Current coach context excludes imported activities. Do not add Strava or Garmin data to AI requests until provider terms, athlete consent, retention, and permitted AI use have been reviewed against accessible current terms. |

## What can run now with synthetic data

Use fabricated activity data only. Do not use an athlete's exported activity, route, account, or provider token for this test.

1. Use a separate hosted Supabase test project and a test athlete account. Apply repository migrations in filename order from the branch, including `20261229000100_tcx_activity_source.sql` and `20261229000200_fit_activity_source.sql`.
2. Configure the local app with the test project's Project URL and Publishable key as described in [pilot setup](pilot-setup.md). Never use a service-role key in the app.
3. Start the app and sign in. Open **Progress → Import an activity file**.
4. Create a local text file named `synthetic-run.tcx` with this fabricated, minimal one-lap activity. It has no trackpoints or identifying data:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2">
  <Activities>
    <Activity Sport="Running">
      <Id>2026-01-02T07:00:00Z</Id>
      <Lap StartTime="2026-01-02T07:00:00Z">
        <TotalTimeSeconds>1200</TotalTimeSeconds>
        <DistanceMeters>3000</DistanceMeters>
      </Lap>
    </Activity>
  </Activities>
</TrainingCenterDatabase>
```

5. Choose the file. Check sport, start time, 1,200 seconds, 3,000 m, and display timezone. Confirm a matching workout or choose **Save as unplanned activity to Progress**. Check the confirmation, then try **Add feedback for imported activity**.
6. Import the same file again. Confirm the app reports an existing activity rather than creating a duplicate. Change a summary value in the file while keeping the same sport and start; confirm the conflict is surfaced for review rather than silently overwriting the saved activity.
7. For ownership checks, create a second test athlete and confirm it cannot see the first account's activity. Do not use shared browser sessions; sign out fully between accounts.
8. Create a planned run with explicit time- or distance-based steps and use **Download FIT file** in a web browser. Confirm a `.fit` download is produced. Select that download in the Progress importer and confirm it rejects a planned workout file. Physical transfer and compatibility are checked separately below.

The activity import currently accepts one running, cycling, or swimming activity per FIT/TCX file; GPX and multisport are unsupported. FIT elapsed time includes pauses. TCX time sums recorded lap times. Planned workout export is limited to run and bike sessions with at most 50 steps, each having exactly one explicit duration or distance. Positive rest is rejected. Targets are open; pace, heart rate, and power are not inferred. See [device workflows](m4-device-workflows.md) and [FIT export details](garmin-fit-export.md).

## Strava OAuth and policy gate

The following items are **unverified in this environment**, not assumptions about Strava's current requirements. Before implementing or inviting an owner to connect an account, retrieve and review the live official documentation and record the retrieval date and applicable account/API access tier:

- Which developer accounts and applications are currently eligible, whether access starts with a single athlete, and what review or extended-access approval is required for additional athletes.
- Exact OAuth authorization and token-refresh behavior, the minimum activity scopes for the desired operation, and the consequences of private activity visibility. Do not request write scopes for a read-only import.
- Current rate limits, per-athlete limits, webhook requirements, and API agreement restrictions on storage, display, deletion, derived data, and use with AI/ML systems.
- Whether provider data may be sent to an AI provider at all, and under which consent, purpose, retention, and deletion conditions. Current app coach context excludes imported activities; keep this exclusion until the policy review is complete.

Official references to check directly before a live integration:

- [Strava authentication](https://developers.strava.com/docs/authentication/)
- [Strava API reference](https://developers.strava.com/docs/reference/)
- [Strava API Agreement](https://www.strava.com/legal/api)

The earlier workflow note records HTTP 403 responses for Strava developer and terms pages, and a direct check during this review was also blocked by the network tunnel. Therefore no exact current eligibility, scope, quota, or AI-use rule is claimed here. A test app or successful OAuth screen alone would not establish approval for a multi-athlete pilot.

## Garmin Forerunner 255 gate

The FIT export is a file-generation feature, not a Garmin integration. Garmin's Training API is a separate route and requires Garmin developer-program access/approval. The project has no approved Garmin credentials or account, no Training API client, and no automatic synchronization.

Do not follow generic USB, phone, or manual file-transfer instructions for a Forerunner 255 until the exact watch model/firmware's official manual documents that path. The public manuals index is not sufficient evidence of a supported direct workout-file transfer method, and no such method has been verified here.

Before recording a physical-device result, use an owner-provided Forerunner 255 and its exact firmware. Confirm a supported, documented transfer path first; then record the path, firmware, FIT file fixture/hash, whether the workout appears, step labels/order/durations/distances, target display, and whether it can be started. Mark each observed item separately. Do not report “Garmin sync” based only on downloading the file in a browser.

Official references:

- [Garmin Connect Developer Program overview](https://developer.garmin.com/gc-developer-program/overview/)
- [Garmin Training API](https://developer.garmin.com/gc-developer-program/training-api/)
- [FIT workout file type](https://developer.garmin.com/fit/file-types/workout/)
- [Garmin manuals index](https://www.garmin.com/en-US/manuals/)

These official Garmin pages were not reachable through this environment's network tunnel during this review. Garmin program access, approval scope, and Forerunner 255 transfer behavior remain **pending direct official-source review**.

## Connected integration test sequence (future; not runnable now)

Only start this sequence after the relevant provider approves the app/use and the project has a server-side OAuth design, private token storage, consent/disconnect behavior, deletion handling, and owner-scoped persistence. Do not put provider client secrets or refresh tokens in Expo public environment variables.

1. Use a separate hosted Supabase test project, synthetic plan/activity data, and provider-approved test accounts. Confirm the provider's current test-account rules first.
2. Deploy only the reviewed server-side callback and worker to the test project. Configure provider secrets as server-side Supabase secrets; expose no tokens in app logs, URLs, client responses, or screenshots.
3. Authorize the minimum approved read scope. Verify state/PKCE or the provider-required callback protections, exact redirect URI allowlisting, token exchange server-side, and safe failure for denied consent or expired/revoked tokens.
4. Fetch only fields the approved product flow needs. Persist the provider activity identifier and minimal permitted summary with the authenticated owner. Enforce per-user access at the database boundary and prove account B cannot read, match, disconnect, or delete account A's records.
5. Make sync idempotent across retries and duplicate notifications. Show partial failures honestly; do not mark an activity synced before persistence succeeds. Check provider limits and retry behavior using a small number of requests.
6. Let the athlete review a proposed workout match before linking it. Do not silently change planned sessions. Confirm disconnect stops future fetches and follow the provider's current rules for revoking credentials and deleting provider-derived data.
7. Keep provider data out of AI requests unless the completed policy review explicitly permits the exact use and consent. Recheck the policy before changing coach context.

Until those prerequisites are met, the practical hosted end-to-end test is the synthetic TCX import and web FIT download above. It requires the app's existing Supabase test configuration, not Garmin, Strava, or OpenAI credentials.
