# Local Garmin workout FIT export

Workout details can download a workout `.fit` file in the browser. On desktop, use the browser download and follow the workout file transfer instructions for your exact watch model. A Garmin Connect activity upload is a different workflow. On mobile web, the browser may save the file to Downloads or offer the operating system share sheet; the exact flow depends on the browser. The app does not sync a workout to a phone, call Garmin Connect endpoints, or verify compatibility with a physical device.

The first slice exports planned run and bike sessions with at most 50 steps. Every step must have exactly one explicit `durationMinutes` or `distanceMeters`; Repeats without recovery expand into individual work steps; positive rest is currently rejected because the plan does not specify exactly where to place it. Steps include their label and instruction in FIT fields when available. Every step has an open target. No pace, heart rate, power, or other target is inferred. The file carries the workout structure and its creation time; scheduled delivery is separate. FIT file identity uses the development manufacturer value and product zero.

The encoder and independent round-trip parser use `fit-file-parser@7.2.0` (MIT). It supplies profile-agnostic wire writing; this adapter owns the FIT message and enum mapping.
