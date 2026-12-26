import { fireEvent, render, screen } from "@testing-library/react-native";
import { PlanProposalReview } from "./PlanProposalReview";
import { PlanProposal } from "./planProposals";

const mockLoad = jest.fn();
const mockApprove = jest.fn();
const mockReject = jest.fn();
const mockReload = jest.fn();
jest.mock("./planProposals", () => ({
  loadPlanProposals: () => mockLoad(),
  approvePlanProposal: (id: string) => mockApprove(id),
  rejectPlanProposal: (id: string, reason: string) => mockReject(id, reason),
}));
jest.mock("../planner/PlannerProvider", () => ({
  usePlanner: () => ({ reload: mockReload, error: "" }),
}));
jest.mock("./WeeklyRecoveryDraft", () => ({
  WeeklyRecoveryDraft: () => null,
}));
jest.mock("./ManualWeekMoveDraft", () => ({
  ManualWeekMoveDraft: () => null,
}));

const proposal: PlanProposal = {
  id: "proposal",
  week_start: "2027-03-08",
  base_plan_version: 7,
  reason: "Two workouts with unusual tiredness.",
  explanation: "Give yourself extra recovery.",
  status: "pending",
  rejection_reason: null,
  changes: [
    {
      session_id: "workout",
      expected_updated_at: "2027-03-01T09:00:00Z",
      source_snapshot: {
        title: "Easy ride",
        sport: "bike",
        status: "planned",
        time_zone: "America/Chicago",
        scheduled_date: "2027-03-11",
        scheduled_time: "09:00:00",
      },
      patch: { status: "skipped" },
    },
  ],
};

beforeEach(() => {
  jest.resetAllMocks();
  mockLoad.mockResolvedValue([proposal]);
});

it("applies a proposal only after explicit confirmation and refreshes the calendar", async () => {
  mockApprove.mockResolvedValue(undefined);
  mockReload.mockResolvedValue(undefined);
  mockLoad
    .mockResolvedValueOnce([proposal])
    .mockResolvedValue([{ ...proposal, status: "approved" }]);

  await render(<PlanProposalReview />);
  await fireEvent.press(
    await screen.findByRole("button", { name: "Review approval" }),
  );
  expect(mockApprove).not.toHaveBeenCalled();
  expect(
    screen.getByText("Change: planned → skipped (recovery)."),
  ).toBeTruthy();
  await fireEvent.press(
    screen.getByRole("button", { name: "Confirm calendar changes" }),
  );

  expect(mockApprove).toHaveBeenCalledWith(proposal.id);
  expect(mockReload).toHaveBeenCalledTimes(1);
  expect(await screen.findByText("Week of 2027-03-08 · approved")).toBeTruthy();
});

it("requires a rejection reason and leaves the calendar unchanged", async () => {
  mockReject.mockResolvedValue(undefined);
  const reason = "This ride is my only chance to train outdoors.";
  mockLoad
    .mockResolvedValueOnce([proposal])
    .mockResolvedValue([
      { ...proposal, status: "rejected", rejection_reason: reason },
    ]);
  await render(<PlanProposalReview />);
  await fireEvent.press(
    await screen.findByRole("button", { name: "Reject proposal" }),
  );
  expect(
    screen.getByRole("button", { name: "Confirm rejection" }),
  ).toBeDisabled();
  await fireEvent.changeText(
    screen.getByLabelText("Why are you rejecting this proposal?"),
    reason,
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Confirm rejection" }),
  );

  expect(mockReject).toHaveBeenCalledWith(proposal.id, reason);
  expect(mockApprove).not.toHaveBeenCalled();
  expect(mockReload).not.toHaveBeenCalled();
  expect(
    await screen.findByText(`Reason you declined: ${reason}`),
  ).toBeTruthy();
});

it("recovers an approved decision when its response was lost", async () => {
  const other = { ...proposal, id: "second", week_start: "2027-03-15" };
  mockLoad
    .mockResolvedValueOnce([proposal, other])
    .mockResolvedValue([{ ...proposal, status: "approved" }, other]);
  mockApprove.mockRejectedValue(new Error("Could not confirm approval."));
  await render(<PlanProposalReview />);
  const decisions = await screen.findAllByRole("button", {
    name: "Review approval",
  });
  await fireEvent.press(decisions[0]);
  await fireEvent.press(
    screen.getByRole("button", { name: "Confirm calendar changes" }),
  );
  expect(await screen.findByText("Could not confirm approval.")).toBeTruthy();
  await fireEvent.press(
    screen.getByRole("button", { name: "Refresh proposals" }),
  );
  expect(await screen.findByText("Week of 2027-03-08 · approved")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Review approval" })).toBeTruthy();
  expect(mockReload).toHaveBeenCalledTimes(1);
});
