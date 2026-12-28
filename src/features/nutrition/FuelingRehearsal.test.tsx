import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import { FuelingRehearsal } from "./FuelingRehearsal";
import {
  loadFuelingRehearsal,
  saveFuelingRehearsal,
} from "./fuelingRepository";

jest.mock("../../lib/supabase", () => ({
  backendConfig: { mode: "connected" },
}));
jest.mock("./fuelingRepository", () => ({
  loadFuelingRehearsal: jest.fn(),
  saveFuelingRehearsal: jest.fn(),
}));

const savedRecord = {
  id: "81000000-0000-4000-8000-000000000001",
  user_id: "82000000-0000-4000-8000-000000000002",
  updated_at: "2027-01-01T00:00:00.000Z",
  items: [
    {
      id: "drink-1",
      product: "Mix",
      segment: "bike" as const,
      labelGrams: "20",
      labelSource: "Package label",
      plannedTime: "30",
      plannedServings: "2",
      actualTime: "",
      consumedServings: "",
    },
  ],
};

beforeEach(() => {
  jest.clearAllMocks();
  (loadFuelingRehearsal as jest.Mock).mockResolvedValue(null);
});

async function openEditor() {
  const action =
    screen.queryByRole("button", { name: "Set up fueling rehearsal" }) ??
    screen.queryByRole("button", { name: "Review fueling rehearsal" });
  if (action) await fireEvent.press(action);
}

it("starts blank and leaves blank or invalid planned servings unknown", async () => {
  await render(<FuelingRehearsal />);
  expect(screen.getByText("No saved rehearsal yet")).toBeTruthy();
  await openEditor();
  const loadExample = screen.getByRole("button", {
    name: "Load fictional example",
  });
  expect(loadExample.props.accessibilityState.disabled).toBe(false);

  await fireEvent.press(screen.getByRole("button", { name: "Add product" }));
  expect(
    screen.getByRole("button", { name: "Load fictional example" }).props
      .accessibilityState.disabled,
  ).toBe(true);
  await fireEvent.changeText(screen.getByLabelText("Product"), "Drink mix");
  await fireEvent.changeText(
    screen.getByLabelText("Label carbohydrate (g per serving)"),
    "20",
  );
  await fireEvent.changeText(
    screen.getByLabelText("Label source (for example, package label)"),
    "Package label",
  );
  expect(
    screen.getByText(
      /overall planned: 0 g known \+ 1 unknown; consumed: 0 g known \+ 1 unknown/,
    ),
  ).toBeTruthy();

  await fireEvent.changeText(screen.getByLabelText("Planned servings"), "bad");
  expect(
    screen.getByText(
      /overall planned: 0 g known \+ 1 unknown; consumed: 0 g known \+ 1 unknown/,
    ),
  ).toBeTruthy();

  await fireEvent.changeText(screen.getByLabelText("Planned servings"), "2");
  expect(
    screen.getByText(
      /overall planned: 40 g known; consumed: 0 g known \+ 1 unknown/,
    ),
  ).toBeTruthy();
  await fireEvent.changeText(
    screen.getByLabelText("Consumed servings (0 if skipped; blank if unknown)"),
    "0",
  );
  expect(
    screen.getByText(/overall planned: 40 g known; consumed: 0 g known\./),
  ).toBeTruthy();
});

it("clears old label and consumption details when renaming an existing product", async () => {
  await render(<FuelingRehearsal />);
  await openEditor();
  await fireEvent.press(
    screen.getByRole("button", { name: "Load fictional example" }),
  );
  expect(
    screen.getByText(/bike: planned 40 g known; consumed 20 g known/),
  ).toBeTruthy();

  const products = screen.getAllByLabelText("Product");
  await fireEvent.changeText(products[0], "Replacement drink");

  expect(
    screen.getAllByLabelText("Label carbohydrate (g per serving)")[0].props
      .value,
  ).toBe("");
  expect(
    screen.getAllByLabelText("Label source (for example, package label)")[0]
      .props.value,
  ).toBe("");
  expect(
    screen.getAllByLabelText("Actual time (minutes; blank if unknown)")[0].props
      .value,
  ).toBe("");
  expect(
    screen.getAllByLabelText(
      "Consumed servings (0 if skipped; blank if unknown)",
    )[0].props.value,
  ).toBe("");
  expect(
    screen.getByText(
      /bike: planned 0 g known \+ 1 unknown; consumed 0 g known \+ 1 unknown/,
    ),
  ).toBeTruthy();
  expect(
    screen.getByRole("button", { name: "Load fictional example" }).props
      .accessibilityState.disabled,
  ).toBe(true);
});

