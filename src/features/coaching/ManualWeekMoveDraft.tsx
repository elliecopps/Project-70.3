import { useEffect, useMemo, useRef, useState } from "react";
import { Action, Field, Notice } from "../../components/ui/Form";
import { Body, Card } from "../../components/ui/Screen";
import { useAccount } from "../account/AccountProvider";
import { usePlanner } from "../planner/PlannerProvider";
import {
  localDateSchema,
  localTimeSchema,
  mondayOf,
  shiftDate,
  todayInZone,
} from "../planner/schema";
import {
  draftManualMoveProposal,
  loadWeeklyReviewContext,
  ReviewCandidate,
} from "./planProposals";

type ReviewContext = Awaited<ReturnType<typeof loadWeeklyReviewContext>>;

function createManualRequestId() {
  // The key deduplicates retries. The server authorizes by signed-in athlete.
  const first = Math.random().toString(36).slice(2).padEnd(10, "0");
  const second = Math.random().toString(36).slice(2).padEnd(10, "0");
  return `${Date.now().toString(36)}-${first}-${second}`;
}

export function ManualWeekMoveDraft({
  hasPendingProposal,
  onDraft,
  onReconcile,
}: {
  hasPendingProposal: boolean;
  onDraft: () => void;
  onReconcile: () => Promise<boolean>;
}) {
  const { session } = useAccount();
  const {
    activities,
    reload,
    loading: trainingLoading,
    error: trainingError,
  } = usePlanner();
  const [context, setContext] = useState<ReviewContext>();
  const [selectedId, setSelectedId] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [stale, setStale] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const request = useRef<{ details: string; id: string } | null>(null);

  useEffect(() => {
    let active = true;
    void loadWeeklyReviewContext()
      .then((loaded) => {
        if (active) setContext(loaded);
      })
      .catch(() => {
        if (active)
          setError(
            "Could not load upcoming plan sessions. Retry when connected.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  const candidates = useMemo(() => {
    if (!context || trainingLoading || trainingError) return [];
    return context.candidates.filter(
      (item) =>
        item.scheduled_date > todayInZone(item.time_zone) &&
        !activities.some((activity) => activity.planned_session_id === item.id),
    );
  }, [activities, context, trainingError, trainingLoading]);
  const selected = candidates.find(({ id }) => id === selectedId);

  function choose(candidate: ReviewCandidate) {
    setSelectedId(candidate.id);
    setDate(candidate.scheduled_date);
    setTime(candidate.scheduled_time?.slice(0, 5) ?? "");
    setError("");
  }

  async function draft() {
    if (!session || !context || !selected || hasPendingProposal) return;
    setError("");
    const parsedDate = localDateSchema.safeParse(date);
    const enteredTime = time === "" ? null : localTimeSchema.safeParse(time);
    if (!parsedDate.success || (enteredTime !== null && !enteredTime.success)) {
      setError(
        "Enter a valid local date (YYYY-MM-DD) and time (HH:MM), or leave time unset.",
      );
      return;
    }
    const weekStart = mondayOf(selected.scheduled_date);
    if (
      parsedDate.data <= todayInZone(selected.time_zone) ||
      parsedDate.data < weekStart ||
      parsedDate.data >= shiftDate(weekStart, 7)
    ) {
      setError("Choose a future date in the selected workout's week.");
      return;
    }
    const enteredMinutes = enteredTime === null ? null : enteredTime.data;
    if (
      parsedDate.data === selected.scheduled_date &&
      enteredMinutes === (selected.scheduled_time?.slice(0, 5) ?? null)
    ) {
      setError("Choose a different date or time before saving this move.");
      return;
    }
    setBusy(true);
    try {
      const chosenTime =
        enteredTime === null
          ? null
          : enteredTime.data === selected.scheduled_time?.slice(0, 5)
            ? selected.scheduled_time
            : enteredTime.data;
      const details = JSON.stringify([
        selected.id,
        selected.updated_at,
        selected.plan.version,
        parsedDate.data,
        chosenTime,
      ]);
      if (request.current?.details !== details) {
        request.current = { details, id: createManualRequestId() };
      }
      await draftManualMoveProposal(
        selected,
        parsedDate.data,
        chosenTime,
        request.current.id,
      );
      request.current = null;
      setSelectedId("");
      setDate("");
      setTime("");
      onDraft();
    } catch (cause) {
      if (
        typeof cause === "object" &&
        cause !== null &&
        "code" in cause &&
        (cause.code === "40001" || cause.code === "P0002")
      ) {
        setStale(true);
        setError(
          "The plan or workout changed. Reload upcoming sessions to review the current schedule.",
        );
        return;
      }
      setUnconfirmed(true);
      setError(
        "Could not confirm whether the proposal was saved. Checking proposals before allowing another attempt…",
      );
      try {
        const pendingFound = await onReconcile();
        setUnconfirmed(false);
        setError(
          pendingFound
            ? "A pending proposal was found and is shown above. Review it before continuing."
            : "No pending proposal was found. Your entered move is still here; retry saving if you still want it.",
        );
      } catch {
        setError(
          "Could not confirm whether the proposal was saved. Refresh proposals before trying again.",
        );
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Plan a move you choose">
      <Body>
        Select a workout scheduled within the next seven days. Enter its new
        local date and time in the same plan week. This preview is based on the
        displayed plan. After saving, review the server-captured before and
        after values; your calendar changes only after you approve it.
      </Body>
      <Body>
        This manual move does not check access, recovery spacing, or calendar
        conflicts. Date and time use the session timezone; daylight-saving time
        transitions are not checked yet.
      </Body>
      {loading ? <Body>Loading upcoming plan sessions…</Body> : null}
      {!loading && trainingLoading ? (
        <Body>Checking recorded workouts…</Body>
      ) : null}
      {!loading && trainingError ? (
        <Body>Refresh training records before drafting a schedule change.</Body>
      ) : null}
      {!loading &&
      !trainingLoading &&
      !trainingError &&
      candidates.length === 0 ? (
        <Body>No future planned workouts are available to move.</Body>
      ) : null}
      {candidates.map((candidate) => (
        <Action
          key={candidate.id}
          title={`${candidate.title} · ${candidate.sport} · ${candidate.scheduled_date} · ${candidate.scheduled_time?.slice(0, 5) ?? "No set time"} · ${candidate.plan.name}`}
          selected={selectedId === candidate.id}
          onPress={() => choose(candidate)}
          disabled={busy || hasPendingProposal}
        />
      ))}
      {selected ? (
        <>
          <Body>
            Before: {selected.scheduled_date} ·{" "}
            {selected.scheduled_time ?? "No set time"} · {selected.time_zone}
          </Body>
          <Field
            label="New local date (YYYY-MM-DD)"
            value={date}
            onChangeText={setDate}
            editable={!busy && !hasPendingProposal}
          />
          <Field
            label="New local time (HH:MM, optional)"
            value={time}
            onChangeText={setTime}
            editable={!busy && !hasPendingProposal}
          />
          <Body>
            After: {date || "Enter a date"} ·{" "}
            {time
              ? time === selected.scheduled_time?.slice(0, 5)
                ? selected.scheduled_time
                : time
              : "No set time"}{" "}
            · {selected.time_zone}
          </Body>
          <Action
            title={busy ? "Saving proposal…" : "Save proposal for review"}
            onPress={() => void draft()}
            disabled={busy || hasPendingProposal || unconfirmed || stale}
          />
        </>
      ) : null}
      {hasPendingProposal ? (
        <Body>Review the open proposal before preparing another.</Body>
      ) : null}
      <Notice>{error}</Notice>
      {!loading && (stale || error.startsWith("Could not load")) ? (
        <Action
          title="Retry upcoming sessions"
          onPress={() => {
            if (stale) void reload();
            setSelectedId("");
            setContext(undefined);
            setStale(false);
            setError("");
            setLoading(true);
            setAttempt((value) => value + 1);
          }}
        />
      ) : null}
    </Card>
  );
}
