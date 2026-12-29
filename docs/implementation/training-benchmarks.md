# Training benchmarks and workout references

Open **Account settings → Performance benchmarks** in the connected app. Enter a dated run result, a timed pool swim or a tested cycling FTP. Use measured distance and elapsed time for a continuous run or swim. Use the pool length from the test itself. Record the FTP from the test result in watts. Ordinary training averages and imported files stay in Progress.

| Result    | Display calculation                                                                       |
| --------- | ----------------------------------------------------------------------------------------- |
| Run       | Elapsed seconds × 1,000 ÷ distance in meters, rounded to the nearest second per kilometer |
| Pool swim | Elapsed seconds × 100 ÷ distance in meters, rounded to the nearest second per 100 meters  |
| Bike      | Athlete-entered tested FTP in watts                                                       |

Open an upcoming or unlogged planned workout and choose **Show benchmark reference**. It shows the latest result for that sport when the observation is at most 42 days old, inclusive, in the athlete's training timezone. The limit is a conservative display rule for this pilot. It does not estimate a change in fitness. For older or missing results, use the workout's written effort or target. The benchmark's pool length describes that test, even if the planned workout is in a different pool.

Benchmark records are private, athlete-entered observations. The screen loads the 20 most recent results per sport and shows new results as you save them. Saving a result never changes existing workout instructions, calendar dates, authorship permissions, recorded activities or FIT export. Current FIT support and restrictions are described in the [Garmin export guide](garmin-fit-export.md). Benchmarks are deleted with the account and remain outside the current versioned training download.

## Release boundary

The deterministic reference calculation is versioned separately from the observation. A race or test average gives a comparable unit and does not identify a training zone or a sustainable workout target. Before numerical target suggestions launch, the next planning changes need qualified endurance-coach review of the discipline-specific rules, exclusions, and examples in the [evidence and release gates](adaptive-planning-evidence.md). An approved target needs its own provenance, and draft and approval must both enforce the athlete's sport permission and preserve existing protected targets.

## Test with a private account

Apply the benchmark migration after the baseline migration. Save a synthetic 5,000 m run in 25 minutes, a 400 m pool swim in eight minutes, and a tested FTP of 205 W. Check for 5:00/km, 2:00/100 m, and 205 W respectively. Save a result dated 43 days ago to check that it remains logged without being shown as a current workout reference. Open a matching workout and verify its existing instructions and available export are unchanged. Sign in as a second test athlete and confirm that the first account's benchmarks are absent.

The [mobile web captures](../verification/training-benchmarks.jpg) show entry, save review, and a workout reference using synthetic data. Native keyboard and screen-reader behavior and physical FIT transfer remain open for device testing.
