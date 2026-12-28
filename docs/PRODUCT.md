# Product requirements — Project 70.3

## Vision
Mobile endurance training app with a personal AI coach that understands workout history, current goals, schedule constraints and food availability. Simple enough to open daily; motivational features are supportive rather than distracting. First athlete is training for an Ironman 70.3 on 2027-06-13. Future athletes upload their own plans/goals for other race distances.

## Five tabs
1. **Today:** countdown/progress to race, upcoming workouts, workout details, fuel reminders, completion/reporting and useful highlights.
2. **Calendar:** weekly/monthly schedule; tap or drag to move workouts by training day; add, edit, skip or swap; availability/travel; plan vs actual; ask AI to propose a rearrangement for approval. A planned workout has a local date in its training timezone. Athletes choose when during that day to train. Recorded activities keep their actual start timestamps. Expanded workout cards include exact intervals and beginner explanations.
3. **Progress:** completed mileage/duration trends, swim pace and continuous distance, bike FTP/power, run mileage, fitness benchmarks, race projections with ranges/assumptions/confidence, progress toward scenic route/distance challenges, personal bests and phase-based milestones. Example virtual challenges: swim English Channel 34 km, cumulative 26.2-mi run equivalents, scenic cycling milestones. Use actual data only; label examples as simulated.
4. **Nutrition:** import weekly catered lunch/dinner menu by paste/image/file; record eating-out and travel plans; manage pantry/fridge/freezer with quantity and date; suggest meals and shopping that use existing foods first and require minimal fresh food purchasing, preferably food lasting 14+ days when correctly stored; pair recommendations with planned exercise, before/during/after fueling and hydration; quick confirmed consumption logging, not mandatory calorie counting.
5. **Coach:** four conversations — Technique & Questions, Workout Log & Feedback, Weekly Planning & Review, Nutrition & Fueling. Separate histories but shared structured athlete context; targeted quick-answer assessment forms, not repetitive fixed questionnaires.

## Workout imports
Favor Garmin → Strava sync → app via Strava OAuth if permitted; support manual FIT/TCX/GPX uploads as fallback, verify what each format contains, deduplicate by provider activity id and timestamps. Metrics when present: sport, elapsed/moving time, distance, laps/splits, pace, HR, power, cadence, elevation. Missing metrics should be asked about rather than invented. Post-activity questions vary by type and available measurements.

When an imported activity has a likely planned match, open a short review with the recorded metrics, the proposed workout match, and optional fatigue or pace feedback. Let the athlete confirm, change, or leave the match unlinked. Keep manual logging available for sessions without an import.

## Coaching workflows
- Daily reporting reminders only for scheduled workouts not yet recorded, with user-selected time and notification preferences.
- Short adaptive Saturday review collects missing activities, fatigue, discomfort, availability and progress.
- Sunday assesses adherence, evidence, load, FTP/swim benchmarks and upcoming commitments; proposes a challenging but appropriate next week. Athlete can revise and explicitly approve updates. Preserve change history.
- User's own run workouts are recorded/reviewed; weekly scheduling only.
- Race projections built from measured data and transparent established models, never LLM guesses. Signal missing inputs and uncertainty. Distinguish target from projected finish.

## Multiuser
Invite-only at first. Each user gets profile, goals, race events, plan upload with parsing + confirmation, athlete-scoped history, AI conversations, provider accounts, food inventory and permissions. Future self-service sign-up. Data export/delete and consent controls.

## Product quality
Fast daily flow; accessible contrast and touch targets; offline/manual log draft support; no noisy or guilt-based streaks; recovery counts; empty/loading/error states; notifications opt-in.
