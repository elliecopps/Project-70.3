import { pantryItemSchema } from "./pantry";

const baseItem = {
  id: "71000000-0000-4000-8000-000000000001",
  user_id: "72000000-0000-4000-8000-000000000002",
  name: "Oats",
  quantity_text: null,
  storage_location: "pantry",
  created_at: "2026-12-26T00:00:00+00:00",
  updated_at: "2026-12-26T00:00:00+00:00",
};

it("preserves a package calendar date serialized with a timezone offset", () => {
  const result = pantryItemSchema.parse({
    ...baseItem,
    use_by_date: "2027-01-15T00:00:00+05:00",
  });
  expect(result.use_by_date).toBe("2027-01-15");
});

it("accepts and preserves the native Postgres date representation", () => {
  const result = pantryItemSchema.parse({
    ...baseItem,
    use_by_date: "2027-01-15",
  });
  expect(result.use_by_date).toBe("2027-01-15");
});
