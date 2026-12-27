import { type ReactNode, useEffect, useState } from "react";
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

export function PlanProposalReview({ children }: { children?: ReactNode }) {
  const { reload, error: calendarError } = usePlanner();
  const [proposals, setProposals] = useState<PlanProposal[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reason, setReason] = useState("");
  const [decision, setDecision] = useState<Decision | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [approved, setApproved] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [decisionMessage, setDecisionMessage] = useState("");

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
    setDecisionMessage("");
    try {
      if (value.kind === "approve") {
        await approvePlanProposal(value.proposalId);
        setApproved(true);
        await reload();
      } else {
        await rejectPlanProposal(value.proposalId, reason);
      }
      setDecisionMessage(
        value.kind === "approve"
          ? "Proposal approved."
          : "Proposal rejected. Your calendar is unchanged.",
      );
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

  function proposalCard(proposal: PlanProposal) {
    return (
      <Card
        key={proposal.id}
        title={
          proposal.status === "pending"
            ? `Review week of ${proposal.week_start}`
            : `Week of ${proposal.week_start} · ${proposal.status}`
        }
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
            const changedSchedule =
              patch.scheduled_date !== undefined ||
              patch.scheduled_time !== undefined;
            return (
              <Card key={session_id} title={source.title}>
                <Body>
                  Original schedule: {source.sport} · {source.scheduled_date} ·{" "}
                  {source.scheduled_time ?? "No set time"} · {source.time_zone}
                </Body>
                {patch.status === "skipped" && (
                  <Body>Change: planned → skipped (recovery).</Body>
                )}
                {changedSchedule && (
                  <Body>
                    Proposed: {afterDate} · {afterTime ?? "No set time"} ·{" "}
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
    );
  }
  const pending = proposals.filter(({ status }) => status === "pending");
  const history = proposals.filter(({ status }) => status !== "pending");

  return (
    <>
      {pending.map(proposalCard)}
      {loading && <Body>Loading proposals…</Body>}
      <Notice>{error || decisionMessage}</Notice>
      {error ? (
        <Action
          title="Refresh proposals"
          onPress={refreshAfterDecision}
          disabled={busy || loading}
        />
      ) : null}
      {children}
      <Card title="Weekly planning">
        {!loading && !error && (
          <>
            <ManualWeekMoveDraft
              hasPendingProposal={pending.length > 0}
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
              hasPendingProposal={pending.length > 0}
              onDraft={refresh}
            />
          </>
        )}
        {approved && calendarError ? (
          <>
            <Notice>
              Your calendar did not refresh. Check proposal history before
              trying again.
            </Notice>
            <Action
              title="Retry calendar refresh"
              onPress={() => void reload()}
            />
          </>
        ) : null}
        {history.length > 0 && (
          <>
            <Action
              title={
                showHistory ? "Hide proposal history" : "Show proposal history"
              }
              onPress={() => setShowHistory(!showHistory)}
            />
            {showHistory && history.map(proposalCard)}
          </>
        )}
        {!error && (
          <Action
            title="Refresh proposals"
            onPress={refreshAfterDecision}
            disabled={busy || loading}
          />
        )}
      </Card>
    </>
  );
}
