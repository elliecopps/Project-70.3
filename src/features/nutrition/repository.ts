import { backend } from "../../lib/supabase";
import { PantryItem, PantryItemInput, pantryItemSchema } from "./pantry";

async function ownerId() {
  const { data, error } = await backend().auth.getUser();
  if (error || !data.user) throw new Error("Sign in again to continue.");
  return data.user.id;
}

export async function loadPantryItems(): Promise<PantryItem[]> {
  const userId = await ownerId();
  const { data, error } = await backend()
    .from("pantry_items")
    .select("*")
    .eq("user_id", userId)
    .order("name");
  if (error) throw new Error("Could not load your pantry inventory.");
  return pantryItemSchema.array().parse(data);
}

export async function savePantryItem(
  input: PantryItemInput,
  id?: string,
): Promise<PantryItem> {
  const userId = await ownerId();
  const query = id
    ? backend()
        .from("pantry_items")
        .update({ ...input })
        .eq("user_id", userId)
        .eq("id", id)
    : backend()
        .from("pantry_items")
        .insert({ ...input, user_id: userId });
  const { data, error } = await query.select("*").single();
  if (error)
    throw new Error(
      "Could not confirm that the pantry item was saved. Your form is still here.",
    );
  return pantryItemSchema.parse(data);
}

export async function deletePantryItem(id: string): Promise<void> {
  const userId = await ownerId();
  const { error } = await backend()
    .from("pantry_items")
    .delete()
    .eq("user_id", userId)
    .eq("id", id);
  if (error) throw new Error("Could not delete this pantry item. Try again.");
}
