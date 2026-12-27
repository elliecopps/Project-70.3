import { projectProviderContext } from "./providerContext.ts";

Deno.test(
  "projects coaching facts without internal row and account metadata",
  () => {
    const metadata = {
      id: "10000000-0000-4000-8000-000000000001",
      user_id: "10000000-0000-4000-8000-000000000002",
      updated_at: "2027-01-01T13:00:00Z",
      display_name: "Private profile name",
    };
    const context = projectProviderContext(
      {
        ...metadata,
        time_zone: "America/Chicago",
        unit_system: "metric",
        pool_length_m: 25,
      },
      {
        ...metadata,
        name: "Example race",
        race_date: "2027-05-02",
        distance_label: "10 km",
        target_finish_seconds: null,
        is_primary: true,
      },
      {
        ...metadata,
        experience_and_baseline: "Example baseline",
        weekly_availability: null,
      },
      [
        {
          ...metadata,
          name: "Example plan",
          starts_on: "2027-01-01",
          ends_on: "2027-05-02",
          version: 7,
          status: "active",
        },
      ],
    );
    const expected = {
      profile: {
        time_zone: "America/Chicago",
        unit_system: "metric",
        pool_length_m: 25,
      },
      goal: {
        name: "Example race",
        race_date: "2027-05-02",
        distance_label: "10 km",
        target_finish_seconds: null,
      },
      athleteContext: {
        experience_and_baseline: "Example baseline",
        weekly_availability: null,
      },
      activePlans: [
        {
          name: "Example plan",
          starts_on: "2027-01-01",
          ends_on: "2027-05-02",
        },
      ],
    };
    if (JSON.stringify(context) !== JSON.stringify(expected)) {
      throw new Error("Unexpected provider context fields.");
    }
  },
);
