import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import { z } from "zod";
export const draftSchema = z.object({
  sport: z.string().max(30),
  started: z.string().max(100),
  zone: z.string().max(100),
  minutes: z.string().max(30),
  meters: z.string().max(30),
  notes: z.string().max(2000),
  fatigue: z.enum(["usual", "unusually_tired"]).nullable().optional(),
  paceTarget: z.enum(["met", "missed", "no_target"]).nullable().optional(),
});
export type ActivityDraft = z.infer<typeof draftSchema>;
function key(userId: string, sessionId: string | null) {
  return `activity-draft.${z.uuid().parse(userId)}.${sessionId ? z.uuid().parse(sessionId) : "unplanned"}`;
}
// Small encrypted entries accommodate OS credential-store value limits. The
// manifest is committed last, so a failed write preserves the previous draft.
export async function saveDraft(
  userId: string,
  sessionId: string | null,
  value: ActivityDraft,
) {
  const name = key(userId, sessionId);
  const json = JSON.stringify(draftSchema.parse(value));
  if (Platform.OS === "web") {
    sessionStorage.setItem(name, json);
    return;
  }
  const generation = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const parts = Array.from({ length: Math.ceil(json.length / 400) }, (_, i) =>
    json.slice(i * 400, (i + 1) * 400),
  );
  const old = await SecureStore.getItemAsync(name);
  for (let i = 0; i < parts.length; i++)
    await SecureStore.setItemAsync(`${name}.${generation}.${i}`, parts[i]);
  await SecureStore.setItemAsync(
    name,
    JSON.stringify({ generation, count: parts.length }),
  );
  if (old) await removeParts(name, old);
}
const manifestSchema = z.object({
  generation: z
    .string()
    .regex(/^[a-z0-9-]+$/)
    .max(100),
  count: z.number().int().min(1).max(100),
});
async function removeParts(name: string, manifest: string) {
  const { generation, count } = manifestSchema.parse(JSON.parse(manifest));
  for (let i = 0; i < count; i++)
    await SecureStore.deleteItemAsync(`${name}.${generation}.${i}`);
}
export async function loadDraft(
  userId: string,
  sessionId: string | null,
): Promise<ActivityDraft | null> {
  const name = key(userId, sessionId);
  if (Platform.OS === "web") {
    const value = sessionStorage.getItem(name);
    return value ? draftSchema.parse(JSON.parse(value)) : null;
  }
  const manifest = await SecureStore.getItemAsync(name);
  if (!manifest) return null;
  const { generation, count } = manifestSchema.parse(JSON.parse(manifest));
  let json = "";
  for (let i = 0; i < count; i++) {
    const part = await SecureStore.getItemAsync(`${name}.${generation}.${i}`);
    if (part === null) throw new Error("Incomplete draft");
    json += part;
  }
  return draftSchema.parse(JSON.parse(json));
}
export async function discardDraft(userId: string, sessionId: string | null) {
  const name = key(userId, sessionId);
  if (Platform.OS === "web") {
    sessionStorage.removeItem(name);
    return;
  }
  const old = await SecureStore.getItemAsync(name);
  await SecureStore.deleteItemAsync(name);
  if (old) await removeParts(name, old);
}
