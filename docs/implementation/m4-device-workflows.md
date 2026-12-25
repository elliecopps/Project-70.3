# Watch and Strava workflows

A planned workout is a prescription with ordered steps. An activity file is a record of what happened. The app keeps those as separate records. An athlete can confirm a match after reviewing an imported activity in Progress.

## Garmin Forerunner

There are two delivery paths to evaluate. A structured FIT workout can be downloaded as a file where each step can be represented. Loading it on a watch depends on the Forerunner model and its documented file transfer support. An automatic delivery flow through Garmin Connect requires approved access to the Garmin Training API and a test account with the target device. A file download by itself does not confirm delivery.

- [Garmin Training API](https://developer.garmin.com/gc-developer-program/training-api/)
- [FIT workout file reference](https://developer.garmin.com/fit/file-types/workout/)
- [Garmin device manuals](https://www.garmin.com/en-US/manuals/)

## Strava

Evaluate Strava as a source of completed activities. Confirm current API terms, OAuth scopes, request limits, and athlete data rules before implementing live access. The Strava developer and terms pages returned HTTP 403 from the development environment. No Strava credentials are needed for manual files.

The proposed connected flow is server authorization, fetch the minimum permitted summary, match by account and provider activity ID, and let the athlete review the workout match. Disconnect and provider removal need defined behavior before a live pilot. Imported fields and routes should stay within the permissions and data use approved for the integration.

- [Strava API authentication](https://developers.strava.com/docs/authentication/)
- [Strava API Agreement](https://www.strava.com/legal/api)
