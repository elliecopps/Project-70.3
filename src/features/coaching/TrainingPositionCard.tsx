import { useEffect, useState } from "react";
import { Action, Field, Notice } from "../../components/ui/Form";
import { todayInZone } from "../planner/schema";
import { Body, Card } from "../../components/ui/Screen";
import {
  loadActiveTrainingPosition,
  type ActivePositionPlan,
  saveActiveTrainingPosition,
} from "./repository";
import {
  phaseLabels,
  TrainingPhase,
  TrainingPosition,
  trainingPositionInputSchema,
  weekNumberAt,
} from "./trainingPosition";

const phases = Object.keys(phaseLabels) as TrainingPhase[];

export function TrainingPositionCard() {
  const [plans, setPlans] = useState<ActivePositionPlan[]>([]);
  const [plan, setPlan] = useState<ActivePositionPlan | null>(null);
  const [selectedPlanId, setSelectedPlanId] = useState<string>();
  const [position, setPosition] = useState<TrainingPosition | null>(null);
  const [phase, setPhase] = useState<TrainingPhase | null>(null);
  const [timeZone, setTimeZone] = useState<string | null>(null);
  const [anchorDate, setAnchorDate] = useState("");
  const [week, setWeek] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    loadActiveTrainingPosition(selectedPlanId)
      .then((result) => {
        if (!active) return;
        setPlans(result.plans);
        setPlan(result.plan);
        setPosition(result.position);
        setTimeZone(result.timeZone);
        setPhase(result.position?.phase ?? null);
        setAnchorDate(result.position?.anchor_date ?? "");
        setWeek(
          result.position ? String(result.position.anchor_week_number) : "",
        );
      })
      .catch((cause: unknown) => {
        if (active)
          setError(
            cause instanceof Error
              ? cause.message
              : "Could not load your plan position.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [attempt, selectedPlanId]);

  function reloadPosition() {
    setError("");
    setMessage("");
    setLoading(true);
    setPlan(null);
    setAttempt((value) => value + 1);
  }

  async function save() {
    setError("");
    setMessage("");
    const parsed = trainingPositionInputSchema.safeParse({
      phase,
      anchor_date: anchorDate.trim(),
      anchor_week_number: Number(week),
    });
    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message ?? "Check the plan position details.",
      );
      return;
    }
    if (!plan) return;
    setSaving(true);
    try {
      const saved = await saveActiveTrainingPosition(
        plan.id,
        parsed.data,
        position?.updated_at ?? null,
      );
      setPosition(saved);
      setMessage("Your plan position is saved.");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not save your plan position.",
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading)
    return (
      <Card title="Current plan position">
        <Body>Loading your active plan…</Body>
      </Card>
    );
  if (error && !plan)
    return (
      <Card title="Current plan position">
        <Notice>{error}</Notice>
        <Action title="Retry plan position" onPress={reloadPosition} />
      </Card>
    );
  if (plans.length === 0)
    return (
      <Card title="Current plan position">
        <Body>You do not have an active plan yet.</Body>
        <Action title="Reload active plans" onPress={reloadPosition} />
      </Card>
    );

  const today = timeZone ? todayInZone(timeZone) : null;
  const displayWeek =
    position && today && today >= position.anchor_date
      ? weekNumberAt(position, today)
      : null;

  return (
    <Card title="Current plan position">
      {plans.length > 1 && (
        <>
          <Body>Choose the active plan to review.</Body>
          {plans.map((item) => (
            <Action
              key={item.id}
              title={item.name}
              selected={plan?.id === item.id}
              disabled={saving}
              onPress={() => {
                if (item.id === selectedPlanId) return;
                setError("");
                setMessage("");
                setLoading(true);
                setPlan(null);
                setSelectedPlanId(item.id);
              }}
            />
          ))}
        </>
      )}
      {plan && (
        <>
          <Body>
            {plan.name} · plan version {plan.version}
          </Body>
          {position ? (
            <Body>
              {phaseLabels[position.phase]} was confirmed for week{" "}
              {position.anchor_week_number}
              {" · Monday "}
              {position.anchor_date}.
              {displayWeek !== null &&
                ` Current plan week: ${displayWeek} (${timeZone}).`}
            </Body>
          ) : (
            <Body>
              No position is confirmed for this plan. Set the phase and the week
              you are currently in; older plans are not assigned a week
              automatically.
            </Body>
          )}
          <Body>
            Position is athlete-confirmed. Calendar dates only calculate the
            displayed week; they do not change your plan or schedule.
          </Body>
          <Body>Training phase</Body>
          {phases.map((item) => (
            <Action
              key={item}
              title={phaseLabels[item]}
              selected={phase === item}
              onPress={() => setPhase(item)}
              disabled={saving}
            />
          ))}
          <Field
            label="Monday anchor date (YYYY-MM-DD)"
            value={anchorDate}
            onChangeText={setAnchorDate}
            placeholder="2027-01-04"
            maxLength={10}
            editable={!saving}
          />
          <Field
            label="Week number on that date"
            value={week}
            onChangeText={setWeek}
            keyboardType="number-pad"
            maxLength={3}
            editable={!saving}
          />
          <Action
            title={saving ? "Saving…" : "Save confirmed position"}
            onPress={() => void save()}
            disabled={saving}
          />
          <Notice>{error || message}</Notice>
          {Boolean(error) && (
            <Action
              title="Reload saved position"
              onPress={reloadPosition}
              disabled={saving}
            />
          )}
        </>
      )}
    </Card>
  );
}
