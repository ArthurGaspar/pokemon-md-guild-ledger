import { useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, {
  interpolateColor, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming,
} from "react-native-reanimated";
import { C, fmt } from "./theme";

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

/** One odometer wheel: a column of 0–9 behind a window one digit tall, sprung to the current digit. */
function Wheel({ digit, h, fontSize, color }: { digit: number; h: number; fontSize: number; color: string }) {
  const y = useSharedValue(-digit * h);
  useEffect(() => {
    y.value = withSpring(-digit * h, { damping: 15, stiffness: 150, mass: 0.7 });
  }, [digit, h, y]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return (
    <View style={{ height: h, width: fontSize * 0.64, overflow: "hidden" }}>
      <Animated.View style={style}>
        {DIGITS.map((d) => (
          <Text key={d} style={[styles.digit, { height: h, lineHeight: h, fontSize, color }]}>{d}</Text>
        ))}
      </Animated.View>
    </View>
  );
}

function Bubble({ delta, fontSize }: { delta: number; fontSize: number }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withTiming(1, { duration: 1300 });
  }, [p]);
  const style = useAnimatedStyle(() => ({
    opacity: 1 - p.value * p.value,
    transform: [{ translateY: -fontSize * 1.1 * p.value }],
  }));
  return (
    <Animated.Text style={[styles.bubble, { fontSize: fontSize * 0.55, color: delta > 0 ? C.green : C.red }, style]}>
      {delta > 0 ? "+" : "−"}{fmt(Math.abs(delta))}
    </Animated.Text>
  );
}

/**
 * A Poké amount that rolls to its new value. Optimistic updates and their rollbacks both come through here, so a
 * refused move is visible as the wheels rolling back with an opposite bubble, not as a number silently changing.
 */
export function PokeCounter({ value: maybe, size = 28, color = C.gold, label, unit = " P" }: {
  /** Undefined while loading; the first real value then lands without a bubble, since a load is not a move. */
  value: number | undefined; size?: number; color?: string; label?: string; unit?: string;
}) {
  const value = maybe ?? 0;
  const h = Math.round(size * 1.25);
  const prev = useRef(maybe);
  const [bubbles, setBubbles] = useState<{ id: number; delta: number }[]>([]);
  const nextId = useRef(1);
  const pulse = useSharedValue(0);
  const tone = useSharedValue(0);

  useEffect(() => {
    if (maybe === undefined) return;
    const before = prev.current;
    prev.current = maybe;
    if (before === undefined || before === maybe) return;
    const delta = maybe - before;
    const id = nextId.current++;
    setBubbles((b) => [...b.slice(-2), { id, delta }]);
    const timer = setTimeout(() => setBubbles((b) => b.filter((x) => x.id !== id)), 1350);
    tone.value = delta > 0 ? 1 : -1;
    pulse.value = withSequence(withTiming(1, { duration: 110 }), withSpring(0, { damping: 9 }));
    return () => clearTimeout(timer);
  }, [maybe, pulse, tone]);

  const box = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + pulse.value * 0.08 }],
    backgroundColor: interpolateColor(pulse.value * tone.value, [-1, 0, 1], ["#ff6b6b33", "#00000000", "#6fd08c33"]),
  }));

  const chars = fmt(value).split("");
  return (
    <View accessible accessibilityLabel={`${label ? label + ": " : ""}${fmt(value)}${unit === " P" ? " Poké" : ""}`}>
      <Animated.View style={[styles.row, box, maybe === undefined && { opacity: 0.35 }]}>
        {chars.map((c, i) => {
          const place = chars.length - i; // keyed by place value so the ones wheel stays the ones wheel
          return /\d/.test(c)
            ? <Wheel key={place} digit={Number(c)} h={h} fontSize={size} color={color} />
            : <Text key={`s${place}`} style={[styles.digit, { height: h, lineHeight: h, fontSize: size, color }]}>{c}</Text>;
        })}
        {unit ? <Text style={[styles.unit, { fontSize: size * 0.5, color }]}>{unit}</Text> : null}
      </Animated.View>
      <View style={styles.bubbles} pointerEvents="none">
        {bubbles.map((b) => <Bubble key={b.id} delta={b.delta} fontSize={size} />)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-end", alignSelf: "flex-start", borderRadius: 8, paddingHorizontal: 4 },
  digit: { fontWeight: "800", textAlign: "center", fontVariant: ["tabular-nums"] },
  unit: { fontWeight: "700", marginBottom: 4 },
  bubbles: { position: "absolute", right: -6, top: -4 },
  bubble: { position: "absolute", right: 0, fontWeight: "800" },
});
