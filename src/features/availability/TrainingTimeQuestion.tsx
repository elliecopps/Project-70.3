import { useCallback, useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { Action, Field, Notice } from "../../components/ui/Form";
import { Body, Card } from "../../components/ui/Screen";
import {
  WeeklyTrainingMinutes,
  weeklyTrainingMinutesSchema,
} from "./trainingTime";
import { weekdays } from "./model";
import { loadTrainingTime, saveTrainingTime } from "./trainingTimeRepository";

type Draft = [string, string, string, string, string, string, string];
const emptyDraft = (): Draft => ["", "", "", "", "", "", ""];
const toDraft = (minutes: WeeklyTrainingMinutes | null): Draft =>
  minutes
    ? (minutes.map((value) => (value === null ? "" : String(value))) as Draft)
    : emptyDraft();

function summary(minutes: WeeklyTrainingMinutes): string {
  const known = minutes.flatMap((value, index) =>
    value === null ? [] : [`${weekdays[index].slice(0, 3)} ${value} min`],
  );
  return known.length ? known.join(" · ") : "Not set";
}

export function TrainingTimeQuestion({ ownerId }: { ownerId: string }) {
  const [minutes, setMinutes] = useState<WeeklyTrainingMinutes | null>(null);
  const [revision, setRevision] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [expanded, setExpanded] = useState(false);
  const [skipped, setSkipped] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
  const loadGeneration = useRef(0);
  const busyRef = useRef(false);

  const refresh = useCallback(async () => {
    const generation = ++loadGeneration.current;
    setBusy(true);
    setError("");
    try {
      const result = await loadTrainingTime(ownerId);
      if (generation !== loadGeneration.current) return;
      setMinutes(result.minutes);
      setRevision(result.revision);
      setDraft(toDraft(result.minutes));
      setConflict(false);
      setLoaded(true);
    } catch {
      if (generation === loadGeneration.current) {
        setLoaded(false);
        setError(
          "Could not load your usual training time. Check your connection and retry.",
        );
      }
    } finally {
      if (generation === loadGeneration.current) setBusy(false);
    }
  }, [ownerId]);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) void refresh();
    });
    return () => {
      cancelled = true;
      loadGeneration.current += 1;
    };
  }, [refresh]);

  async function save() {
    const parsed: (number | null)[] = [];
    for (let index = 0; index < draft.length; index += 1) {
      const value = draft[index].trim();
      if (value === "") {
        parsed.push(null);
        continue;
      }
      const number = Number(value);
      if (!/^\d+$/.test(value) || !Number.isInteger(number) || number > 1440) {
        setError(
          `Enter a whole number from 0 to 1440 for ${weekdays[index]}, or leave it blank if unknown.`,
        );
        return;
      }
      parsed.push(number);
    }
    const next = weeklyTrainingMinutesSchema.parse(parsed);
    const valueToSave = next.every((value) => value === null) ? null : next;
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await saveTrainingTime(ownerId, valueToSave, revision);
      if (result === null) {
        setConflict(true);
        setError(
          "Your training time changed in another session. Reload the latest values before editing again.",
        );
        return;
      }
      setMinutes(result.minutes);
      setRevision(result.revision);
      setDraft(toDraft(result.minutes));
      setExpanded(false);
      setSkipped(false);
    } catch {
      setError(
        "Could not save your training time. Your entries are still here; try again.",
      );
    } finally {
      setBusy(false);
      busyRef.current = false;
    }
  }

  if (!loaded) {
    return (
      <Card title="Usual training time">
        {error ? <Notice>{error}</Notice> : <Body>Loading…</Body>}
        {error ? (
          <Action
            title="Retry loading training time"
            onPress={() => void refresh()}
            disabled={busy}
          />
        ) : null}
      </Card>
    );
  }

  const hasSavedValues = minutes !== null;
  const unchanged = toDraft(minutes).every(
    (value, index) => value === draft[index],
  );
  if (!expanded) {
    return (
      <Card title="Usual training time">
        {error ? <Notice>{error}</Notice> : null}
        {hasSavedValues ? (
          <Body>{summary(minutes)}</Body>
        ) : skipped ? (
          <Body>Skipped for now · not saved</Body>
        ) : (
          <>
            <Body>
              How many minutes can you usually train each day? Leave a day blank
              if you are unsure; enter 0 if you cannot train that day.
            </Body>
            <Body>
              Skipping leaves your training time unknown and saves nothing.
            </Body>
          </>
        )}
        {hasSavedValues ? (
          <Action
            title="Edit training time"
            variant="secondary"
            compact
            onPress={() => {
              setError("");
              setExpanded(true);
            }}
          />
        ) : (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            <Action
              title="Set training time"
              compact
              onPress={() => {
                setError("");
                setSkipped(false);
                setExpanded(true);
              }}
            />
            {!skipped ? (
              <Action
                title="Skip for now"
                variant="quiet"
                compact
                onPress={() => {
                  setSkipped(true);
                  setError("");
                }}
              />
            ) : null}
          </View>
        )}
      </Card>
    );
  }

  return (
    <Card title="Usual training time">
      <Body>
        Enter the minutes you can usually make available. Leave a day blank if
        you do not know; 0 means none.
      </Body>
      {weekdays.map((day, index) => (
        <Field
          key={day}
          label={day}
          accessibilityLabel={`${day} usual minutes available, 0 to 1440 minutes; blank means unknown`}
          value={draft[index]}
          onChangeText={(value) =>
            setDraft(
              (current) =>
                current.map((item, itemIndex) =>
                  itemIndex === index ? value : item,
                ) as Draft,
            )
          }
          keyboardType="number-pad"
          editable={!busy && !conflict}
        />
      ))}
      {error ? <Notice>{error}</Notice> : null}
      {conflict ? (
        <Body>
          Reloading replaces your unsaved entries with the latest saved values.
        </Body>
      ) : null}
      {conflict ? (
        <Action
          title="Reload latest training time"
          variant="secondary"
          onPress={() => void refresh()}
          disabled={busy}
        />
      ) : null}
      <Action
        title="Save training time"
        compact
        onPress={() => void save()}
        disabled={busy || conflict || unchanged}
      />
      <Action
        title="Cancel"
        variant="quiet"
        compact
        onPress={() => {
          setDraft(toDraft(minutes));
          setError("");
          setConflict(false);
          setExpanded(false);
        }}
        disabled={busy}
      />
    </Card>
  );
}
