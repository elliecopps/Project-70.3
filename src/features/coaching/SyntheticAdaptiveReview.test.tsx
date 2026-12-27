import { fireEvent, render, screen } from "@testing-library/react-native";
import { SyntheticAdaptiveReview } from "./SyntheticAdaptiveReview";

it("reviews the fabricated week and records a reasoned local rejection", async () => {
  await render(<SyntheticAdaptiveReview />);
  expect(
    await screen.findByText(
      "Before: 2027-03-09 · 07:00:00 · America/Los_Angeles",
    ),
  ).toBeTruthy();
  expect(
    screen.getByText("After: 2027-03-08 · 07:00:00 · America/Los_Angeles"),
  ).toBeTruthy();
  expect(
    screen.getByText("Protected run · fixed in its approved slot."),
  ).toBeTruthy();

  await fireEvent.press(
    screen.getByRole("button", { name: "Reject proposal" }),
  );
  const confirm = screen.getByRole("button", {
    name: "Confirm local rejection",
  });
  expect(confirm).toBeDisabled();
  await fireEvent.changeText(
    screen.getByLabelText("Why are you rejecting this proposal?"),
    "Keep my ride on Tuesday.",
  );
  await fireEvent.press(confirm);
  expect(
    screen.getByText("Locally rejected: Keep my ride on Tuesday."),
  ).toBeTruthy();
  expect(screen.getByRole("button", { name: "Reset rehearsal" })).toBeTruthy();
});

it("offers no decision actions for a genuine safety blocked draft", async () => {
  await render(<SyntheticAdaptiveReview safety="hold" />);
  expect(await screen.findByText("Review blocked")).toBeTruthy();
  expect(
    screen.getByText(
      "A safety hold is active. Resolve it before drafting placements.",
    ),
  ).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Review approval" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Reject proposal" })).toBeNull();
});

it("re-runs the complete week for an alternate eligible bike slot", async () => {
  await render(<SyntheticAdaptiveReview />);
  await fireEvent.press(
    screen.getByRole("button", {
      name: "Bike option: 2027-03-14 · 07:00:00",
    }),
  );
  expect(
    screen.getByText("After: 2027-03-14 · 07:00:00 · America/Los_Angeles"),
  ).toBeTruthy();
  expect(
    screen.getByText("Protected run · fixed in its approved slot."),
  ).toBeTruthy();
  expect(
    screen.getByText("After: 2027-03-13 · 07:00:00 · America/Los_Angeles"),
  ).toBeTruthy();
});
