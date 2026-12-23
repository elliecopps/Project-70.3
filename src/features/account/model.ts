import { z } from "zod";
export const timeZoneSchema = z.string().refine((value) => {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}, "Enter an IANA timezone such as America/Chicago.");
export const profileSchema = z.object({
  user_id: z.string().uuid(),
  display_name: z.string().trim().min(1).max(100),
  time_zone: timeZoneSchema,
  unit_system: z.enum(["metric", "imperial"]),
  pool_length_m: z.union([z.literal(25), z.literal(50)]).nullable(),
});
export type Profile = z.infer<typeof profileSchema>;
export const credentialsSchema = z.object({
  email: z.email(),
  password: z.string().min(12, "Use at least 12 characters.").max(128),
});
export function friendlyError(error: unknown): string {
  if (error instanceof z.ZodError)
    return error.issues[0]?.message ?? "Check the form values.";
  return "The request could not be completed. Check your connection and try again.";
}
