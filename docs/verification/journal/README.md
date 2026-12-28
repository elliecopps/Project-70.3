# Training journal visual review

The upper row shows each design reference, with planned clock times removed to match the date-only requirement. The lower row shows the corresponding production Expo screen from a Chromium build at 390 × 844. The athlete, workouts and service responses are fictional.

- [Five tabs](tabs.jpg)
- [Swim, bike, run and strength details](workouts.jpg)
- [Sign-in, account, Calendar move and Coach confirmation](decisions.jpg)

The review compares hierarchy, primary actions, readability and interaction states. Figures in the app come from the fixture's records and include only known measurements. Separate labels and navigation in the app sometimes differ from the reference to reflect actual available actions.

Chromium also checked all five tabs at 320 and 430 px. The walkthrough verified that Calendar cancel writes nothing, a confirmed day move updates Today, and Coach writes exactly once after explicit confirmation. Account links opened the race goal, training access and privacy screens. The Progress chart was visible before the recording action, and both destination-week buttons fit inside the move dialog.

Browser verification uses intercepted Supabase responses. Database authorization and migration checks run separately. Native iOS and Android rendering, assistive technology and device delivery require device testing.
