import { ReactNode } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { palette } from "./palette";
export function Screen({
  title,
  children,
  demo = true,
}: {
  title: string;
  demo?: boolean;
  children: ReactNode;
}) {
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      style={styles.page}
      contentContainerStyle={styles.body}
    >
      {demo && <Text style={styles.demo}>FABRICATED DEMO · LOCAL ONLY</Text>}
      <Text style={styles.title}>{title}</Text>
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
  body: { padding: 16, gap: 12, paddingBottom: 36 },
  demo: {
    color: palette.forest,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
  },
  title: { color: palette.ink, fontSize: 28, fontWeight: "700" },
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
