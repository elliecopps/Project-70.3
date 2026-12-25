import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { PlannedSession } from "../../features/training/model";
import { palette } from "./palette";
import { Body, Card } from "./Screen";
const sportColor = {
  swim: palette.swim,
  bike: palette.bike,
  run: palette.run,
  strength: palette.strength,
} as const;
export function WorkoutCard({
  session,
  action,
  demo = true,
  scheduledTimeLabel,
}: {
  session: PlannedSession;
  demo?: boolean;
  scheduledTimeLabel?: string;
  action?: { label: string; onPress: () => void; disabled?: boolean };
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <Card>
      <View style={styles.row}>
        <View
          style={[styles.dot, { backgroundColor: sportColor[session.sport] }]}
        />
        <View style={styles.content}>
          <Text style={styles.title}>{session.title}</Text>
          <Text style={styles.meta}>{session.summary}</Text>
          <Text style={styles.meta}>
            {scheduledTimeLabel ?? session.scheduledAt.time} ·{" "}
            {demo ? "Planned demo session" : "Scheduled workout"}
          </Text>
        </View>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={`${expanded ? "Hide" : "Show"} instructions for ${session.title}`}
        onPress={() => setExpanded((value) => !value)}
        style={styles.button}
      >
        <Text style={styles.buttonText}>
          {expanded ? "Hide instructions" : "Workout details"}
        </Text>
      </Pressable>
      {expanded && (
        <View accessibilityLabel="Workout steps" style={styles.steps}>
          {session.steps.map((step) => (
            <View key={step.id} style={styles.step}>
              <Text style={styles.stepTitle}>
                {step.label}
                {step.repeats ? ` · ${step.repeats} rounds` : ""}
              </Text>
              <Body>
                {step.distanceMeters ? `${step.distanceMeters} m` : ""}
                {step.durationMinutes ? `${step.durationMinutes} min` : ""}
                {step.restSeconds ? ` · Rest ${step.restSeconds} sec` : ""}
              </Body>
              <Body>{step.instruction}</Body>
            </View>
          ))}
        </View>
      )}
      {action && (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: action.disabled }}
          disabled={action.disabled}
          onPress={action.onPress}
          style={[styles.move, action.disabled && { opacity: 0.5 }]}
        >
          <Text style={styles.moveText}>{action.label}</Text>
        </Pressable>
      )}
    </Card>
  );
}
const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  dot: { width: 12, height: 12, borderRadius: 8, marginTop: 5 },
  content: { flex: 1, gap: 3 },
  title: { fontSize: 17, fontWeight: "700", color: palette.ink },
  meta: { fontSize: 13, color: palette.muted },
  button: { minHeight: 44, justifyContent: "center" },
  buttonText: { color: palette.forest, fontWeight: "700", fontSize: 15 },
  steps: {
    borderTopWidth: 1,
    borderColor: palette.border,
    paddingTop: 10,
    gap: 12,
  },
  step: { gap: 3 },
  stepTitle: { fontWeight: "700", color: palette.ink, fontSize: 15 },
  move: { paddingVertical: 10 },
  moveText: { fontWeight: "700", color: palette.forest },
});
