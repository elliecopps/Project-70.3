import { z } from "zod";
import { backend } from "../../lib/supabase";
import { baselineInputSchema, Baseline, BaselineInput } from "./model";

const storedSchema = baselineInputSchema.safeExtend({
  revision: z.number().int().positive(),
});
const planSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1).max(120),
  version: z.number().int().positive(),
});

export async function loadBaseline(): Promise<Baseline | null> {
  const { data, error } = await backend()
    .from("athlete_baselines")
    .select("payload,revision")
    .maybeSingle();
  if (error) throw new Error("Could not load your training baseline.");
  if (!data) return null;
  return storedSchema.parse({ ...data.payload, revision: data.revision });
}

export async function saveBaseline(
  input: BaselineInput,
  expectedRevision: number | null,
): Promise<Baseline> {
  const parsed = baselineInputSchema.parse(input);
  if (
    expectedRevision !== null &&
    (!Number.isSafeInteger(expectedRevision) || expectedRevision < 1)
  )
    throw new Error("Baseline revision is invalid. Refresh and try again.");
  const { data, error } = await backend().rpc("save_athlete_baseline", {
    p_payload: parsed,
    p_expected_revision: expectedRevision,
  });
  if (error?.code === "40001")
    throw new Error(
      "Your baseline changed since you opened it. Reload the latest baseline, review your edits, and save again.",
    );
  if (error?.code === "23503" || error?.code === "22023")
    throw new Error(error.message);
  if (error)
    throw new Error("Could not save your baseline. Refresh and try again.");
  return storedSchema.parse(data);
}

export async function loadBaselinePlans(): Promise<
  { id: string; name: string; version: number }[]
> {
  const { data, error } = await backend()
    .from("training_plans")
    .select("id,name,version")
    .eq("status", "active")
    .order("updated_at", { ascending: false });
  if (error) throw new Error("Could not load your active plans.");
  return z.array(planSchema).parse(data);
}
