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
  draftManualWeekProposal,
  loadWeeklyReviewContext,
  ReviewCandidate,
} from "./planProposals";

type ReviewContext = Awaited<ReturnType<typeof loadWeeklyReviewContext>>;
type Move = {
  sessionId: string;
  scheduledDate: string;
  scheduledTime: string | null;
  candidate: ReviewCandidate;
};
function createManualRequestId() {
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
  const [moves, setMoves] = useState<Move[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [editing, setEditing] = useState(false);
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
  const first = moves[0]?.candidate;
  const eligible = (item: ReviewCandidate) =>
    !first ||
    (item.plan.id === first.plan.id &&
      mondayOf(item.scheduled_date) === mondayOf(first.scheduled_date));

  function choose(candidate: ReviewCandidate) {
    const existing = moves.find((move) => move.sessionId === candidate.id);
    setSelectedId(candidate.id);
    setDate(existing?.scheduledDate ?? candidate.scheduled_date);
    setTime(
      existing
        ? (existing.scheduledTime?.slice(0, 5) ?? "")
        : (candidate.scheduled_time?.slice(0, 5) ?? ""),
    );
    setEditing(true);
    setError("");
  }
  function stageMove() {
    if (!selected) return;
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
    const chosenTime =
      enteredTime === null
        ? null
        : enteredTime.data === selected.scheduled_time?.slice(0, 5)
          ? selected.scheduled_time
          : enteredTime.data;
    if (
      parsedDate.data === selected.scheduled_date &&
      chosenTime === selected.scheduled_time
    ) {
      setError("Choose a different date or time before adding this move.");
      return;
    }
    setMoves((current) => [
      ...current.filter((move) => move.sessionId !== selected.id),
      {
        sessionId: selected.id,
        scheduledDate: parsedDate.data,
        scheduledTime: chosenTime,
        candidate: selected,
      },
    ]);
    setSelectedId("");
    setEditing(false);
    setError("");
  }
  async function draft() {
    if (
      !session ||
      !context ||
      !first ||
      hasPendingProposal ||
      moves.length === 0
    )
      return;
    setError("");
    setBusy(true);
    try {
      const normalizedMoves = [...moves]
        .sort((a, b) => a.sessionId.localeCompare(b.sessionId))
        .map(({ sessionId, scheduledDate, scheduledTime, candidate }) => ({
          sessionId,
          expectedUpdatedAt: candidate.updated_at,
          scheduledDate,
          scheduledTime,
        }));
      const details = JSON.stringify([
        first.plan.id,
        first.plan.version,
        normalizedMoves,
      ]);
      if (request.current?.details !== details)
        request.current = { details, id: createManualRequestId() };
      await draftManualWeekProposal(
        moves.map((move) => move.candidate),
        moves.map((move) => ({
          sessionId: move.sessionId,
          scheduledDate: move.scheduledDate,
          scheduledTime: move.scheduledTime,
        })),
        request.current.id,
      );
      request.current = null;
      setMoves([]);
      setSelectedId("");
      setEditing(false);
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
            : "No pending proposal was found. Your staged moves are still here; retry saving if you still want them.",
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
  const moveCandidate = (move: Move) => move.candidate;

  return (
    <Card title="Plan moves you choose">
      <Body>
        Select future workouts from one plan week, stage each move, then review
        the full proposal. Your calendar changes only after you approve it.
      </Body>
      <Body>
        This manual move does not check access, recovery spacing, or calendar
        conflicts. Date and time use each session timezone; daylight-saving time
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
          disabled={
            busy ||
            hasPendingProposal ||
            !eligible(candidate) ||
            (moves.length >= 14 &&
              !moves.some((move) => move.sessionId === candidate.id)) ||
            (moves.some((move) => move.sessionId === candidate.id) &&
              selectedId !== candidate.id)
          }
        />
      ))}
      {moves.length >= 14 ? (
        <Body>
          A proposal can include up to 14 moves. Remove a move before adding
          another.
        </Body>
      ) : null}
      {editing && selected ? (
        <>
          <Body>
            Editing: {selected.title} · Before: {selected.scheduled_date} ·{" "}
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
            After: {date || "Enter a date"} · {time || "No set time"} ·{" "}
            {selected.time_zone}
          </Body>
          <Action
            title="Add move to proposal"
            onPress={stageMove}
            disabled={busy || hasPendingProposal}
          />
          <Action
            title="Cancel edit"
            onPress={() => {
              setEditing(false);
              setSelectedId("");
            }}
            disabled={busy}
          />
        </>
      ) : null}
      {editing && !selected ? (
        <>
          <Body>
            This workout is no longer available to edit. Cancel or reload
            upcoming sessions.
          </Body>
          <Action
            title="Cancel edit"
            onPress={() => {
              setEditing(false);
              setSelectedId("");
            }}
            disabled={busy}
          />
        </>
      ) : null}
      {moves.length ? (
        <>
          <Body>
            Proposal preview · {moves.length}{" "}
            {moves.length === 1 ? "move" : "moves"}
          </Body>
          {moves.map((move) => {
            const candidate = moveCandidate(move);
            return (
              <Card key={move.sessionId} title={candidate.title}>
                <Body>
                  Before: {candidate.scheduled_date} ·{" "}
                  {candidate.scheduled_time ?? "No set time"} ·{" "}
                  {candidate.time_zone}
                </Body>
                <Body>
                  After: {move.scheduledDate} ·{" "}
                  {move.scheduledTime ?? "No set time"} · {candidate.time_zone}
                </Body>
                {!candidates.some((item) => item.id === move.sessionId) ? (
                  <Body>
                    This staged workout is no longer eligible. Remove it before
                    saving.
                  </Body>
                ) : null}
                <Action
                  title="Edit move"
                  onPress={() => choose(move.candidate)}
                  disabled={
                    busy ||
                    hasPendingProposal ||
                    !candidates.some((item) => item.id === move.sessionId)
                  }
                />
                <Action
                  title="Remove move"
                  onPress={() => {
                    setMoves((current) =>
                      current.filter(
                        (item) => item.sessionId !== move.sessionId,
                      ),
                    );
                    if (selectedId === move.sessionId) {
                      setSelectedId("");
                      setEditing(false);
                    }
                    request.current = null;
                  }}
                  disabled={busy || hasPendingProposal}
                />
              </Card>
            );
          })}
          <Action
            title={busy ? "Saving proposal…" : "Save proposal for review"}
            onPress={() => void draft()}
            disabled={
              busy ||
              hasPendingProposal ||
              unconfirmed ||
              stale ||
              editing ||
              moves.some(
                (move) =>
                  !candidates.some(
                    (candidate) => candidate.id === move.sessionId,
                  ),
              )
            }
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
            setMoves([]);
            setSelectedId("");
            setEditing(false);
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
