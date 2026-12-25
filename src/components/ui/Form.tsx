import { ComponentProps } from "react";
import { Pressable, Text, TextInput, StyleSheet, View } from "react-native";
import { palette } from "./palette";
export function Field({
  label,
  ...props
}: ComponentProps<typeof TextInput> & { label: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        autoCapitalize="none"
        {...props}
        style={[styles.input, props.style]}
      />
    </View>
  );
}
export function Action({
  title,
  onPress,
  disabled = false,
  selected,
  accessibilityLabel,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  selected?: boolean;
  accessibilityLabel?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.button,
        selected === false && styles.unselected,
        disabled && { opacity: 0.5 },
      ]}
    >
      <Text
        style={[styles.buttonText, selected === false && styles.unselectedText]}
      >
        {title}
      </Text>
    </Pressable>
  );
}
export function Notice({ children }: { children: string }) {
  return children ? (
    <Text accessibilityRole="alert" style={styles.label}>
      {children}
    </Text>
  ) : null;
}
const styles = StyleSheet.create({
  label: { color: palette.ink, fontSize: 15 },
  input: {
    color: palette.ink,
    backgroundColor: palette.surface,
    borderColor: palette.border,
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    minHeight: 48,
    fontSize: 16,
  },
  button: {
    backgroundColor: palette.forest,
    padding: 12,
    minHeight: 48,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: { color: "white", fontWeight: "700", fontSize: 15 },
  unselected: {
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.forest,
  },
  unselectedText: { color: palette.forest },
});
