import { z } from "zod";
import { localDateSchema, shiftDate } from "../planner/schema";

export const savedTripListLimit = 50;

const accessSchema = z.boolean().nullable();
export const availabilitySchema = z.object({
  pool_weekdays: z.array(z.number().int().min(1).max(7)).max(7).nullable(),
  work_trip_pool_access: accessSchema,
  work_trip_bike_access: accessSchema,
  share_with_coach: z.boolean(),
  hard_workout_spacing_days: z
    .number()
    .int()
    .min(0)
    .max(6)
    .nullable()
    .default(null),
  protected_rest_weekdays: z
    .array(z.number().int().min(1).max(7))
    .max(7)
    .nullable()
    .default(null),
});
export const emptyAvailability: Availability = {
  pool_weekdays: null,
  work_trip_pool_access: null,
  work_trip_bike_access: null,
  share_with_coach: false,
  hard_workout_spacing_days: null,
  protected_rest_weekdays: null,
};

const dates = {
  starts_on: localDateSchema,
  ends_on: localDateSchema,
};
export const workTripSchema = z.object({
  id: z.uuid(),
  ...dates,
  pool_access: accessSchema,
  bike_access: accessSchema,
});
export const workTripInputSchema = workTripSchema
  .omit({ id: true })
  .refine(
    ({ starts_on, ends_on }) =>
      starts_on <= ends_on && ends_on <= shiftDate(starts_on, 365),
    "End date must be on or after the start and within 365 days.",
  );
export type Availability = z.infer<typeof availabilitySchema>;
export type WorkTrip = z.infer<typeof workTripSchema>;
export type WorkTripInput = z.infer<typeof workTripInputSchema>;

export const weekdays = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

function isoWeekday(date: string) {
  return new Date(`${date}T12:00:00Z`).getUTCDay() || 7;
}

type Access = "available" | "unavailable" | "unknown" | "conflicting";

export function trainingAccessOn(
  date: string,
  settings: Availability,
  trips: readonly WorkTrip[],
): { source: "usual" | "trip"; pool: Access; bike: Access } {
  const day = localDateSchema.parse(date);
  const matchingTrips = trips.filter(
    (trip) => trip.starts_on <= day && trip.ends_on >= day,
  );
  if (matchingTrips.length === 0) {
    return {
      source: "usual",
      pool:
        settings.pool_weekdays === null
          ? "unknown"
          : settings.pool_weekdays.includes(isoWeekday(day))
            ? "available"
            : "unavailable",
      bike: "unknown",
    };
  }
  function tripAccess(key: "pool_access" | "bike_access"): Access {
    const values = new Set(matchingTrips.map((trip) => trip[key]));
    if (values.has(true) && values.has(false)) return "conflicting";
    if (values.has(null)) return "unknown";
    return values.has(true) ? "available" : "unavailable";
  }
  return {
    source: "trip",
    pool: tripAccess("pool_access"),
    bike: tripAccess("bike_access"),
  };
}

export function mentionsWorkTrip(message: string) {
  return /\b(?:work trip|away for work|travell?ing for work|business trip)\b/i.test(
    message,
  );
}

export function workTripDates(message: string, today: string) {
  const date = localDateSchema.parse(today);
  if (!mentionsWorkTrip(message)) return null;
  const namedDates = message.match(/\b\d{4}-\d{2}-\d{2}\b/g) ?? [];
  if (namedDates.length > 0) {
    const parsed = z.array(localDateSchema).min(1).max(2).safeParse(namedDates);
    if (!parsed.success) return { starts_on: "", ends_on: "" };
    return { starts_on: parsed.data[0], ends_on: parsed.data[1] ?? "" };
  }
  if (
    /\b(?:next|last|this|following)\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i.test(
      message,
    )
  ) {
    return { starts_on: "", ends_on: "" };
  }
  const matches = message
    .toLowerCase()
    .match(
      /\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\s+(?:through|to|until)\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/,
    );
  if (!matches) return { starts_on: "", ends_on: "" };
  const weekday = (name: string) =>
    weekdays.findIndex((item) => item.toLowerCase() === name) + 1;
  const startDay = weekday(matches[1]);
  const startsOn = shiftDate(date, (startDay - isoWeekday(date) + 7) % 7);
  return {
    starts_on: startsOn,
    ends_on: shiftDate(startsOn, (weekday(matches[2]) - startDay + 7) % 7),
  };
}