it("shows per-segment estimates for only segments with entries", async () => {
  await render(<FuelingRehearsal />);
  await openEditor();
  await fireEvent.press(
    screen.getByRole("button", { name: "Load fictional example" }),
  );
  expect(
    screen.getByText(/bike: planned 40 g known; consumed 20 g known/),
  ).toBeTruthy();
  expect(
    screen.getByText(/run: planned 25 g known; consumed 0 g known/),
  ).toBeTruthy();
  expect(screen.queryByText(/^transition:/)).toBeNull();
  expect(screen.queryByText(/^recovery:/)).toBeNull();
});

it("restores a saved rehearsal, distinguishes current from edits, and explicitly saves with its revision", async () => {
  (loadFuelingRehearsal as jest.Mock).mockResolvedValue(savedRecord);
  (saveFuelingRehearsal as jest.Mock).mockResolvedValue({
    ...savedRecord,
    updated_at: "2027-01-02T00:00:00.000Z",
    items: [{ ...savedRecord.items[0], plannedServings: "3" }],
  });
  await render(<FuelingRehearsal />);
  await openEditor();
  expect(await screen.findByText("Saved rehearsal · current")).toBeTruthy();
  expect(screen.getByLabelText("Planned servings").props.value).toBe("2");
  await fireEvent.changeText(screen.getByLabelText("Planned servings"), "3");
  expect(screen.getByText("Unsaved edits")).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: "Save rehearsal" }));
  await waitFor(() =>
    expect(saveFuelingRehearsal).toHaveBeenCalledWith(
      [{ ...savedRecord.items[0], plannedServings: "3" }],
      savedRecord.updated_at,
    ),
  );
  expect(await screen.findByText("Saved rehearsal · current")).toBeTruthy();
});

it("rejects invalid numeric drafts locally without entering save recovery", async () => {
  await render(<FuelingRehearsal />);
  await openEditor();
  await fireEvent.press(screen.getByRole("button", { name: "Add product" }));
  await fireEvent.changeText(screen.getByLabelText("Product"), "Mix");
  await fireEvent.changeText(screen.getByLabelText("Planned servings"), "bad");
  await fireEvent.press(screen.getByRole("button", { name: "Save rehearsal" }));

  expect(await screen.findByText(/non-negative number/)).toBeTruthy();
  expect(saveFuelingRehearsal).not.toHaveBeenCalled();
  expect(
    screen.queryByRole("button", { name: "Check saved version" }),
  ).toBeNull();
  expect(screen.getByLabelText("Planned servings").props.value).toBe("bad");
});

it("keeps raw edits after an uncertain save and confirms them through a saved-version check", async () => {
  (saveFuelingRehearsal as jest.Mock).mockRejectedValue(
    new Error(
      "Could not confirm the save. Your edits are still here; check the saved version before retrying.",
    ),
  );
  (loadFuelingRehearsal as jest.Mock).mockImplementation(async () =>
    (saveFuelingRehearsal as jest.Mock).mock.calls.length
      ? {
          ...savedRecord,
          items: (saveFuelingRehearsal as jest.Mock).mock.calls[0][0],
        }
      : null,
  );
  await render(<FuelingRehearsal />);
  await openEditor();
  await screen.findByText("No saved rehearsal yet");
  await fireEvent.press(screen.getByRole("button", { name: "Add product" }));
  await fireEvent.changeText(screen.getByLabelText("Product"), "Drink mix ");
  await fireEvent.changeText(screen.getByLabelText("Planned servings"), "2.5");
  await fireEvent.press(screen.getByRole("button", { name: "Save rehearsal" }));
  expect(await screen.findByText(/Could not confirm the save/)).toBeTruthy();
  expect(screen.getByLabelText("Planned servings").props.value).toBe("2.5");
  expect(screen.getByLabelText("Product").props.value).toBe("Drink mix ");
  await fireEvent.press(
    screen.getByRole("button", { name: "Check saved version" }),
  );
  await waitFor(() =>
    expect(screen.getByText("Saved rehearsal · current")).toBeTruthy(),
  );
});

