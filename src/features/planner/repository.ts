import { z } from "zod";
import { backend } from "../../lib/supabase";
import {
  Goal,
  goalSchema,
  PlanImport,
  SessionRow,
  sessionRowSchema,
  WorkoutInput,
  workoutInputSchema,
  planImportSchema,
} from "./schema";
async function ownerId() {
  const { data, error } = await backend().auth.getUser();
  if (error || !data.user) throw new Error("Sign in again to continue.");
  return data.user.id;
}
export async function loadPlanner() {
  const id = await ownerId();
  const [sessions, goals] = await Promise.all([
    loadSessions(id),
    backend()
      .from("race_goals")
      .select("*")
      .eq("user_id", id)
      .eq("is_primary", true)
      .maybeSingle(),
  ]);
  if (goals.error) throw new Error("Could not load training data.");
  return {
    sessions,
    goal: goals.data ? goalSchema.parse(goals.data) : null,
  };
}
async function loadSessions(id: string) {
  const rows: SessionRow[] = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await backend()
      .from("planned_sessions")
      .select("*")
      .eq("user_id", id)
      .order("id")
      .range(offset, offset + 499);
    if (error) throw error;
    const page = z.array(sessionRowSchema).parse(data);
    rows.push(...page);
    if (page.length < 500) return rows;
  }
}
function row(input: WorkoutInput) {
  return {
    title: input.title,
    sport: input.sport,
    scheduled_date: input.date,
    scheduled_time: input.time,
    time_zone: input.timeZone,
    workout_steps: input.steps,
  };
}
export async function addWorkout(value: WorkoutInput) {
  const input = workoutInputSchema.parse(value);
  const { data, error } = await backend()
    .from("planned_sessions")
    .insert({ ...row(input), user_id: await ownerId() })
    .select()
    .single();
  if (error) throw error;
  return sessionRowSchema.parse(data);
}
export async function importPlan(value: PlanImport) {
  const input = planImportSchema.parse(value);
  const { error } = await backend().rpc("import_training_plan", {
    p_name: input.name,
    p_sessions: input.workouts.map(row),
  });
  if (error) throw error;
}
export async function saveGoal(value: Omit<Goal, "id">, id?: string) {
  const input = goalSchema.omit({ id: true }).parse(value);
  const query = id
    ? backend().from("race_goals").update(input).eq("id", id)
    : backend()
        .from("race_goals")
        .insert({ ...input, is_primary: true, user_id: await ownerId() });
  const { data, error } = await query.select().single();
  if (error) throw error;
  return goalSchema.parse(data);
}
export async function moveWorkout(
  session: SessionRow,
  date: string,
  time: string | null,
) {
  const input = z
    .object({
      date: workoutInputSchema.shape.date,
      time: z
        .string()
        .regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d([.][0-9]{1,6})?)?$/)
        .nullable(),
    })
    .parse({ date, time });
  const { data, error } = await backend().rpc(
    "reschedule_planned_session_checked",
    {
      p_session_id: session.id,
      p_expected_date: session.scheduled_date,
      p_expected_time: session.scheduled_time,
      p_expected_time_zone: session.time_zone,
      p_scheduled_date: input.date,
      p_scheduled_time: input.time,
      p_time_zone: session.time_zone,
    },
  );
  if (error) throw error;
  return sessionRowSchema.parse(data);
}

export async function editWorkout(
  session: SessionRow,
  title: string,
  steps: unknown,
  status: "planned" | "skipped",
) {
  const { stepsSchema } = await import("./schema");
  const input = {
    title: workoutInputSchema.shape.title.parse(title),
    workout_steps: stepsSchema.parse(steps),
    status,
  };
  const { data, error } = await backend()
    .from("planned_sessions")
    .update(input)
    .eq("id", session.id)
    .select()
    .single();
  if (error) throw error;
  return sessionRowSchema.parse(data);
}
export async function undoMove(sessionId: string) {
  const { data, error } = await backend().rpc("undo_session_move", {
    p_session_id: sessionId,
  });
  if (error) throw error;
  return sessionRowSchema.parse(data);
}
