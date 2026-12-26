import { fireEvent, render, screen } from "@testing-library/react-native";
import { FuelingRehearsal } from "./FuelingRehearsal";

it("starts blank and leaves blank or invalid planned servings unknown", async () => {
  await render(<FuelingRehearsal />);
  expect(
    screen.getByText(/overall planned: 0 g known; consumed: 0 g known/),
  ).toBeTruthy();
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
