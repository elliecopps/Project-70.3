import { useRouter } from "expo-router";
import { supabase } from "../../src/lib/supabase";
import { PersonalCalendar } from "../../src/features/planner/PlannerScreens";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTrainingSessions } from "../../src/app-state/useTrainingSessions";
import { Body, Screen } from "../../src/components/ui/Screen";
import { WorkoutCard } from "../../src/components/ui/WorkoutCard";
import { palette } from "../../src/components/ui/palette";
import {
  LocalDate,
  ScheduledAt,
  formatDate,
  trainingStore,
  weekDates,
} from "../../src/features/training/model";

const startDate: LocalDate = "2026-12-28";

function DemoCalendar() {
  const router = useRouter();
  const sessions = useTrainingSessions();
  const dates = useMemo(() => weekDates(startDate), []);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [destination, setDestination] = useState<LocalDate | null>(null);
  const [message, setMessage] = useState("");
  const selected = sessions.find((session) => session.id === selectedId);

  const confirm = () => {
    if (!selected || !destination) return;
    const scheduledAt: ScheduledAt = {
      date: destination,
      time: selected.scheduledAt.time,
      timeZone: selected.scheduledAt.timeZone,
    };
    trainingStore.moveSession(selected.id, scheduledAt);
    setMessage(
      `Moved ${selected.title} to ${formatDate(destination)} at ${scheduledAt.time}.`,
    );
    setSelectedId(null);
    setDestination(null);
  };

  return (
    <Screen title="Calendar">
      <Body>
        Example week · tap a workout, choose a new date, then confirm.
      </Body>
      <View style={styles.week}>
        {dates.map((date) => {
          const entries = sessions.filter(
            (session) => session.scheduledAt.date === date,
          );
          return (
            <View key={date} style={styles.day}>
              <Text style={styles.dayName}>{formatDate(date)}</Text>
              {entries.length ? (
                entries.map((session) => (
                  <Pressable
                    key={session.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: selectedId === session.id }}
                    accessibilityLabel={`${session.scheduledAt.time} ${session.title}`}
                    onPress={() => {
                      setSelectedId(session.id);
                      setDestination(null);
                      setMessage("");
                    }}
                    style={[
                      styles.session,
                      selectedId === session.id && styles.selected,
                    ]}
                  >
                    <Text style={styles.sessionTime}>
                      {session.scheduledAt.time}
                    </Text>
                    <Text numberOfLines={2} style={styles.sessionName}>
                      {session.title}
                    </Text>
                  </Pressable>
                ))
              ) : (
                <Text style={styles.rest}>Rest</Text>
              )}
            </View>
          );
        })}
      </View>
      {selected && (
        <View style={styles.panel}>
          <Text style={styles.panelTitle}>Move {selected.title}</Text>
          <Text style={styles.hint}>Choose a new date</Text>
          <View style={styles.choices}>
            {dates
              .filter((date) => date !== selected.scheduledAt.date)
              .map((date) => (
                <Pressable
                  key={date}
                  accessibilityRole="button"
                  accessibilityState={{ selected: destination === date }}
                  onPress={() => setDestination(date)}
                  style={[
                    styles.choice,
                    destination === date && styles.choiceSelected,
                  ]}
                >
                  <Text
                    style={[
                      styles.choiceText,
                      destination === date && styles.choiceTextSelected,
                    ]}
                  >
                    {formatDate(date)}
                  </Text>
                </Pressable>
              ))}
          </View>
          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancel rescheduling"
              onPress={() => {
                setSelectedId(null);
                setDestination(null);
              }}
              style={styles.cancel}
            >
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Confirm rescheduling"
              accessibilityState={{ disabled: !destination }}
              disabled={!destination}
              onPress={confirm}
              style={[styles.confirm, !destination && styles.disabled]}
            >
              <Text style={styles.confirmText}>Confirm move</Text>
            </Pressable>
          </View>
        </View>
      )}
      {message ? (
        <Text accessibilityLiveRegion="polite" style={styles.message}>
          {message}
        </Text>
      ) : null}
      <Text style={styles.fine}>
        Demo changes are shared with Today during this app session and reset
        when the app closes.
      </Text>
      {selected && (
        <View style={styles.details}>
          <WorkoutCard
            session={selected}
            onDetail={() =>
              router.push({ pathname: "/workout", params: { id: selected.id } })
            }
          />
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  week: { gap: 7 },
  day: {
    backgroundColor: palette.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: palette.border,
    padding: 9,
    minHeight: 58,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  dayName: { width: 78, color: palette.ink, fontWeight: "700", fontSize: 12 },
  session: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    padding: 7,
    borderRadius: 8,
    backgroundColor: "#F4F7F3",
    minHeight: 40,
  },
  selected: {
    borderWidth: 2,
    borderColor: palette.forest,
    backgroundColor: "#E8F1EB",
  },
  sessionTime: { fontSize: 10, fontWeight: "700", color: palette.muted },
  sessionName: { fontSize: 11, color: palette.ink, flex: 1 },
  rest: { color: palette.muted, fontSize: 12, flex: 1, paddingLeft: 8 },
  panel: {
    backgroundColor: palette.surface,
    borderRadius: 16,
    borderColor: palette.forest,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  panelTitle: { fontSize: 17, fontWeight: "700", color: palette.ink },
  hint: { fontSize: 13, color: palette.muted },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  choice: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: palette.border,
    paddingVertical: 8,
    paddingHorizontal: 9,
  },
  choiceSelected: {
    backgroundColor: palette.forest,
    borderColor: palette.forest,
  },
  choiceText: { fontSize: 12, color: palette.ink },
  choiceTextSelected: { color: "#fff", fontWeight: "700" },
  actions: { flexDirection: "row", gap: 8 },
  cancel: {
    flex: 1,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 8,
  },
  cancelText: { color: palette.ink, fontWeight: "700" },
  confirm: {
    flex: 1,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: palette.forest,
    borderRadius: 8,
  },
  disabled: { opacity: 0.4 },
  confirmText: { color: "#fff", fontWeight: "700" },
  message: { color: palette.forest, fontWeight: "600" },
  fine: { fontSize: 12, color: palette.muted, lineHeight: 17 },
  details: { gap: 8 },
});

export default function Calendar() {
  return supabase ? <PersonalCalendar /> : <DemoCalendar />;
}
