import { z } from "zod";
import { backend } from "../../lib/supabase";
import { SessionRow, sportSchema, todayInZone, shiftDate } from "./schema";
import { timeZoneSchema } from "../account/model";
export const activityInputSchema = z.object({
  planned_session_id: z.uuid().nullable(),
  sport: sportSchema,
  started_at: z.iso.datetime({ offset: true }),
  time_zone: timeZoneSchema,
  elapsed_seconds: z.number().int().positive().max(604800),
  distance_meters: z.number().positive().max(1000000).nullable(),
  notes: z.string().max(2000).nullable(),
  source: z.enum(["manual", "tcx", "fit"]).default("manual"),
  reported_fatigue: z.enum(["usual", "unusually_tired"]).nullish(),
  reported_pace_target: z.enum(["met", "missed", "no_target"]).nullish(),
  reported_effort: z.enum(["easier", "as_expected", "harder"]).nullish(),
  reported_discomfort: z.enum(["none", "mild", "moderate", "severe"]).nullish(),
});
export const activitySchema = activityInputSchema.extend({ id: z.uuid() });
export type ActivityInput = z.infer<typeof activityInputSchema>;
export type Activity = z.infer<typeof activitySchema>;

/** Planned workouts available to match by sport and the activity's local date. */
export function matchingPlannedSessions(
  sessions: SessionRow[],
  activities: Activity[],
  sport: ActivityInput["sport"],
  startedAt: string,
) {
  return sessions.filter(
    (session) =>
      session.status === "planned" &&
      session.sport === sport &&
      todayInZone(session.time_zone, new Date(startedAt)) ===
        session.scheduled_date &&
      !activities.some(
        (activity) => activity.planned_session_id === session.id,
      ),
  );
}

export async function loadActivities() {
  const {
    data: { user },
    error: authError,
  } = await backend().auth.getUser();
  if (!user || authError) throw new Error("Sign in again");
  const result: Activity[] = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await backend()
      .from("completed_activities")
      .select("*")
      .eq("user_id", user.id)
      .order("id")
      .range(offset, offset + 499);
    if (error) throw error;
    const page = z.array(activitySchema).parse(data);
    result.push(...page);
    if (page.length < 500) return result;
  }
}
export async function recordActivity(value: ActivityInput) {
  return insertActivity(
    activityInputSchema.parse(value),
    await activityOwner(),
  );
}

async function activityOwner() {
  const {
    data: { user },
    error: authError,
  } = await backend().auth.getUser();
  if (!user || authError) throw new Error("Sign in again");
  return user.id;
}

async function insertActivity(input: ActivityInput, owner: string) {
  const { data, error } = await backend()
    .from("completed_activities")
    .insert({ ...input, user_id: owner })
    .select()
    .single();
  if (error) throw error;
  return activitySchema.parse(data);
}

export async function recordImportedActivity(value: ActivityInput) {
  const input = activityInputSchema.parse(value);
  const requestedSessionId = input.planned_session_id;
  // Use the guarded link RPC after inserting the actual. Direct activity inserts
  // do not validate session sport/date/status and must not establish a link.
  const unlinkedInput = { ...input, planned_session_id: null };
  const owner = await activityOwner();
  let activity: Activity;
  let outcome: "saved" | "existing" | "conflict";
  try {
    activity = await insertActivity(unlinkedInput, owner);
    outcome = "saved";
  } catch (insertError) {
    const { data, error } = await backend()
      .from("completed_activities")
      .select("*")
      .eq("user_id", owner)
      .eq("sport", input.sport)
      .eq("started_at", input.started_at)
      .maybeSingle();
    if (error || data === null) throw insertError;

    activity = activitySchema.parse(data);
    const distance = unlinkedInput.distance_meters;
    // PostgreSQL stores distance to two decimal places.
    const storedDistance =
      distance === null
        ? null
        : Math.round((distance + Number.EPSILON * distance) * 100) / 100;
    const matches =
      activity.source === unlinkedInput.source &&
      activity.elapsed_seconds === unlinkedInput.elapsed_seconds &&
      activity.distance_meters === storedDistance;
    outcome = matches ? "existing" : "conflict";
    if (outcome === "conflict") return { activity, outcome } as const;
  }

  if (requestedSessionId && activity.planned_session_id === null) {
    try {
      activity = await linkActivityToSession(activity.id, requestedSessionId);
    } catch (cause) {
      throw new ImportedActivityLinkError(activity, requestedSessionId, {
        cause,
      });
    }
  }
  return { activity, outcome } as const;
}

export class ImportedActivityLinkError extends Error {
  constructor(
    readonly activity: Activity,
    readonly sessionId: string,
    options?: { cause?: unknown },
  ) {
    super(
      "Activity was saved, but its Calendar match was not confirmed.",
      options,
    );
    this.name = "ImportedActivityLinkError";
  }
}

