import type { CoachingTopic } from "../../../src/features/coaching/contract.ts";

type ReadRows = (
  table: string,
  filters: Record<string, string>,
  authorization: string,
) => Promise<unknown[]>;

function asRecord(value: unknown): Record<string, unknown> | undefined {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
}

export async function readSharedAvailability(
  topic: CoachingTopic,
  userId: string,
  today: string,
  authorization: string,
  readRows: ReadRows,
) {
  if (topic !== "weekly_planning") return null;
  const rows = await readRows(
    "training_availability",
    {
      select:
        "user_id,pool_weekdays,work_trip_pool_access,work_trip_bike_access,updated_at,share_with_coach",
      user_id: `eq.${userId}`,
      share_with_coach: "eq.true",
      limit: "1",
    },
    authorization,
  );
  const access = asRecord(rows[0]);
  if (access?.share_with_coach !== true) return null;
  const tripRows = await readRows(
    "work_trips",
    {
      select: "id,starts_on,ends_on,pool_access,bike_access,created_at",
      user_id: `eq.${userId}`,
      ends_on: `gte.${today}`,
      order: "starts_on.asc,id.asc",
      limit: "6",
    },
    authorization,
  );
  return {
    availabilityRows: rows,
    tripRows,
    data: {
      poolWeekdays: access.pool_weekdays,
      defaultWorkTripPoolAccess: access.work_trip_pool_access,
      defaultWorkTripBikeAccess: access.work_trip_bike_access,
      workTrips: tripRows.map((row) => {
        const trip = asRecord(row);
        return {
          startsOn: trip?.starts_on,
          endsOn: trip?.ends_on,
          poolAccess: trip?.pool_access,
          bikeAccess: trip?.bike_access,
        };
      }),
    },
  };
}
