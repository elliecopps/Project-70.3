import { profileSchema, timeZoneSchema } from "./model";
it("rejects invalid timezones and unsafe profile values", () => {
  expect(timeZoneSchema.safeParse("Moon/Sea").success).toBe(false);
  expect(timeZoneSchema.safeParse("America/Chicago").success).toBe(true);
  expect(
    profileSchema.safeParse({
      user_id: "not-a-uuid",
      display_name: "",
      time_zone: "UTC",
      unit_system: "metric",
      pool_length_m: 25,
    }).success,
  ).toBe(false);
});
