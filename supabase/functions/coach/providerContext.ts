const profileFields = ["time_zone", "unit_system", "pool_length_m"];
const goalFields = [
  "name",
  "race_date",
  "distance_label",
  "target_finish_seconds",
];
const preferenceFields = [
  "experience_and_baseline",
  "weekly_availability",
  "equipment_and_facility_access",
  "training_preferences",
  "recovery_constraints",
];
const planFields = ["name", "starts_on", "ends_on"];

function contextFields(value: unknown, keys: readonly string[]) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  return Object.fromEntries(
    keys.flatMap((key) => {
      const field = row[key];
      return field === null ||
        typeof field === "string" ||
        (typeof field === "number" && Number.isFinite(field))
        ? [[key, field] as const]
        : [];
    }),
  );
}

/** Provider-facing facts only. Local row IDs and revision timestamps stay in
 * the separate provenance records stored with the reply. */
export function projectProviderContext(
  profile: unknown,
  goal: unknown,
  preferences: unknown,
  plans: readonly unknown[],
) {
  return {
    profile: contextFields(profile, profileFields),
    goal: contextFields(goal, goalFields),
    athleteContext: contextFields(preferences, preferenceFields),
    activePlans: plans
      .map((plan) => contextFields(plan, planFields))
      .filter((plan) => plan !== null),
  };
}
