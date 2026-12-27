import {
  emptyAvailability,
  availabilitySchema,
  trainingAccessOn,
  workTripDates,
  workTripInputSchema,
} from "./model";

it("keeps optional spacing distinct from zero and defaults legacy rows safely", () => {
  const legacy = availabilitySchema.parse({
    pool_weekdays: null,
    work_trip_pool_access: null,
    work_trip_bike_access: null,
    share_with_coach: false,
  });
  expect(legacy.hard_workout_spacing_days).toBeNull();
  expect(legacy.protected_rest_weekdays).toBeNull();
  expect(
    availabilitySchema.parse({
      ...emptyAvailability,
      hard_workout_spacing_days: 0,
      protected_rest_weekdays: [],
    }).hard_workout_spacing_days,
  ).toBe(0);
  expect(
    availabilitySchema.safeParse({
      ...emptyAvailability,
      hard_workout_spacing_days: 7,
    }).success,
  ).toBe(false);
});

it("returns editable dates for work travel across a week boundary", () => {
  expect(
    workTripDates("I'm away for work Saturday through Tuesday.", "2027-01-07"),
  ).toEqual({
    starts_on: "2027-01-09",
    ends_on: "2027-01-12",
  });
  expect(workTripDates("Can I move this swim?", "2027-01-07")).toBeNull();
});

it("prompts for dates rather than guessing when no supported range is present", () => {
  expect(workTripDates("I have a work trip soon.", "2027-01-07")).toEqual({
    starts_on: "",
    ends_on: "",
  });
  expect(
    workTripDates(
      "I am away for work next Tuesday through Thursday.",
      "2027-01-07",
    ),
  ).toEqual({ starts_on: "", ends_on: "" });
  expect(
    workTripDates("I am away for work 2027-02-30 to 2027-03-02.", "2027-01-07"),
  ).toEqual({
    starts_on: "",
    ends_on: "",
  });
});

it("preserves explicit unknown access and rejects backwards date ranges", () => {
  const trip = {
    starts_on: "2027-01-09",
    ends_on: "2027-01-09",
    pool_access: false,
    bike_access: null,
  };
  expect(workTripInputSchema.parse(trip)).toEqual(trip);
  expect(
    workTripInputSchema.safeParse({ ...trip, ends_on: "2027-01-08" }).success,
  ).toBe(false);
});

it("checks saved local-day access with inclusive trips and conflicting overlaps", () => {
  const settings = { ...emptyAvailability, pool_weekdays: [1, 6] };
  const trip = {
    id: "trip",
    starts_on: "2027-03-14",
    ends_on: "2027-03-15",
    pool_access: false,
    bike_access: null,
  };
  expect(trainingAccessOn("2027-03-13", settings, [trip])).toEqual({
    source: "usual",
    pool: "available",
    bike: "unknown",
  });
  expect(trainingAccessOn("2027-03-15", settings, [trip])).toEqual({
    source: "trip",
    pool: "unavailable",
    bike: "unknown",
  });
  expect(
    trainingAccessOn("2027-03-15", settings, [
      trip,
      { ...trip, id: "overlap", pool_access: true, bike_access: true },
    ]),
  ).toEqual({ source: "trip", pool: "conflicting", bike: "unknown" });
  expect(trainingAccessOn("2027-03-16", settings, [trip])).toEqual({
    source: "usual",
    pool: "unavailable",
    bike: "unknown",
  });
});
