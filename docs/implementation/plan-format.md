# Bring your own plan

Ask ChatGPT to convert your plan to the JSON below, using your dates, IANA timezone and workout instructions. Review its output carefully: the app validates structure, not training safety. Each distinct import adds workouts; it does not replace an earlier plan. Retrying the identical plan name and JSON returns the existing plan without adding workouts or overwriting edits. The Calendar preview shows every step and requires confirmation. When a workout matches a loaded Calendar date, sport and timezone, or repeats a start slot in the file, review the possible duplicates before choosing to append. These matches do not account for duration or changes from another device. Maximum 366 workouts per import, 100 steps per workout and 1 MB text.

```json
{
  "name": "Example personal plan",
  "workouts": [
    {
      "title": "Easy technique swim",
      "sport": "swim",
      "date": "2027-01-05",
      "time": "07:00",
      "timeZone": "America/Chicago",
      "steps": [
        {
          "id": "main",
          "label": "Easy intervals",
          "distanceMeters": 50,
          "repeats": 4,
          "restSeconds": 20,
          "instruction": "Swim two lengths in a 25 m pool. Rest 20 seconds after each 50 m."
        }
      ]
    }
  ]
}
```

Sports: swim, bike, run, strength. Steps require unique IDs, labels and instructions. Optional positive distances are meters and durations are minutes; repeats are positive integers and rests are nonnegative seconds. Dates and times are local to the specified timezone. Completed activities are separate and are never imported as planned workouts. The example above is fabricated and is not automatically installed for any athlete.
