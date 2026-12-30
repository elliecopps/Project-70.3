import { z } from "zod";
import { backend } from "../../lib/supabase";
import { baselineInputSchema, Baseline } from "../baseline/model";
import { todayInZone, mondayOf, shiftDate } from "../planner/schema";
import { availabilitySchema, workTripSchema } from "../availability/model";
import {
  calendarWeek,
  initialPlanWorkoutSchema,
  guidedMissingInformation,
  initialPlanReviewSchema,
  linkedPlanSchema,
  parsePosition,
  resolveReviewWeeks,
  summarizeAvailability,
  validateReviewInputs,
} from "./model";

const baselineRowSchema = z.object({
  payload: z.unknown(),
  revision: z.number().int().positive(),
  updated_at: z.iso.datetime({ offset: true }),
});
const goalSchema = z.object({
  name: z.string().trim().min(1).max(120),
  race_date: z.iso.date(),
  distance_label: z.string().trim().min(1).max(80),
});

export async function loadInitialPlanReview(ownerId: string, timeZone: string) {
  const owner = validateReviewInputs(ownerId, timeZone);

  const { data: baselineData, error: baselineError } = await backend()
    .from("athlete_baselines")
    .select("payload,revision,updated_at")
    .eq("user_id", owner.ownerId)
    .maybeSingle();
  if (baselineError) throw new Error("Could not load your planning baseline.");
  if (!baselineData)
    return initialPlanReviewSchema.parse({ kind: "missing_baseline" });

  const row = baselineRowSchema.parse(baselineData);
  const payload = baselineInputSchema.parse(row.payload);
  const baseline: Baseline = { ...payload, revision: row.revision };
  if (baseline.source === "guided")
    return loadGuided(owner.ownerId, owner.timeZone, baseline, row.updated_at);
  return loadExistingPlan(
    owner.ownerId,
    owner.timeZone,
    baseline,
    row.updated_at,
  );
}

async function loadGuided(
  ownerId: string,
  timeZone: string,
  baseline: Baseline,
  baselineUpdatedAt: string,
) {
  const [goalResult, availabilityResult, tripsResult] = await Promise.all([
    backend()
      .from("race_goals")
      .select("name,race_date,distance_label")
      .eq("user_id", ownerId)
      .eq("is_primary", true)
      .maybeSingle(),
    backend()
      .from("training_availability")
      .select(
        "pool_weekdays,work_trip_pool_access,work_trip_bike_access,share_with_coach,hard_workout_spacing_days,protected_rest_weekdays",
      )
      .eq("user_id", ownerId)
      .maybeSingle(),
    backend()
      .from("work_trips")
      .select("id,starts_on,ends_on,pool_access,bike_access")
      .eq("user_id", ownerId)
      .gte("ends_on", todayInZone(timeZone))
      .lte("starts_on", shiftDate(todayInZone(timeZone), 90))
      .order("starts_on", { ascending: true })
      .limit(50),
  ]);
  if (goalResult.error || availabilityResult.error || tripsResult.error)
    throw new Error(
      "Could not load all guided planning context. Refresh and try again.",
    );
  const goal = goalResult.data ? goalSchema.parse(goalResult.data) : null;
  const availability = availabilityResult.data
    ? availabilitySchema.parse(availabilityResult.data)
    : null;
  const trips = z.array(workTripSchema).parse(tripsResult.data);
  const tripSummary = summarizeTrips(trips);
  const recurringSummary = summarizeAvailability(availability);
  const availabilitySummary =
    [recurringSummary, tripSummary]
      .filter((value): value is string => value !== null)
      .join(" · ") || null;
  return initialPlanReviewSchema.parse({
    kind: "guided",
    baseline: payloadOnly(baseline),
    baselineUpdatedAt,
    goal,
    availabilitySummary,
    missingInformation: guidedMissingInformation(
      baseline,
      goal,
      availabilityHasKnownInformation(availability) || trips.length > 0,
    ),
  });
}

