# M0 screen verification

Today and Calendar interaction coverage lives in `tests/calendar.test.tsx`. It checks workout expansion, rescheduling cancellation, confirmation, and shared session updates. CI runs the interaction suite and a static web export.

Cloud Chromium captures are being attempted at a 390 × 844 viewport. Native iOS and Android simulator/device checks still need to be run outside this cloud environment.
