import { useEffect, type ReactNode } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, {
  Extrapolation, interpolate, useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { C } from "./theme";

export interface SwipeAction { label: string; color: string; onSwipe: () => void }

/**
 * A job notice that can be swiped either way. Past the threshold it flies off, the action runs (which usually
 * applies an optimistic update), and the card springs back showing its new state. `shakeKey` changes when the
 * server refuses an action on this card, so the rollback is felt as well as seen.
 */
export function SwipeCard({ left, right, shakeKey, children }: {
  left?: SwipeAction; right?: SwipeAction; shakeKey?: number; children: ReactNode;
}) {
  const { width } = useWindowDimensions();
  const x = useSharedValue(0);
  const threshold = Math.min(140, width * 0.3);
  const canLeft = !!left;
  const canRight = !!right;

  const fire = (side: "left" | "right") => {
    (side === "left" ? left : right)?.onSwipe();
    x.value = withDelay(120, withSpring(0, { damping: 14, stiffness: 120 }));
  };

  const pan = usePanGesture({
    activeOffsetX: [-12, 12],
    failOffsetY: [-14, 14],
    onUpdate: (e) => {
      "worklet";
      const t = e.translationX;
      // Resist toward a side with no action, so the card says "nothing here" instead of just not moving.
      x.value = (t > 0 && !canRight) || (t < 0 && !canLeft) ? t * 0.15 : t;
    },
    onDeactivate: (e) => {
      "worklet";
      const fling = Math.abs(e.velocityX) > 900;
      if (canRight && (x.value > threshold || (fling && e.velocityX > 0 && x.value > 30))) {
        x.value = withTiming(width * 1.1, { duration: 180 }, (done) => { if (done) scheduleOnRN(fire, "right"); });
      } else if (canLeft && (x.value < -threshold || (fling && e.velocityX < 0 && x.value < -30))) {
        x.value = withTiming(-width * 1.1, { duration: 180 }, (done) => { if (done) scheduleOnRN(fire, "left"); });
      } else {
        x.value = withSpring(0, { damping: 15 });
      }
    },
  });

  useEffect(() => {
    if (!shakeKey) return;
    x.value = withSequence(
      withTiming(-14, { duration: 60 }), withTiming(14, { duration: 80 }), withTiming(-9, { duration: 70 }),
      withTiming(6, { duration: 60 }), withSpring(0),
    );
  }, [shakeKey, x]);

  const card = useAnimatedStyle(() => ({
    transform: [
      { translateX: x.value },
      { rotate: `${interpolate(x.value, [-width, 0, width], [-9, 0, 9])}deg` },
    ],
  }));
  const rightHint = useAnimatedStyle(() => ({
    opacity: interpolate(x.value, [10, threshold], [0, 1], Extrapolation.CLAMP),
    transform: [{ scale: interpolate(x.value, [threshold * 0.6, threshold], [0.85, 1.05], Extrapolation.CLAMP) }],
  }));
  const leftHint = useAnimatedStyle(() => ({
    opacity: interpolate(x.value, [-threshold, -10], [1, 0], Extrapolation.CLAMP),
    transform: [{ scale: interpolate(x.value, [-threshold, -threshold * 0.6], [1.05, 0.85], Extrapolation.CLAMP) }],
  }));

  return (
    <View>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        {right && (
          <Animated.View style={[styles.hint, styles.hintLeft, { backgroundColor: right.color }, rightHint]}>
            <Text style={styles.hintText}>{right.label} →</Text>
          </Animated.View>
        )}
        {left && (
          <Animated.View style={[styles.hint, styles.hintRight, { backgroundColor: left.color }, leftHint]}>
            <Text style={styles.hintText}>← {left.label}</Text>
          </Animated.View>
        )}
      </View>
      <GestureDetector gesture={pan}>
        <Animated.View style={card}>{children}</Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  hint: { position: "absolute", top: 0, bottom: 0, width: "62%", borderRadius: 16, justifyContent: "center", paddingHorizontal: 20 },
  hintLeft: { left: 0, alignItems: "flex-start" },
  hintRight: { right: 0, alignItems: "flex-end" },
  hintText: { color: C.bg, fontWeight: "900", fontSize: 16, letterSpacing: 0.5 },
});
