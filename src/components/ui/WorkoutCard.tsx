import { Pressable, StyleSheet, Text, View } from "react-native";
import { PlannedSession } from "../../features/training/model";
import { palette } from "./palette";
import { Card } from "./Screen";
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
  onDetail,
}: {
  session: PlannedSession;
  demo?: boolean;
  onDetail: () => void;
  action?: { label: string; onPress: () => void; disabled?: boolean };
}) {
  return (
    <Card>
      <View style={styles.row}>
        <View
          style={[styles.dot, { backgroundColor: sportColor[session.sport] }]}
        />
        <View style={styles.content}>
          <Text style={styles.sport}>{session.sport}</Text>
          <Text style={styles.title}>{session.title}</Text>
          <Text style={styles.meta}>{session.summary}</Text>
          <Text style={styles.meta}>
            {demo ? "Planned demo session" : "Scheduled workout"}
          </Text>
        </View>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Workout details for ${session.title}`}
        onPress={onDetail}
        style={styles.button}
      >
        <Text style={styles.buttonText}>Workout details</Text>
      </Pressable>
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
  sport: {
    fontSize: 12,
    fontWeight: "700",
    color: palette.muted,
    textTransform: "capitalize",
  },
  title: { fontSize: 17, fontWeight: "700", color: palette.ink },
  meta: { fontSize: 13, color: palette.muted },
  button: { minHeight: 44, justifyContent: "center" },
  buttonText: { color: palette.forest, fontWeight: "700", fontSize: 15 },
  move: { paddingVertical: 10 },
  moveText: { fontWeight: "700", color: palette.forest },
});
