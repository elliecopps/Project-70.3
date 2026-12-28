# Bring your own plan

Ask ChatGPT to convert your plan to the JSON below, using your dates, IANA timezone and workout instructions. Planned workouts are scheduled by local date; start times are not collected or stored. The optional legacy `time` property is accepted and validated for older plan JSON, then ignored. Review output carefully: the app validates structure, not training safety. Each distinct import adds workouts; it does not replace an earlier plan. Retrying the identical plan name and JSON returns the existing plan without adding workouts or overwriting edits. The Calendar preview shows every step and requires confirmation. When a workout matches a loaded Calendar date, sport and timezone, or repeats that date/sport/timezone in the file, review the possible duplicate before choosing to append. Multiple workouts may be scheduled on one date. These matches do not account for duration or changes from another device. Maximum 366 workouts per import, 100 steps per workout and 1 MB text.

```json
{
  "name": "Example personal plan",
  "workouts": [
    {
      "title": "Easy technique swim",
      "sport": "swim",
      "date": "2027-01-05",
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

Sports: swim, bike, run, strength. Steps require unique IDs, labels and instructions. Optional positive distances are meters and durations are minutes; repeats are positive integers and rests are nonnegative seconds. Dates are local to the specified timezone. Completed activities retain their actual timestamps and are separate from planned workouts. The example above is fabricated and is not automatically installed for any athlete.
