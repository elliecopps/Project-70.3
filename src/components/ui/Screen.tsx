import { ReactNode } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { palette } from "./palette";
export function Screen({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.body}>
      <Text style={styles.demo}>FABRICATED DEMO · LOCAL ONLY</Text>
      <Text style={styles.title}>{title}</Text>
      {children}
    </ScrollView>
  );
}
export function Card({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{title}</Text>
      {children}
    </View>
  );
}
export function Body({ children }: { children: ReactNode }) {
  return <Text style={styles.text}>{children}</Text>;
}
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: palette.background },
  body: { padding: 20, gap: 16, paddingBottom: 36 },
  demo: {
    color: palette.forest,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 1,
  },
  title: { color: palette.ink, fontSize: 30, fontWeight: "700" },
  card: {
    backgroundColor: palette.surface,
    borderColor: palette.border,
    borderWidth: 1,
    borderRadius: 16,
    padding: 18,
    gap: 10,
  },
  cardTitle: { color: palette.ink, fontSize: 20, fontWeight: "700" },
  text: { color: palette.muted, fontSize: 16, lineHeight: 23 },
});
