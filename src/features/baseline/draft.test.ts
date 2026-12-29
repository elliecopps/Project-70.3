import {
  clearBaselineDraft,
  loadBaselineDraft,
  saveBaselineDraft,
} from "./draft";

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

it("restores a revision-bound draft before plan selection for its owning athlete", async () => {
  const owner = "10000000-0000-4000-8000-000000000001";
  const other = "20000000-0000-4000-8000-000000000002";
  const draft = {
    revision: 4,
    input: {
      source: "existing_plan",
      planId: null,
      discipline: "triathlon",
      event: "tri_70_3",
      experience: null,
      recentTraining: { swim: { sessions: 0 } },
      authoringSports: ["bike"],
    },
  } as const;

  await saveBaselineDraft(owner, {
    revision: draft.revision,
    input: {
      ...draft.input,
      authoringSports: [...draft.input.authoringSports],
    },
  });
  await expect(loadBaselineDraft(other)).resolves.toBeNull();
  await expect(loadBaselineDraft(owner)).resolves.toEqual(draft);
  await clearBaselineDraft(owner);
  await expect(loadBaselineDraft(owner)).resolves.toBeNull();
});
