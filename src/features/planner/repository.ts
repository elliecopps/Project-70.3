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
    // Preserve the legacy timestamp in the import RPC payload so its existing
    // fingerprint remains retry compatible; the database always stores null.
    scheduled_time: input.time ?? null,
    time_zone: input.timeZone,
    workout_steps: input.steps,
  };
}
export async function addWorkout(value: WorkoutInput) {
  const input = workoutInputSchema.parse(value);
  const { data, error } = await backend()
    .from("planned_sessions")
    .insert({ ...row(input), scheduled_time: null, user_id: await ownerId() })
    .select()
    .single();
  if (error) throw error;
  return sessionRowSchema.parse(data);
}
export async function importPlan(value: PlanImport): Promise<string> {
  const input = planImportSchema.parse(value);
  const { data, error } = await backend().rpc("import_training_plan", {
    p_name: input.name,
    p_sessions: input.workouts.map(row),
  });
  if (error) throw error;
  return z.uuid().parse(data);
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
export async function moveWorkout(session: SessionRow, date: string) {
  const inputDate = workoutInputSchema.shape.date.parse(date);
  const { data, error } = await backend().rpc(
    "reschedule_planned_session_checked",
    {
      p_session_id: session.id,
      p_expected_date: session.scheduled_date,
      p_expected_time: session.scheduled_time,
      p_expected_time_zone: session.time_zone,
      p_scheduled_date: inputDate,
      p_scheduled_time: null,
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
export const undoTargetSchema = z.object({
  changeId: z.string().uuid(),
  previousDate: z.string(),
  previousTime: z.string().nullable(),
  previousTimeZone: z.string(),
  currentDate: z.string(),
  currentTime: z.string().nullable(),
  currentTimeZone: z.string(),
});
export type UndoTarget = z.infer<typeof undoTargetSchema>;

export async function prepareUndo(
  session: SessionRow,
): Promise<UndoTarget | null> {
  const userId = await ownerId();
  const { data: latest, error: historyError } = await backend()
    .from("planned_session_changes")
    .select(
      "id, change_source, previous_date, previous_time, previous_time_zone, new_date, new_time, new_time_zone",
    )
    .eq("user_id", userId)
    .eq("planned_session_id", session.id)
    .order("change_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (historyError) throw historyError;
  if (!latest || latest.change_source !== "manual") return null;
  return undoTargetSchema.parse({
    changeId: latest.id,
    previousDate: latest.previous_date,
    previousTime: latest.previous_time,
    previousTimeZone: latest.previous_time_zone,
    currentDate: latest.new_date,
    currentTime: latest.new_time,
    currentTimeZone: latest.new_time_zone,
  });
}

export async function undoMove(sessionId: string, target: UndoTarget) {
  const { data, error } = await backend().rpc("undo_session_move", {
    p_session_id: sessionId,
    p_change_id: target.changeId,
    p_expected_date: target.currentDate,
    p_expected_time: target.currentTime,
    p_expected_time_zone: target.currentTimeZone,
  });
  if (error) throw error;
  return sessionRowSchema.parse(data);
}
