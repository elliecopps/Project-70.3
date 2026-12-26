import { fireEvent, render, screen } from "@testing-library/react-native";
import { FuelingRehearsal } from "./FuelingRehearsal";

it("starts empty and keeps blank consumption unknown until recorded", async () => {
  await render(<FuelingRehearsal />);
  expect(
    screen.getByText(/planned: 0 g known; consumed: 0 g known/),
  ).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: "Add product" }));
  await fireEvent.changeText(screen.getByLabelText("Product"), "Drink mix");
  await fireEvent.changeText(
    screen.getByLabelText("Label carbohydrate (g per serving)"),
    "20",
  );
  await fireEvent.changeText(
    screen.getByLabelText("Label source (for example, package label)"),
    "Package label",
  );
  await fireEvent.changeText(screen.getByLabelText("Planned servings"), "2");
  expect(
    screen.getByText(/planned: 40 g known; consumed: 0 g known \+ 1 unknown/),
  ).toBeTruthy();
  await fireEvent.changeText(
    screen.getByLabelText("Consumed servings (0 if skipped; blank if unknown)"),
    "0",
  );
  expect(
    screen.getByText(/planned: 40 g known; consumed: 0 g known\./),
  ).toBeTruthy();
});
