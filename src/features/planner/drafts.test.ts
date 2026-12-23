import { saveDraft, loadDraft, discardDraft } from "./drafts";
const mockStorage = new Map<string, string>();
jest.mock("expo-secure-store", () => ({
  getItemAsync: async (key: string) => mockStorage.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => {
    mockStorage.set(key, value);
  },
  deleteItemAsync: async (key: string) => {
    mockStorage.delete(key);
  },
}));
it("restores long offline notes only for the owning account and can discard them", async () => {
  const a = "10000000-0000-4000-8000-000000000001";
  const b = "20000000-0000-4000-8000-000000000002";
  const value = {
    sport: "swim",
    started: "",
    zone: "UTC",
    minutes: "20",
    meters: "",
    notes: "泳".repeat(1500),
  };
  await saveDraft(a, null, value);
  expect(await loadDraft(a, null)).toEqual(value);
  expect(await loadDraft(b, null)).toBeNull();
  await discardDraft(a, null);
  expect(await loadDraft(a, null)).toBeNull();
});
