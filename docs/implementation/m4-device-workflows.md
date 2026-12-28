# Watch and Strava workflows

A planned workout is a prescription with ordered steps. An activity file is a record of what happened. The app keeps those as separate records. An athlete can confirm a match after reviewing an imported activity in Progress.

The [owner test guide](device-owner-test-guide.md) has a sample activity file, hosted Supabase checks, and provider access requirements.

## Test the manual workflow

1. Apply the activity-source migrations `20261229000100` and `20261229000200` to the test Supabase project. Sign in using the app's existing Supabase configuration. No Garmin, Strava, or OpenAI key is needed for these file workflows.
2. In **Progress → Import an activity file**, choose an original recorded `.fit` or `.tcx` file up to 10 MB. Review the sport, recorded start, time, and any distance before confirming a Calendar match or saving the activity as unplanned. One running, cycling, or swimming activity per file is supported. FIT time includes pauses. TCX time is the sum of recorded lap times. GPX and multisport files are out of scope.
3. Check the confirmed destination and source label in Progress. An unplanned activity can still be matched from its activity card. Use **Add feedback for imported activity** to record an optional check-in. The import stores summary fields only. The source file, GPS trackpoints, and device details are discarded. The coach excludes imported activities from its current context.
4. In **Calendar**, open a saved run or ride with structured time- or distance-based steps and use **Download FIT file** on web. The download is a planned workout. A watch acceptance test still needs to verify that a supported transfer method makes that workout appear on the Forerunner 255 with the expected steps.

## Garmin Forerunner 255

There are two delivery paths to evaluate. A structured FIT workout can be downloaded as a file where each step can be represented. Loading it on a watch depends on the Forerunner model and its documented file transfer support. An automatic delivery flow through Garmin Connect requires approved access to the Garmin Training API and a test account with the target device. The Forerunner 255 is the first device target. Transfer and execution on that device have not been verified.

- [Garmin Training API](https://developer.garmin.com/gc-developer-program/training-api/)
- [FIT workout file reference](https://developer.garmin.com/fit/file-types/workout/)
- [Garmin device manuals](https://www.garmin.com/en-US/manuals/)

## Strava

Evaluate Strava as a source of completed activities. Confirm current API terms, OAuth scopes, request limits, and athlete data rules before implementing live access. The Strava developer and terms pages returned HTTP 403 from the development environment. If your original Strava export is FIT or TCX, use the manual import above. No Strava credentials are needed for manual files.

The proposed connected flow is server authorization, fetch the minimum permitted summary, match by account and provider activity ID, and let the athlete review the workout match. Disconnect and provider removal need defined behavior before a live pilot. Imported fields and routes should stay within the permissions and data use approved for the integration.

- [Strava API authentication](https://developers.strava.com/docs/authentication/)
- [Strava API Agreement](https://www.strava.com/legal/api)
