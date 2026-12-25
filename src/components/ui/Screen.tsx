import { ReactNode, useContext } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { palette } from "./palette";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
export function Screen({
  title,
  children,
  demo = true,
}: {
  title?: string;
  demo?: boolean;
  children: ReactNode;
}) {
  const insets = useContext(SafeAreaInsetsContext) ?? {
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  };
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      style={styles.page}
      contentContainerStyle={[
        styles.body,
        { paddingTop: Math.max(insets.top, 12) },
      ]}
    >
      {demo && <Text style={styles.demo}>FABRICATED DEMO · LOCAL ONLY</Text>}
      {title ? (
        <Text accessibilityRole="header" style={styles.title}>
          {title}
        </Text>
      ) : null}
      {children}
    </ScrollView>
  );
}
export function Card({
  title,
  children,
}: {
  title?: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.card}>
      {title ? <Text style={styles.cardTitle}>{title}</Text> : null}
      {children}
    </View>
  );
}
export function Body({ children }: { children: ReactNode }) {
  return <Text style={styles.text}>{children}</Text>;
}
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: palette.background },
  body: {
    paddingHorizontal: 20,
    paddingTop: 12,
    gap: 12,
    paddingBottom: 36,
    width: "100%",
    maxWidth: 680,
    alignSelf: "center",
  },
  demo: {
    color: palette.forest,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
  },
  title: {
    color: palette.ink,
    fontSize: 36,
    lineHeight: 40,
    letterSpacing: -1,
    fontWeight: "700",
    marginBottom: 8,
  },
  card: {
    backgroundColor: palette.surface,
    borderColor: palette.border,
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    gap: 9,
  },
  cardTitle: { color: palette.ink, fontSize: 18, fontWeight: "700" },
  text: { color: palette.muted, fontSize: 15, lineHeight: 22 },
});
