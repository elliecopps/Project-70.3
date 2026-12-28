import { createContext, ReactNode, useContext } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { palette } from "./palette";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";

const JournalFrameContext = createContext(false);

export function JournalFrame({
  children,
  demo = false,
  account,
}: {
  children: ReactNode;
  demo?: boolean;
  account?: { name: string; open: () => void };
}) {
  const insets = useContext(SafeAreaInsetsContext);
  const initials = account?.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => Array.from(part)[0])
    .join("")
    .toLocaleUpperCase();
  return (
    <View style={styles.page}>
      <View style={[styles.masthead, { paddingTop: insets?.top ?? 0 }]}>
        <View style={styles.mastheadInner}>
          <View style={styles.brand}>
            <View
              style={styles.mark}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <Text style={styles.markText}>70.3</Text>
            </View>
            <Text style={styles.brandText}>Project 70.3</Text>
          </View>
          {demo && <Text style={styles.demo}>DEMO</Text>}
          {account && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Account settings"
              onPress={account.open}
              style={({ pressed }) => [
                styles.account,
                pressed && { opacity: 0.72 },
              ]}
            >
              <Text style={styles.accountText}>{initials}</Text>
            </Pressable>
          )}
        </View>
      </View>
      <JournalFrameContext.Provider value>
        {children}
      </JournalFrameContext.Provider>
    </View>
  );
}

export function Screen({
  title,
  eyebrow,
  children,
  demo = true,
  standalone = false,
}: {
  title?: string;
  eyebrow?: string;
  demo?: boolean;
  standalone?: boolean;
  children: ReactNode;
}) {
  const insets = useContext(SafeAreaInsetsContext) ?? {
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  };
  const inFrame = useContext(JournalFrameContext) && !standalone;
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      style={styles.page}
      contentContainerStyle={[
        styles.body,
        {
          paddingTop: inFrame ? 14 : Math.max(insets.top, 14),
          paddingBottom: Math.max(insets.bottom, 36),
        },
      ]}
    >
      {demo && <Text style={styles.demo}>FABRICATED DEMO · LOCAL ONLY</Text>}
      {eyebrow && <Text style={styles.demo}>{eyebrow}</Text>}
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
  masthead: { borderBottomWidth: 1, borderBottomColor: palette.border },
  mastheadInner: {
    width: "100%",
    maxWidth: 680,
    alignSelf: "center",
    paddingHorizontal: 20,
    minHeight: 55,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  brand: { flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1 },
  mark: {
    borderRadius: 6,
    backgroundColor: palette.forest,
    paddingHorizontal: 6,
    paddingVertical: 7,
  },
  markText: { color: palette.spring, fontSize: 13, fontWeight: "800" },
  brandText: {
    color: palette.ink,
    fontSize: 14,
    fontWeight: "800",
    flexShrink: 1,
  },
  account: {
    minWidth: 48,
    minHeight: 48,
    justifyContent: "center",
    alignItems: "center",
  },
  accountText: {
    color: palette.forest,
    backgroundColor: palette.wash,
    borderRadius: 24,
    padding: 7,
    overflow: "hidden",
    fontSize: 12,
    fontWeight: "800",
  },
  body: {
    paddingHorizontal: 20,
    paddingTop: 12,
    gap: 14,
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
    fontSize: 38,
    lineHeight: 42,
    letterSpacing: -1.8,
    fontWeight: "800",
    marginBottom: 4,
  },
  card: {
    backgroundColor: palette.surface,
    borderColor: palette.border,
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    gap: 9,
  },
  cardTitle: {
    color: palette.ink,
    fontSize: 18,
    lineHeight: 24,
    fontWeight: "700",
  },
  text: { color: palette.muted, fontSize: 15, lineHeight: 22 },
});
