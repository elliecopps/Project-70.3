import { backend } from "../../lib/supabase";
import {
  FuelingItemDraft,
  fuelingRehearsalItemsSchema,
  savedFuelingRehearsalSchema,
} from "./fuelingRehearsal";

async function ownerId() {
  const { data, error } = await backend().auth.getUser();
  if (error || !data.user) throw new Error("Sign in again to continue.");
  return data.user.id;
}

export async function loadFuelingRehearsal() {
  const userId = await ownerId();
  const { data, error } = await backend()
    .from("fueling_rehearsals")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error("Could not load your saved fueling rehearsal.");
  if (!data) return null;
  return savedFuelingRehearsalSchema.parse(data);
}

export async function saveFuelingRehearsal(
  items: FuelingItemDraft[],
  expectedUpdatedAt: string | null,
) {
  const validItems = fuelingRehearsalItemsSchema.parse(items);
  const userId = await ownerId();
  const client = backend();
  const result = expectedUpdatedAt
    ? await client
        .from("fueling_rehearsals")
        .update({ items: validItems })
        .eq("user_id", userId)
        .eq("updated_at", expectedUpdatedAt)
        .select("*")
        .maybeSingle()
    : await client
        .from("fueling_rehearsals")
        .insert({ user_id: userId, items: validItems })
        .select("*")
        .maybeSingle();
  if (result.error || !result.data)
    throw new Error(
      "Could not confirm the save. Your edits are still here; check the saved version before retrying.",
    );
  return savedFuelingRehearsalSchema.parse(result.data);
}
