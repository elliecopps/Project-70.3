import { Fragment, type ReactNode, useEffect, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { Action, Field, Notice } from "../../components/ui/Form";
import { Body, Card, Screen } from "../../components/ui/Screen";
import { usePlanner } from "../planner/PlannerProvider";
import { WeeklyRecoveryDraft } from "./WeeklyRecoveryDraft";
import { ManualWeekMoveDraft } from "./ManualWeekMoveDraft";
import { ProposalDateComparison } from "./ProposalDateComparison";
import { palette } from "../../components/ui/palette";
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

  function cancelDecision() {
    if (busy) return;
    setDecision(null);
    setReason("");
    setError("");
  }

  const rejectedRecovery = proposals.filter(
    ({ status, changes }) =>
      status === "rejected" &&
      changes.some(({ patch }) => patch.status === "skipped"),
  );

  function proposalCard(proposal: PlanProposal) {
    const isPending = proposal.status === "pending";
    const isOnlyPending =
      isPending &&
      proposals.filter(({ status }) => status === "pending").length === 1;
    const sports = [
      ...new Set(
        proposal.changes.map(({ source_snapshot }) => source_snapshot.sport),
      ),
    ];
    const sportTitle =
      sports.length > 1
        ? sports
            .map((sport) =>
              sport.replace(/^./, (letter) => letter.toUpperCase()),
            )
            .join(" · ")
        : (sports[0]?.replace(/^./, (letter) => letter.toUpperCase()) ??
          "Training");
    const requiresNewDraft =
      isPending &&
      proposal.changes.some(
        ({ source_snapshot, patch }) =>
          source_snapshot.scheduled_time !== null ||
          patch.scheduled_time !== undefined,
      );
    const content = (
      <>
        <Text
          accessibilityRole="header"
          style={isPending ? styles.pendingTitle : styles.historyTitle}
        >
          {isPending
            ? `Pending proposal · ${sportTitle}`
            : `Week of ${proposal.week_start} · ${proposal.status}`}
        </Text>
        <Text style={isPending ? styles.pendingText : styles.historyText}>
          {isPending
            ? proposal.reason
            : `Review week of ${proposal.week_start}`}
        </Text>
        {proposal.status !== "pending" && <Body>{proposal.reason}</Body>}
        {isPending ? (
          <Text style={styles.pendingText}>{proposal.explanation}</Text>
        ) : (
          <Body>{proposal.explanation}</Body>
        )}
        {isOnlyPending ? (
          <Text style={styles.pendingText}>
            Your calendar changes only after you approve this proposal.
          </Text>
        ) : null}
        {proposal.rejection_reason && (
          <Body>Reason you declined: {proposal.rejection_reason}</Body>
        )}
        {proposal.changes.map(
          ({ session_id, source_snapshot: source, patch }) => (
            <Card key={session_id} title={source.title}>
              {patch.scheduled_date ? (
                <ProposalDateComparison
                  original={source.scheduled_date}
                  proposed={patch.scheduled_date}
                  sport={source.sport}
                />
              ) : (
                <Body>
                  Original schedule: {source.sport} · {source.scheduled_date}
                </Body>
              )}
              {patch.status === "skipped" && (
                <Body>Change: planned → skipped (recovery).</Body>
              )}
            </Card>
          ),
        )}
        {isPending && !decision && (
          <>
            {requiresNewDraft ? (
              <Text style={styles.pendingText}>
                This proposal predates day-only scheduling. Reject it and
                prepare a new draft to review the updated dates.
              </Text>
            ) : (
              <ProposalAction
                title="Review change"
                kind="approve"
                onPress={() =>
                  setDecision({ proposalId: proposal.id, kind: "approve" })
                }
                disabled={loading || busy}
              />
            )}
            <ProposalAction
              title="Reject proposal"
              kind="reject"
              onPress={() =>
                setDecision({ proposalId: proposal.id, kind: "reject" })
              }
              disabled={loading || busy}
            />
          </>
        )}
      </>
    );
    return (
      <Fragment key={proposal.id}>
        {isPending ? (
          <View style={styles.pendingCard}>{content}</View>
        ) : (
          <Card>{content}</Card>
        )}
        {isPending && decision?.proposalId === proposal.id && (
          <Modal visible animationType="slide" onRequestClose={cancelDecision}>
            <View style={{ flex: 1 }} accessibilityViewIsModal>
              <Screen
                demo={false}
                standalone
                eyebrow={`WEEK OF ${proposal.week_start}`}
                title={
                  decision.kind === "approve"
                    ? "Confirm calendar changes"
                    : "Reject this proposal"
                }
              >
                {decision.kind === "approve" ? (
                  <>
                    <Body>Apply these changes to your calendar?</Body>
                    {proposal.changes.map(
                      ({ session_id, source_snapshot, patch }) => (
                        <Card key={session_id} title={source_snapshot.title}>
                          {patch.scheduled_date ? (
                            <ProposalDateComparison
                              original={source_snapshot.scheduled_date}
                              proposed={patch.scheduled_date}
                              sport={source_snapshot.sport}
                            />
                          ) : null}
                          {patch.status === "skipped" && (
                            <Body>
                              Skip the workout scheduled for{" "}
                              {source_snapshot.scheduled_date}.
                            </Body>
                          )}
                        </Card>
                      ),
                    )}
                    <Body>
                      Plan version under review · {proposal.base_plan_version}
                    </Body>
                  </>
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
                <Notice>{error}</Notice>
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
                {Boolean(error) && (
                  <Action
                    title="Refresh proposals"
                    variant="secondary"
                    onPress={refreshAfterDecision}
                    disabled={busy || loading}
                  />
                )}
                <Action
                  title="Cancel decision"
                  variant="quiet"
                  onPress={cancelDecision}
                  disabled={busy}
                />
              </Screen>
            </View>
          </Modal>
        )}
      </Fragment>
    );
  }
  const pending = proposals.filter(({ status }) => status === "pending");
  const history = proposals.filter(({ status }) => status !== "pending");

  return (
    <>
      {pending.length > 1 && (
        <Card title={`${pending.length} proposals need your review`}>
          <Body>Your calendar changes only after you approve a proposal.</Body>
        </Card>
      )}
      {pending.map(proposalCard)}
      {loading && <Body>Loading proposals…</Body>}
      {!decision && <Notice>{error || decisionMessage}</Notice>}
      {!decision && error ? (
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

const styles = StyleSheet.create({
  pendingCard: {
    backgroundColor: palette.forest,
    borderColor: palette.forest,
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    gap: 9,
  },
  pendingTitle: {
    color: palette.spring,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 1,
  },
  pendingText: { color: "#FFFFFF", fontSize: 15, lineHeight: 22 },
  historyTitle: {
    color: palette.ink,
    fontSize: 18,
    lineHeight: 24,
    fontWeight: "700",
  },
  historyText: { color: palette.muted, fontSize: 15, lineHeight: 22 },
  proposalAction: {
    minHeight: 48,
    maxWidth: "100%",
    alignSelf: "flex-start",
    justifyContent: "center",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 8,
  },
  approveAction: { backgroundColor: palette.spring },
  rejectAction: {
    backgroundColor: "transparent",
    borderWidth: 1,
    borderColor: "#FFFFFF",
  },
  approveActionText: { color: palette.forest, fontSize: 15, fontWeight: "700" },
  rejectActionText: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
});

function ProposalAction({
  title,
  onPress,
  disabled,
  kind,
}: {
  title: string;
  onPress: () => void;
  disabled: boolean;
  kind: "approve" | "reject";
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.proposalAction,
        kind === "approve" ? styles.approveAction : styles.rejectAction,
        (pressed || disabled) && { opacity: disabled ? 0.55 : 0.8 },
      ]}
    >
      <Text
        style={
          kind === "approve"
            ? styles.approveActionText
            : styles.rejectActionText
        }
      >
        {title}
      </Text>
    </Pressable>
  );
}
