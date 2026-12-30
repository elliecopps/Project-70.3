import { z } from "zod";
import { backend } from "../../lib/supabase";
import {
  WeeklyTrainingMinutes,
  weeklyTrainingMinutesSchema,
} from "./trainingTime";

const revisionSchema = z.iso.datetime({ offset: true });
const rowSchema = z.object({
  weekly_training_minutes: weeklyTrainingMinutesSchema.nullable(),
  updated_at: revisionSchema,
});

export async function loadTrainingTime(ownerId: string): Promise<{
  minutes: WeeklyTrainingMinutes | null;
  revision: string | null;
}> {
  const owner = z.uuid().parse(ownerId);
  const { data, error } = await backend()
    .from("training_availability")
    .select("weekly_training_minutes,updated_at")
    .eq("user_id", owner)
    .maybeSingle();
  if (error) throw new Error("Could not load weekly training time.");
  if (!data) return { minutes: null, revision: null };
  const row = rowSchema.parse(data);
  return { minutes: row.weekly_training_minutes, revision: row.updated_at };
}

export async function saveTrainingTime(
  ownerId: string,
  minutes: WeeklyTrainingMinutes | null,
  expectedRevision: string | null,
): Promise<{ minutes: WeeklyTrainingMinutes | null; revision: string } | null> {
  const owner = z.uuid().parse(ownerId);
  const validatedMinutes =
    minutes === null ? null : weeklyTrainingMinutesSchema.parse(minutes);
  const table = backend().from("training_availability");
  const write =
    expectedRevision === null
      ? table.insert({
          user_id: owner,
          weekly_training_minutes: validatedMinutes,
        })
      : table
          .update({ weekly_training_minutes: validatedMinutes })
          .eq("user_id", owner)
          .eq("updated_at", revisionSchema.parse(expectedRevision));
  const { data, error } = await write
    .select("weekly_training_minutes,updated_at")
    .maybeSingle();
  if (error && !(expectedRevision === null && error.code === "23505"))
    throw new Error("Could not save weekly training time.");
  if (data) {
    const row = rowSchema.parse(data);
    return { minutes: row.weekly_training_minutes, revision: row.updated_at };
  }

  // An interrupted first save can be retried after the insert committed. Treat
  // it as success only when the owner's current value exactly matches.
  const current = await loadTrainingTime(owner);
  if (sameMinutes(current.minutes, validatedMinutes) && current.revision)
    return { minutes: current.minutes, revision: current.revision };
  return null;
}

function sameMinutes(
  left: WeeklyTrainingMinutes | null,
  right: WeeklyTrainingMinutes | null,
) {
  return left === null
    ? right === null
    : right !== null && left.every((value, index) => value === right[index]);
}
