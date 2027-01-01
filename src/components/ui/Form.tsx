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
  variant = "primary",
  compact = false,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  selected?: boolean;
  accessibilityLabel?: string;
  variant?: "primary" | "secondary" | "quiet";
  compact?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        (selected === false || variant === "secondary") && styles.secondary,
        variant === "quiet" && styles.quiet,
        compact && styles.compact,
        (disabled || pressed) && { opacity: disabled ? 0.55 : 0.8 },
      ]}
    >
      <Text
        style={[
          styles.buttonText,
          (selected === false || variant !== "primary") && styles.secondaryText,
        ]}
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
  secondary: {
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
  },
  quiet: { backgroundColor: "transparent", borderWidth: 0 },
  compact: { alignSelf: "flex-start", minWidth: 48, maxWidth: "100%" },
  secondaryText: { color: palette.forest },
});
