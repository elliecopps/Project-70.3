import { StyleSheet, Text, View } from "react-native";
import { palette } from "../../components/ui/palette";

export function ProposalDateComparison({
  original,
  proposed,
  sport,
}: {
  original: string;
  proposed: string;
  sport: string;
}) {
  return (
    <View style={styles.schedule}>
      <View style={styles.date}>
        <Text style={styles.label}>BEFORE</Text>
        <Text style={styles.value}>{dayLabel(original)}</Text>
        <Text style={styles.sport}>{sport}</Text>
      </View>
      <View style={[styles.date, styles.destination]}>
        <Text style={styles.label}>PROPOSED</Text>
        <Text style={styles.value}>{dayLabel(proposed)}</Text>
        <Text style={styles.sport}>{sport}</Text>
      </View>
    </View>
  );
}

function dayLabel(date: string) {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T12:00:00Z`));
}

const styles = StyleSheet.create({
  schedule: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  date: {
    flexGrow: 1,
    flexBasis: 100,
    gap: 3,
    borderRadius: 8,
    padding: 10,
    backgroundColor: palette.background,
    borderWidth: 1,
    borderColor: palette.border,
  },
  destination: { backgroundColor: palette.wash },
  label: {
    color: palette.muted,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.7,
  },
  value: { color: palette.ink, fontSize: 15, fontWeight: "800" },
  sport: { color: palette.muted, fontSize: 13, textTransform: "capitalize" },
});
