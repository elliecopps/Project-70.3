import { workTripDates, workTripInputSchema } from "./model";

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