export async function linkActivityToSession(
  activityId: string,
  sessionId: string,
) {
  const { data, error } = await backend().rpc("link_activity_to_session", {
    p_activity_id: z.uuid().parse(activityId),
    p_session_id: z.uuid().parse(sessionId),
  });
  if (error) throw error;
  return activitySchema.parse(data);
}
export async function unlinkActivityFromSession(
  activityId: string,
  expectedSessionId: string,
) {
  const { data, error } = await backend().rpc("unlink_activity_from_session", {
    p_activity_id: z.uuid().parse(activityId),
    p_expected_session_id: z.uuid().parse(expectedSessionId),
  });
  if (error) throw error;
  return activitySchema.parse(data);
}
export function activitiesAsOf(
  activities: Activity[],
  asOf: Date = new Date(),
) {
  return activities.filter((activity) => new Date(activity.started_at) <= asOf);
}

export function activitiesInWeek(
  activities: Activity[],
  week: string,
  zone: string,
  asOf: Date = new Date(),
) {
  const end = shiftDate(week, 7);
  return activitiesAsOf(activities, asOf).filter((activity) => {
    const day = todayInZone(zone, new Date(activity.started_at));
    return day >= week && day < end;
  });
}

export function weeklyTrainingRecord(
  sessions: SessionRow[],
  activities: Activity[],
  week: string,
  zone: string,
  asOf: Date = new Date(),
) {
  const end = shiftDate(week, 7);
  const linked = new Map(
    activitiesAsOf(activities, asOf).flatMap((activity) =>
      activity.planned_session_id
        ? [[activity.planned_session_id, activity] as const]
        : [],
    ),
  );
  const weekActivities = activitiesInWeek(activities, week, zone, asOf);
  return {
    sessions: sessions
      .filter(
        (session) =>
          session.scheduled_date >= week && session.scheduled_date < end,
      )
      .map((session) => ({ session, activity: linked.get(session.id) })),
    activities: weekActivities,
    unlinkedActivities: weekActivities.filter(
      (activity) => activity.planned_session_id === null,
    ),
  };
}

export async function updateActivityFeedback(
  activityId: string,
  feedback: Pick<
    ActivityInput,
    | "reported_fatigue"
    | "reported_pace_target"
    | "reported_effort"
    | "reported_discomfort"
  >,
  expected: Pick<
    ActivityInput,
    | "reported_fatigue"
    | "reported_pace_target"
    | "reported_effort"
    | "reported_discomfort"
  >,
) {
  const { data, error } = await backend().rpc("update_activity_feedback", {
    p_activity_id: z.uuid().parse(activityId),
    p_reported_fatigue: feedback.reported_fatigue ?? null,
    p_reported_pace_target: feedback.reported_pace_target ?? null,
    p_reported_effort: feedback.reported_effort ?? null,
    p_reported_discomfort: feedback.reported_discomfort ?? null,
    p_expected_fatigue: expected.reported_fatigue ?? null,
    p_expected_pace_target: expected.reported_pace_target ?? null,
    p_expected_effort: expected.reported_effort ?? null,
    p_expected_discomfort: expected.reported_discomfort ?? null,
  });
  if (error) throw error;
  return activitySchema.parse(data);
}
export function weeklyTotals(
  sessions: SessionRow[],
  activities: Activity[],
  week: string,
  zone: string,
  asOf: Date = new Date(),
) {
  const end = shiftDate(week, 7);
  const weekActivities = activitiesInWeek(activities, week, zone, asOf);
  return sportSchema.options.map((sport) => {
    const planned = sessions.filter(
      (s) =>
        s.sport === sport &&
        s.status === "planned" &&
        s.scheduled_date >= week &&
        s.scheduled_date < end,
    );
    const actual = weekActivities.filter(
      (activity) => activity.sport === sport,
    );
    return {
      sport,
      plannedCount: planned.length,
      completedCount: actual.length,
      plannedMeters: planned.reduce(
        (n, s) =>
          n +
          s.workout_steps.reduce(
            (sum, step) =>
              sum + (step.distanceMeters ?? 0) * (step.repeats ?? 1),
            0,
          ),
        0,
      ),
      plannedSeconds: planned.reduce(
        (n, s) =>
          n +
          s.workout_steps.reduce(
            (sum, step) =>
              sum + (step.durationMinutes ?? 0) * 60 * (step.repeats ?? 1),
            0,
          ),
        0,
      ),
      actualMeters: actual.reduce((n, a) => n + (a.distance_meters ?? 0), 0),
      actualSeconds: actual.reduce((n, a) => n + a.elapsed_seconds, 0),
      missingDistances: actual.filter((a) => a.distance_meters === null).length,
    };
  });
}
export async function deleteActivity(id: string) {
  const { data, error } = await backend()
    .from("completed_activities")
    .delete()
    .eq("id", z.uuid().parse(id))
    .select("id");
  if (error || data?.length !== 1) throw new Error("Could not delete activity");
}
