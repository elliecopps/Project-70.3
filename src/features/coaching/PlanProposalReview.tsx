import { useEffect, useState } from "react";
import { Action, Field, Notice } from "../../components/ui/Form";
import { Body, Card } from "../../components/ui/Screen";
import { usePlanner } from "../planner/PlannerProvider";
import { WeeklyRecoveryDraft } from "./WeeklyRecoveryDraft";
import { ManualWeekMoveDraft } from "./ManualWeekMoveDraft";
import {
  approvePlanProposal,
  loadPlanProposals,
  PlanProposal,
  rejectPlanProposal,
} from "./planProposals";

type Decision = { proposalId: string; kind: "approve" | "reject" };

export function PlanProposalReview() {
  const { reload, error: calendarError } = usePlanner();
  const [proposals, setProposals] = useState<PlanProposal[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reason, setReason] = useState("");
  const [decision, setDecision] = useState<Decision | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [approved, setApproved] = useState(false);

  useEffect(() => {
    let active = true;
    void loadPlanProposals()
      .then((proposals) => {
        if (active) setProposals(proposals);
      })
      .catch(() => {
        if (active)
          setError(
            "Could not load plan proposals. Check your connection and retry.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  function refresh() {
    setLoading(true);
    setError("");
    setAttempt((value) => value + 1);
  }

  function refreshAfterDecision() {
    if (decision?.kind === "approve") setApproved(true);
    setDecision(null);
    setReason("");
    refresh();
    void reload();
  }

  async function reconcileAfterUncertainDraft() {
    const latest = await loadPlanProposals();
    setProposals(latest);
    return latest.some(({ status }) => status === "pending");
  }

  async function submit(value: Decision) {
    setBusy(true);
    setError("");
    try {
      if (value.kind === "approve") {
        await approvePlanProposal(value.proposalId);
        setApproved(true);
        await reload();
      } else {
        await rejectPlanProposal(value.proposalId, reason);
      }
      setDecision(null);
      setReason("");
      refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not save your decision.",
      );
    } finally {
      setBusy(false);
    }
  }

  const rejectedRecovery = proposals.filter(
    ({ status, changes }) =>
      status === "rejected" &&
      changes.some(({ patch }) => patch.status === "skipped"),
  );

  return (
    <Card title="Weekly plan review">
      <Body>
        Review proposed workout changes and decide what goes on your calendar.
      </Body>
      {loading && <Body>Loading proposals…</Body>}
      {!loading && !error && proposals.length === 0 && (
        <Body>No plan proposals yet.</Body>
      )}
      {proposals.map((proposal) => (
        <Card
          key={proposal.id}
          title={`Week of ${proposal.week_start} · ${proposal.status}`}
        >
          <Body>{proposal.reason}</Body>
          <Body>{proposal.explanation}</Body>
          {proposal.rejection_reason && (
            <Body>Reason you declined: {proposal.rejection_reason}</Body>
          )}
          {proposal.changes.map(
            ({ session_id, source_snapshot: source, patch }) => {
              const afterDate = patch.scheduled_date ?? source.scheduled_date;
              const afterTime =
                patch.scheduled_time === undefined
                  ? source.scheduled_time
                  : patch.scheduled_time;
              return (
                <Card key={session_id} title={source.title}>
                  <Body>
                    {source.sport} · {source.scheduled_date} ·{" "}
                    {source.scheduled_time ?? "No set time"} ·{" "}
                    {source.time_zone}
                  </Body>
                  {patch.status === "skipped" && (
                    <Body>Change: planned → skipped (recovery).</Body>
                  )}
                  {patch.scheduled_date !== undefined && (
                    <Body>Proposed date: {patch.scheduled_date}</Body>
                  )}
                  {patch.scheduled_time !== undefined && (
                    <Body>
                      Proposed time: {patch.scheduled_time ?? "No set time"}
                    </Body>
                  )}
                  {patch.scheduled_date !== undefined && (
                    <Body>
                      After: {afterDate} · {afterTime ?? "No set time"} ·{" "}
                      {source.time_zone}
                    </Body>
                  )}
                </Card>
              );
            },
          )}
          {proposal.status === "pending" && !decision && (
            <>
              <Action
                title="Review approval"
                onPress={() =>
                  setDecision({ proposalId: proposal.id, kind: "approve" })
                }
                disabled={loading || busy}
              />
              <Action
                title="Reject proposal"
                onPress={() =>
                  setDecision({ proposalId: proposal.id, kind: "reject" })
                }
                disabled={loading || busy}
              />
            </>
          )}
          {proposal.status === "pending" &&
            decision?.proposalId === proposal.id && (
              <>
                {decision.kind === "approve" ? (
                  <Body>Apply these changes to your calendar?</Body>
                ) : (
                  <Field
                    label="Why are you rejecting this proposal?"
                    value={reason}
                    onChangeText={setReason}
                    maxLength={1000}
                    editable={!busy}
                    multiline
                  />
                )}
                <Action
                  title={
                    decision.kind === "approve"
                      ? "Confirm calendar changes"
                      : "Confirm rejection"
                  }
                  onPress={() => void submit(decision)}
                  disabled={
                    busy || (decision.kind === "reject" && !reason.trim())
                  }
                />
                <Action
                  title="Cancel decision"
                  onPress={() => {
                    setDecision(null);
                    setReason("");
                  }}
                  disabled={busy}
                />
              </>
            )}
        </Card>
      ))}
      <Notice>{error}</Notice>
      {!loading && !error && (
        <>
          <ManualWeekMoveDraft
            hasPendingProposal={proposals.some(
              ({ status }) => status === "pending",
            )}
            onDraft={refresh}
            onReconcile={reconcileAfterUncertainDraft}
          />
          <WeeklyRecoveryDraft
            previousReason={rejectedRecovery[0]?.rejection_reason}
            rejectedSessionIds={rejectedRecovery.flatMap(({ changes }) =>
              changes
                .filter(({ patch }) => patch.status === "skipped")
                .map(({ session_id }) => session_id),
            )}
            hasPendingProposal={proposals.some(
              ({ status }) => status === "pending",
            )}
            onDraft={refresh}
          />
        </>
      )}
      {approved && calendarError ? (
        <>
          <Notice>
            Your calendar did not refresh. Check the proposal status below
            before trying again.
          </Notice>
          <Action
            title="Retry calendar refresh"
            onPress={() => void reload()}
          />
        </>
      ) : null}
      <Action
        title="Refresh proposals"
        onPress={refreshAfterDecision}
        disabled={busy || loading}
      />
    </Card>
  );
}
