import { z } from "zod";
import { timeZoneSchema } from "../account/model";
import { backend } from "../../lib/supabase";
import {
  Availability,
  availabilitySchema,
  emptyAvailability,
  savedTripListLimit,
  WorkTripInput,
  workTripInputSchema,
  workTripSchema,
} from "./model";

const availabilityRevisionSchema = z.iso.datetime({ offset: true });

export async function loadAvailability() {
  const [settings, trips, profile] = await Promise.all([
    backend()
      .from("training_availability")
      .select(
        "pool_weekdays,work_trip_pool_access,work_trip_bike_access,share_with_coach,hard_workout_spacing_days,protected_rest_weekdays,updated_at",
      )
      .maybeSingle(),
    backend()
      .from("work_trips")
      .select("id,starts_on,ends_on,pool_access,bike_access")
      .order("starts_on", { ascending: false })
      .limit(savedTripListLimit + 1),
    backend().from("athlete_profiles").select("time_zone").single(),
  ]);
  if (settings.error || trips.error || profile.error)
    throw new Error("Could not load training availability.");
  const savedTrips = z.array(workTripSchema).parse(trips.data);
  return {
    settings: settings.data
      ? availabilitySchema.parse(settings.data)
      : emptyAvailability,
    settingsRevision: settings.data
      ? availabilityRevisionSchema.parse(settings.data.updated_at)
      : null,
    trips: savedTrips.slice(0, savedTripListLimit),
    hasMoreTrips: savedTrips.length > savedTripListLimit,
    timeZone: timeZoneSchema.parse(profile.data.time_zone),
  };
}

export async function saveAvailability(
  userId: string,
  input: Availability,
  expectedRevision: string | null,
) {
  const owner = z.uuid().parse(userId);
  const settings = availabilitySchema.parse(input);
  const table = backend().from("training_availability");
  const write =
    expectedRevision === null
      ? table.insert({ user_id: owner, ...settings })
      : table
          .update(settings)
          .eq("user_id", owner)
          .eq("updated_at", availabilityRevisionSchema.parse(expectedRevision));
  const { data, error } = await write.select("updated_at").maybeSingle();
  if (expectedRevision === null && error?.code === "23505") return null;
  if (error) throw new Error("Could not save your recurring availability.");
  return data ? availabilityRevisionSchema.parse(data.updated_at) : null;
}

export async function saveWorkTrip(userId: string, input: WorkTripInput) {
  const { data, error } = await backend()
    .from("work_trips")
    .insert({
      user_id: z.uuid().parse(userId),
      ...workTripInputSchema.parse(input),
    })
    .select("id,starts_on,ends_on,pool_access,bike_access")
    .single();
  if (error?.code === "23505")
    throw new Error(
      "A trip with those dates already exists. Remove it first if you want to replace it.",
    );
  if (error)
    throw new Error(
      "Could not confirm that your work trip was saved. Refresh before trying again.",
    );
  return workTripSchema.parse(data);
}

export async function deleteWorkTrip(id: string) {
  const { data, error } = await backend()
    .from("work_trips")
    .delete()
    .eq("id", z.uuid().parse(id))
    .select("id");
  if (error || data?.length !== 1)
    throw new Error(
      "Could not remove the work trip. Refresh before trying again.",
    );
}

export async function findSavedWorkTrip(input: WorkTripInput) {
  const trip = workTripInputSchema.parse(input);
  const { data, error } = await backend()
    .from("work_trips")
    .select("id,starts_on,ends_on,pool_access,bike_access")
    .eq("starts_on", trip.starts_on)
    .eq("ends_on", trip.ends_on)
    .maybeSingle();
  if (error) throw new Error("Could not check the saved trip.");
  return data ? workTripSchema.parse(data) : null;
}
