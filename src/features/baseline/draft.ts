import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { z } from "zod";
import { baselineInputSchema } from "./model";

const draftInputSchema = z
  .object({
    source: baselineInputSchema.shape.source,
    planId: z.uuid().nullable(),
  })
  .passthrough()
  .transform((value, ctx) => {
    // An unfinished import can be saved before the athlete picks a plan.
    const parsed = baselineInputSchema.safeParse({
      ...value,
      source: value.planId === null ? "guided" : value.source,
    });
    if (!parsed.success) {
      ctx.addIssue({
        code: "custom",
        message: "Training baseline draft is invalid.",
      });
      return z.NEVER;
    }
    return { ...parsed.data, source: value.source };
  });

const draftSchema = z
  .object({
    revision: z.number().int().positive().nullable(),
    input: draftInputSchema,
  })
  .strict();

export type LocalBaselineDraft = z.output<typeof draftSchema>;

function storageKey(ownerId: string) {
  return `training-baseline.v1.${z.uuid().parse(ownerId)}`;
}

export async function loadBaselineDraft(
  ownerId: string,
): Promise<LocalBaselineDraft | null> {
  const key = storageKey(ownerId);
  const stored =
    Platform.OS === "web"
      ? sessionStorage.getItem(key)
      : await SecureStore.getItemAsync(key);
  return stored === null ? null : draftSchema.parse(JSON.parse(stored));
}

export async function saveBaselineDraft(
  ownerId: string,
  value: LocalBaselineDraft,
) {
  const key = storageKey(ownerId);
  const serialized = JSON.stringify(draftSchema.parse(value));
  if (Platform.OS === "web") sessionStorage.setItem(key, serialized);
  else await SecureStore.setItemAsync(key, serialized);
}

export async function clearBaselineDraft(ownerId: string) {
  const key = storageKey(ownerId);
  if (Platform.OS === "web") sessionStorage.removeItem(key);
  else await SecureStore.deleteItemAsync(key);
}
