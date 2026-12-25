// Fake storage implements the asynchronous Supabase lookup interface.
// deno-lint-ignore-file require-await
import { readSharedAvailability } from "./availabilityContext.ts";

Deno.test("skips availability reads outside weekly planning", async () => {
  for (const topic of ["nutrition", "technique", "workout_log"] as const) {
    const result = await readSharedAvailability(
      topic,
      "athlete",
      "2027-03-04",
      "Bearer athlete",
      async () => {
        throw new Error("Unexpected lookup for non-weekly coaching topic");
      },
    );
    if (result !== null) throw new Error("Availability must be omitted");
  }
});

Deno.test(
  "omits availability and does not query trips when sharing is off",
  async () => {
    const result = await readSharedAvailability(
      "weekly_planning",
      "athlete",
      "2027-03-04",
      "Bearer athlete",
      async (table, filters) => {
        if (
          table !== "training_availability" ||
          filters.share_with_coach !== "eq.true"
        ) {
          throw new Error(
            "Only explicitly shared availability belongs in context",
          );
        }
        return [{ share_with_coach: false }];
      },
    );
    if (result !== null) throw new Error("Availability must be omitted");
  },
);

Deno.test(
  "keeps trip reads owner scoped and sends only dates and access",
  async () => {
    const calls: string[] = [];
    const result = await readSharedAvailability(
      "weekly_planning",
      "athlete",
      "2027-03-04",
      "Bearer athlete",
      async (table, filters, jwt) => {
        if (jwt !== "Bearer athlete" || filters.user_id !== "eq.athlete") {
          throw new Error("Invalid owner scoping");
        }
        calls.push(table);
        return table === "training_availability"
          ? [
              {
                user_id: "athlete",
                share_with_coach: true,
                pool_weekdays: [1, 6],
                work_trip_pool_access: false,
              },
            ]
          : [
              {
                id: "trip",
                starts_on: "2027-03-04",
                ends_on: "2027-03-05",
                pool_access: false,
                bike_access: null,
              },
            ];
      },
    );
    if (calls.join(",") !== "training_availability,work_trips")
      throw new Error("Incomplete context reads");
    const trip = result?.data.workTrips[0];
    if (
      !trip ||
      trip.startsOn !== "2027-03-04" ||
      trip.poolAccess !== false ||
      "id" in trip
    ) {
      throw new Error(
        "Trip context must be limited to confirmed dates and access",
      );
    }
  },
);
