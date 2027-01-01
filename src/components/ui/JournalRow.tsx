import { Pressable, StyleSheet, Text } from "react-native";
import { palette } from "./palette";

export function JournalRow({
  title,
  onPress,
  expanded,
  separator = true,
}: {
  title: string;
  onPress: () => void;
  expanded?: boolean;
  separator?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={expanded === undefined ? undefined : { expanded }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        separator && styles.separator,
        pressed && styles.pressed,
      ]}
    >
      <Text style={styles.title}>{title}</Text>
      <Text aria-hidden style={styles.chevron}>
        {expanded === true ? "⌄" : "›"}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 8,
  },
  separator: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
  },
  pressed: { backgroundColor: palette.wash },
  title: { color: palette.ink, fontSize: 16, fontWeight: "600", flexShrink: 1 },
  chevron: { color: palette.forest, fontSize: 22 },
});