it("allows a first-save retry when recovery confirms that no row was committed", async () => {
  (loadFuelingRehearsal as jest.Mock).mockResolvedValue(null);
  (saveFuelingRehearsal as jest.Mock)
    .mockRejectedValueOnce(new Error("Could not confirm the save."))
    .mockResolvedValueOnce({
      ...savedRecord,
      items: [
        {
          ...savedRecord.items[0],
          product: "Drink mix",
          plannedServings: "2.5",
        },
      ],
    });
  await render(<FuelingRehearsal />);
  await openEditor();
  await screen.findByText("No saved rehearsal yet");
  await fireEvent.press(screen.getByRole("button", { name: "Add product" }));
  await fireEvent.changeText(screen.getByLabelText("Product"), "Drink mix");
  await fireEvent.changeText(screen.getByLabelText("Planned servings"), "2.5");

  await fireEvent.press(screen.getByRole("button", { name: "Save rehearsal" }));
  expect(
    await screen.findByRole("button", { name: "Check saved version" }),
  ).toBeTruthy();
  await fireEvent.press(
    screen.getByRole("button", { name: "Check saved version" }),
  );

  expect(await screen.findByText(/No saved rehearsal was found/)).toBeTruthy();
  expect(screen.getByLabelText("Product").props.value).toBe("Drink mix");
  expect(screen.getByLabelText("Planned servings").props.value).toBe("2.5");
  expect(screen.getByRole("button", { name: "Save rehearsal" })).toBeEnabled();

  await fireEvent.press(screen.getByRole("button", { name: "Save rehearsal" }));
  await waitFor(() =>
    expect(saveFuelingRehearsal).toHaveBeenNthCalledWith(
      2,
      expect.arrayContaining([
        expect.objectContaining({
          product: "Drink mix",
          plannedServings: "2.5",
        }),
      ]),
      null,
    ),
  );
  expect(await screen.findByText("Saved rehearsal · current")).toBeTruthy();
});

it("keeps the fictional example local until the athlete starts their own rehearsal", async () => {
  await render(<FuelingRehearsal />);
  await openEditor();
  await screen.findByText("No saved rehearsal yet");
  await fireEvent.press(
    screen.getByRole("button", { name: "Load fictional example" }),
  );
  expect(screen.getByRole("button", { name: "Save rehearsal" })).toBeDisabled();
  expect(saveFuelingRehearsal).not.toHaveBeenCalled();
  await fireEvent.press(
    screen.getByRole("button", { name: "Start your own rehearsal" }),
  );
  expect(screen.getByRole("button", { name: "Save rehearsal" })).toBeEnabled();
});

it("restores an existing rehearsal after an initial read failure without treating it as a conflict", async () => {
  (loadFuelingRehearsal as jest.Mock)
    .mockRejectedValueOnce(new Error("Could not load"))
    .mockResolvedValueOnce(savedRecord);
  await render(<FuelingRehearsal />);
  await screen.findAllByText("Could not load");
  await openEditor();
  await fireEvent.press(
    await screen.findByRole("button", { name: "Check saved version" }),
  );
  expect(await screen.findByText("Saved rehearsal · current")).toBeTruthy();
  await openEditor();
  expect(screen.getByLabelText("Planned servings").props.value).toBe("2");
  expect(screen.queryByRole("button", { name: "Keep my edits" })).toBeNull();
});
