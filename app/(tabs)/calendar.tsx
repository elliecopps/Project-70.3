import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Screen, Card, Body } from "../../src/components/ui/Screen";
import { palette } from "../../src/components/ui/palette";
import {
  Day,
  days,
  demoSessions,
  moveSession,
} from "../../src/features/calendar/sessions";
export default function Calendar() {
  const [sessions, setSessions] = useState([...demoSessions]);
  const [selected, setSelected] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const move = (day: Day) => {
    if (selected) {
      setSessions((current) => moveSession(current, selected, day));
      setMessage(
        `Moved in this demo to ${day}. Changes reset when the app closes.`,
      );
      setSelected(null);
    }
  };
  return (
    <Screen title="Plan your week">
      <Body>
        Tap Move on a workout, then choose a day. Changes are in memory only.
      </Body>
      {days.map((day) => (
        <Card key={day} title={day}>
          {sessions
            .filter((session) => session.day === day)
            .map((session) => (
              <View key={session.id}>
                <Body>
                  {session.title} · {session.detail}
                </Body>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Move ${session.title}`}
                  onPress={() => {
                    setSelected(session.id);
                    setMessage("");
                  }}
                  style={styles.action}
                >
                  <Text style={styles.actionText}>Move workout</Text>
                </Pressable>
              </View>
            ))}
          {selected && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Move selected workout to ${day}`}
              onPress={() => move(day)}
              style={styles.destination}
            >
              <Text style={styles.destinationText}>Move here</Text>
            </Pressable>
          )}
        </Card>
      ))}
      {message ? <Body>{message}</Body> : null}
    </Screen>
  );
}
const styles = StyleSheet.create({
  action: { paddingVertical: 14, minHeight: 48 },
  actionText: { color: palette.forest, fontWeight: "700", fontSize: 16 },
  destination: {
    backgroundColor: palette.forest,
    borderRadius: 8,
    minHeight: 48,
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  destinationText: { color: "#fff", fontWeight: "700" },
});
