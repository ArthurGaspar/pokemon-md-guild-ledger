import { useEffect, type ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { FadeInUp, FadeOutUp, LinearTransition } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { dismissed } from "../store/session";
import { useAppDispatch, useAppSelector } from "../store/store";
import { C } from "./theme";

export function Panel({ title, right, children, style }: { title?: string; right?: ReactNode; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.panel, style]}>
      {(title || right) && (
        <View style={styles.panelHead}>
          {title && <Text style={styles.h2}>{title}</Text>}
          <View style={{ flex: 1 }} />
          {right}
        </View>
      )}
      {children}
    </View>
  );
}

export function Button({ label, onPress, tone = "gold", disabled, small }: {
  label: string; onPress: () => void; tone?: "gold" | "blue" | "red" | "ghost"; disabled?: boolean; small?: boolean;
}) {
  const bg = { gold: C.gold, blue: C.blue, red: C.red, ghost: "transparent" }[tone];
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button, small && styles.buttonSmall, { backgroundColor: bg, opacity: disabled ? 0.4 : pressed ? 0.75 : 1 },
        tone === "ghost" && { borderWidth: 2, borderColor: C.edge },
      ]}
    >
      <Text style={[styles.buttonText, small && { fontSize: 13 }, tone === "ghost" && { color: C.text }]}>{label}</Text>
    </Pressable>
  );
}

export function Chip({ label, active, onPress, color }: { label: string; active?: boolean; onPress?: () => void; color?: string }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityState={{ selected: !!active }}
      style={[styles.chip, active && { backgroundColor: color ?? C.gold, borderColor: color ?? C.gold }]}
    >
      <Text style={[styles.chipText, active && { color: C.bg }]}>{label}</Text>
    </Pressable>
  );
}

export function Loading({ error }: { error?: unknown }) {
  if (error) {
    const e = error as { code?: string; detail?: string };
    return <Text style={styles.error}>{e.detail ?? "Something went wrong"} {e.code ? `(${e.code})` : ""}</Text>;
  }
  return <ActivityIndicator color={C.gold} style={{ margin: 24 }} />;
}

export const T = StyleSheet.create({
  h1: { color: C.text, fontSize: 26, fontWeight: "900" },
  body: { color: C.text, fontSize: 15 },
  dim: { color: C.dim, fontSize: 13 },
  faint: { color: C.faint, fontSize: 12 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});

const NOTICE_COLORS = { rollback: C.red, rival: C.orange, done: C.green };
const NOTICE_LABELS = { rollback: "Rolled back", rival: "Meanwhile", done: "Done" };

function NoticeCard({ id, kind, text, detail }: { id: number; kind: "rollback" | "rival" | "done"; text: string; detail?: string }) {
  const dispatch = useAppDispatch();
  useEffect(() => {
    const t = setTimeout(() => dispatch(dismissed(id)), kind === "rollback" ? 6000 : 4500);
    return () => clearTimeout(t);
  }, [dispatch, id, kind]);
  return (
    <Animated.View entering={FadeInUp.springify().damping(16)} exiting={FadeOutUp} layout={LinearTransition}>
      <Pressable onPress={() => dispatch(dismissed(id))} style={[styles.notice, { borderColor: NOTICE_COLORS[kind] }]} accessibilityRole="alert">
        <Text style={[styles.noticeKind, { color: NOTICE_COLORS[kind] }]}>{NOTICE_LABELS[kind]}</Text>
        <Text style={styles.noticeText}>{text}</Text>
        {detail && <Text style={styles.noticeDetail}>{detail}</Text>}
      </Pressable>
    </Animated.View>
  );
}

/** Rollbacks and the rival's moves, as toasts over every screen. */
export function Notices() {
  const notices = useAppSelector((s) => s.notices);
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={[styles.notices, { top: insets.top + 8 }]}>
      {notices.map((n) => <NoticeCard key={n.id} {...n} />)}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { backgroundColor: C.panel, borderRadius: 16, borderWidth: 2, borderColor: C.edge, padding: 14, gap: 10 },
  panelHead: { flexDirection: "row", alignItems: "center" },
  h2: { color: C.gold, fontSize: 13, fontWeight: "900", letterSpacing: 1.2, textTransform: "uppercase" },
  button: { paddingVertical: 12, paddingHorizontal: 16, borderRadius: 12, alignItems: "center" },
  buttonSmall: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10 },
  buttonText: { color: C.bg, fontWeight: "900", fontSize: 15 },
  chip: { paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999, borderWidth: 2, borderColor: C.edge },
  chipText: { color: C.text, fontWeight: "700", fontSize: 13 },
  error: { color: C.red, margin: 16 },
  notices: { position: "absolute", left: 12, right: 12, gap: 8, zIndex: 30 },
  notice: { backgroundColor: "#0d1530f2", borderRadius: 14, borderWidth: 2, padding: 12 },
  noticeKind: { fontSize: 11, fontWeight: "900", letterSpacing: 1, textTransform: "uppercase" },
  noticeText: { color: C.text, fontWeight: "700", marginTop: 2 },
  noticeDetail: { color: C.dim, fontSize: 12, marginTop: 4, fontFamily: "monospace" },
});
