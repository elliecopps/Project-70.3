import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import { PantryScreen } from "./PantryScreen";
import {
  deletePantryItem,
  loadPantryItems,
  savePantryItem,
} from "./repository";

jest.mock("./repository", () => ({
  loadPantryItems: jest.fn(),
  savePantryItem: jest.fn(),
  deletePantryItem: jest.fn(),
}));
jest.mock("../../lib/supabase", () => ({
  backendConfig: { mode: "connected" },
}));
jest.mock("./fuelingRepository", () => ({
  loadFuelingRehearsal: jest.fn().mockResolvedValue(null),
  saveFuelingRehearsal: jest.fn(),
}));

const item = {
  id: "71000000-0000-4000-8000-000000000001",
  user_id: "72000000-0000-4000-8000-000000000002",
  name: "Oats",
  quantity_text: null,
  storage_location: "pantry" as const,
  use_by_date: null,
  created_at: "2026-12-26T00:00:00.000Z",
  updated_at: "2026-12-26T00:00:00.000Z",
};
beforeEach(() => {
  jest.clearAllMocks();
  (loadPantryItems as jest.Mock).mockResolvedValue([]);
});

it("distinguishes an unrecorded date and submits quantity, location, and an optional date", async () => {
  (loadPantryItems as jest.Mock).mockResolvedValue([item]);
  (savePantryItem as jest.Mock).mockResolvedValue({
    ...item,
    name: "Oats and seeds",
    quantity_text: "one jar",
    storage_location: "fridge",
    use_by_date: "2027-01-02",
  });
  await render(<PantryScreen />);
  expect(await screen.findByText("No package date recorded")).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: "Edit Oats" }));
  await fireEvent.changeText(
    screen.getByLabelText("Item name"),
    "Oats and seeds",
  );
  await fireEvent.changeText(
    screen.getByLabelText("Quantity (optional)"),
    "one jar",
  );
  await fireEvent.press(screen.getByRole("radio", { name: "Fridge" }));
  await fireEvent.changeText(
    screen.getByLabelText("Package use-by date (optional, YYYY-MM-DD)"),
    "2027-01-02",
  );
  await fireEvent.press(screen.getByRole("button", { name: "Save changes" }));
  await waitFor(() =>
    expect(savePantryItem).toHaveBeenCalledWith(
      {
        name: "Oats and seeds",
        quantity_text: "one jar",
        storage_location: "fridge",
        use_by_date: "2027-01-02",
      },
      item.id,
    ),
  );
});

it("keeps entered values and reports a save failure", async () => {
  (savePantryItem as jest.Mock).mockRejectedValue(
    new Error(
      "Could not save this pantry item. Your form is still here; check your connection and retry.",
    ),
  );
  await render(<PantryScreen />);
  await screen.findByText("No pantry items yet.");
  await fireEvent.press(
    screen.getByRole("button", { name: "Add inventory item" }),
  );
  await fireEvent.changeText(screen.getByLabelText("Item name"), "Lentils");
  await fireEvent.press(screen.getByRole("button", { name: "Add item" }));
  expect(
    (await screen.findAllByText(/Your form is still here/)).length,
  ).toBeGreaterThan(0);
  expect(screen.getByLabelText("Item name").props.value).toBe("Lentils");
  expect(screen.getByRole("button", { name: "Add item" })).toBeDisabled();
  await fireEvent.press(
    screen.getByRole("button", { name: "Refresh inventory" }),
  );
  expect(screen.getByRole("button", { name: "Add item" })).toBeEnabled();
  expect(screen.getByLabelText("Item name").props.value).toBe("Lentils");
});

it("asks for confirmation before deleting", async () => {
  (loadPantryItems as jest.Mock).mockResolvedValue([item]);
  (deletePantryItem as jest.Mock).mockRejectedValueOnce(
    new Error("Could not delete. Retry when connected."),
  );
  await render(<PantryScreen />);
  await screen.findByText("Oats");
  await fireEvent.press(screen.getByRole("button", { name: "Edit Oats" }));
  await fireEvent.press(screen.getByRole("button", { name: "Delete Oats" }));
  expect(screen.getByText("Delete Oats from your inventory?")).toBeTruthy();
  expect(deletePantryItem).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole("button", { name: "Confirm delete" }));
  expect(
    await screen.findByText("Could not delete. Retry when connected."),
  ).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: "Confirm delete" }));
  await waitFor(() => expect(screen.queryByText("Oats")).toBeNull());
  expect(deletePantryItem).toHaveBeenCalledWith(item.id);
});

it("keeps a draft and blocks writes until initial inventory loads", async () => {
  let resolveInitialLoad: (value: (typeof item)[]) => void = () => undefined;
  (loadPantryItems as jest.Mock).mockImplementationOnce(
    () =>
      new Promise<(typeof item)[]>((resolve) => {
        resolveInitialLoad = resolve;
      }),
  );
  (savePantryItem as jest.Mock).mockResolvedValue(item);
  await render(<PantryScreen />);
  await fireEvent.press(
    screen.getByRole("button", { name: "Add inventory item" }),
  );
  await fireEvent.changeText(screen.getByLabelText("Item name"), "Oats");
  expect(screen.getByRole("button", { name: "Add item" })).toBeDisabled();
  expect(savePantryItem).not.toHaveBeenCalled();
  resolveInitialLoad([]);
  await screen.findByText("No pantry items yet.");
  await fireEvent.press(screen.getByRole("button", { name: "Add item" }));
  expect(screen.getByText("Oats")).toBeTruthy();
});
