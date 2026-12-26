import { useEffect, useState } from "react";
import { Action, Field, Notice } from "../../components/ui/Form";
import { Body, Card } from "../../components/ui/Screen";
import {
  loadActiveTrainingPosition,
  saveActiveTrainingPosition,
} from "./repository";
import {
  localToday,
  phaseLabels,
  TrainingPhase,
  TrainingPosition,
  trainingPositionInputSchema,
  weekNumberAt,
} from "./trainingPosition";

const phases = Object.keys(phaseLabels) as TrainingPhase[];

export function TrainingPositionCard() {
  const [plan, setPlan] = useState<{
    id: string;
    name: string;
    version: number;
  } | null>(null);
  const [position, setPosition] = useState<TrainingPosition | null>(null);
  const [phase, setPhase] = useState<TrainingPhase>("base");
  const [anchorDate, setAnchorDate] = useState("");
  const [week, setWeek] = useState("1");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    loadActiveTrainingPosition()
      .then((result) => {
        if (!active) return;
        setPlan(result.plan);
        setPosition(result.position);
        if (result.position) {
          setPhase(result.position.phase);
          setAnchorDate(result.position.anchor_date);
          setWeek(String(result.position.anchor_week_number));
        }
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
  }, [attempt]);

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
        <Action
          title="Retry plan position"
          onPress={() => {
            setError("");
            setLoading(true);
            setAttempt((x) => x + 1);
          }}
        />
      </Card>
    );
  if (!plan)
    return (
      <Card title="Current plan position">
        <Body>You do not have an active plan yet.</Body>
      </Card>
    );

  return (
    <Card title="Current plan position">
      <Body>
        {plan.name} · plan version {plan.version}
      </Body>
      {position ? (
        <Body>
          Confirmed: {phaseLabels[position.phase]}, week{" "}
          {weekNumberAt(position, localToday())}. Based on your Monday anchor{" "}
          {position.anchor_date} at week {position.anchor_week_number}.
        </Body>
      ) : (
        <Body>
          No position is confirmed for this plan. Set the phase and the week you
          are currently in; older plans are not assigned a week automatically.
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
          title={`${phase === item ? "Selected: " : ""}${phaseLabels[item]}`}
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
      />
      <Field
        label="Week number on that date"
        value={week}
        onChangeText={setWeek}
        keyboardType="number-pad"
        maxLength={3}
      />
      <Action
        title={saving ? "Saving…" : "Save confirmed position"}
        onPress={() => void save()}
        disabled={saving}
      />
      <Notice>{error || message}</Notice>
    </Card>
  );
}