async function loadExistingPlan(
  ownerId: string,
  timeZone: string,
  baseline: Baseline,
  baselineUpdatedAt: string,
) {
  const planId = z.uuid().parse(baseline.planId);
  const { data: planData, error: planError } = await backend()
    .from("training_plans")
    .select("id,name,version,status")
    .eq("user_id", ownerId)
    .eq("id", planId)
    .maybeSingle();
  if (planError)
    throw new Error("Could not load the plan linked to your baseline.");
  const plan = planData ? linkedPlanSchema.parse(planData) : null;
  const linkState = !plan
    ? "missing"
    : plan.status === "archived"
      ? "archived"
      : plan.status !== "active"
        ? "not_active"
        : "ready";

  let position: ReturnType<typeof parsePosition> | null = null;
  if (plan?.status === "active") {
    const { data, error } = await backend()
      .from("training_plan_positions")
      .select("*")
      .eq("user_id", ownerId)
      .eq("training_plan_id", planId)
      .maybeSingle();
    if (error)
      throw new Error(
        "Could not load the confirmed phase and week for the linked plan.",
      );
    position = data ? parsePosition(data) : null;
    if (position && !position.success)
      throw new Error(
        "The linked plan position could not be verified. Review it in Current plan position.",
      );
  }
  const today = todayInZone(timeZone);
  const currentStart = mondayOf(today);
  const resolved = position?.success
    ? resolveReviewWeeks(today, position.data)
    : null;
  const currentWeek = resolved?.currentWeek ?? calendarWeek(currentStart);
  const nextWeek =
    resolved?.nextWeek ?? calendarWeek(shiftDate(currentStart, 7));
  const [current, next] =
    plan?.status === "active"
      ? await Promise.all([
          loadWorkouts(
            ownerId,
            planId,
            currentWeek.startDate,
            currentWeek.endDate,
          ),
          loadWorkouts(ownerId, planId, nextWeek.startDate, nextWeek.endDate),
        ])
      : [[], []];
  const missingInformation: string[] = [];
  if (!plan) missingInformation.push("the exact linked plan is unavailable");
  else if (plan.status !== "active")
    missingInformation.push("the linked plan is not active");
  if (plan?.status === "active" && (!position || !position.success))
    missingInformation.push("athlete-confirmed phase and week anchor");
  return initialPlanReviewSchema.parse({
    kind: "existing_plan",
    baseline: payloadOnly(baseline),
    baselineUpdatedAt,
    plan,
    linkState,
    positionState: position && position.success ? "ready" : "missing",
    phase: position && position.success ? position.data.phase : null,
    currentWeek,
    nextWeek,
    workouts: { current, next },
    missingInformation,
  });
}

async function loadWorkouts(
  ownerId: string,
  planId: string,
  from: string,
  to: string,
) {
  const { data, error } = await backend()
    .from("planned_sessions")
    .select("id,title,sport,scheduled_date,status,training_plan_id")
    .eq("user_id", ownerId)
    .eq("training_plan_id", planId)
    .gte("scheduled_date", from)
    .lte("scheduled_date", to)
    .order("scheduled_date", { ascending: true });
  if (error)
    throw new Error("Could not load all planned workouts for the linked plan.");
  const rows = z.array(initialPlanWorkoutSchema).parse(data);
  if (rows.some((row) => row.training_plan_id !== planId))
    throw new Error("A workout did not match the exact linked plan.");
  return rows;
}

function summarizeTrips(trips: z.infer<typeof workTripSchema>[]) {
  if (!trips.length) return null;
  const summary = trips.map((trip) => {
    const pool =
      trip.pool_access === null
        ? "pool access unknown"
        : trip.pool_access
          ? "pool access available"
          : "no pool access";
    const bike =
      trip.bike_access === null
        ? "bike access unknown"
        : trip.bike_access
          ? "bike access available"
          : "no bike access";
    return `Travel ${trip.starts_on} to ${trip.ends_on}: ${pool}, ${bike}`;
  });
  return summary.join("; ");
}

function payloadOnly(baseline: Baseline) {
  const { revision: _revision, ...payload } = baseline;
  return baselineInputSchema.parse(payload);
}

function availabilityHasKnownInformation(
  value: z.infer<typeof availabilitySchema> | null,
) {
  return (
    value !== null &&
    (value.pool_weekdays !== null ||
      value.work_trip_pool_access !== null ||
      value.work_trip_bike_access !== null ||
      value.protected_rest_weekdays !== null ||
      value.hard_workout_spacing_days !== null)
  );
}
