import { useEffect } from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated, {
  cancelAnimation, Easing, FadeIn, FadeOut, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence,
  withTiming,
} from "react-native-reanimated";
import { Sprite } from "./Sprite";
import { C } from "./theme";

const SIZE = 56;
const GAP = 50;

/** A sprite that hops as it walks. The Black/White sprites face left, so walking right means mirroring them. */
export function Bobbing({ speciesId, size = SIZE, delay = 0, mirrored }: { speciesId: number; size?: number; delay?: number; mirrored?: boolean }) {
  const bob = useSharedValue(0);
  useEffect(() => {
    bob.value = withDelay(delay, withRepeat(withSequence(withTiming(-size * 0.12, { duration: 170 }), withTiming(0, { duration: 170 })), -1));
    return () => cancelAnimation(bob);
  }, [bob, delay, size]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: bob.value }, { scaleX: mirrored ? -1 : 1 }] }));
  return <Animated.View style={style}><Sprite speciesId={speciesId} size={size} /></Animated.View>;
}

function Walker({ speciesId, index, entrance, recalled }: { speciesId: number; index: number; entrance: number; recalled: boolean }) {
  const x = useSharedValue(-SIZE - index * GAP);
  const alpha = useSharedValue(1);
  const face = useSharedValue(-1);
  const bob = useSharedValue(0);
  const walk = 1900 + index * 160;

  useEffect(() => {
    bob.value = withRepeat(withSequence(withTiming(-7, { duration: 160 }), withTiming(0, { duration: 160 })), -1);
    x.value = withDelay(150, withTiming(entrance - SIZE / 2, { duration: walk, easing: Easing.linear }));
    alpha.value = withDelay(150 + walk - 260, withTiming(0, { duration: 300 }));
    return () => cancelAnimation(bob);
  }, [alpha, bob, entrance, walk, x]);

  useEffect(() => {
    if (!recalled) return;
    cancelAnimation(x);
    cancelAnimation(alpha);
    face.value = 1;
    alpha.value = withTiming(1, { duration: 200 });
    x.value = withDelay(index * 90, withTiming(-SIZE * 2, { duration: 1400, easing: Easing.in(Easing.quad) }));
  }, [alpha, face, index, recalled, x]);

  const style = useAnimatedStyle(() => ({
    opacity: alpha.value,
    transform: [
      { translateX: x.value },
      { translateY: bob.value },
      { scale: 0.6 + 0.4 * alpha.value },
      { scaleX: face.value },
    ],
  }));
  return <Animated.View style={[styles.walker, style]}><Sprite speciesId={speciesId} size={SIZE} /></Animated.View>;
}

/**
 * Shown the moment a party departs, which is the moment of the optimistic update, before the server has said yes.
 * If it says no, the same scene plays the rollback: the party turns around and comes home.
 */
export function Expedition({ party, place, title, recalled, onClose }: {
  party: number[]; place: string; title: string; recalled: boolean; onClose: () => void;
}) {
  const { width } = useWindowDimensions();
  const sceneW = Math.min(width - 32, 440);
  const entrance = sceneW - 70;

  useEffect(() => {
    const t = setTimeout(onClose, recalled ? 2600 : 3300);
    return () => clearTimeout(t);
  }, [onClose, recalled]);

  return (
    <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(250)} style={styles.backdrop}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
      <View style={[styles.scene, { width: sceneW }]}>
        <View style={styles.sky}>
          <View style={[styles.star, { left: 30, top: 22 }]} />
          <View style={[styles.star, { left: 120, top: 40 }]} />
          <View style={[styles.star, { left: 220, top: 18 }]} />
          <View style={styles.hill} />
        </View>
        <View style={styles.ground} />
        <View style={[styles.cave, { left: entrance - 34 }]}>
          <View style={styles.caveMouth} />
        </View>
        <View style={styles.party}>
          {party.map((s, i) => <Walker key={`${s}-${i}`} speciesId={s} index={i} entrance={entrance} recalled={recalled} />)}
        </View>
      </View>
      <View style={[styles.caption, { width: sceneW }]}>
        <Text style={[styles.kicker, { color: recalled ? C.red : C.gold }]}>{recalled ? "Departure refused" : "The party sets out!"}</Text>
        <Text style={styles.title} numberOfLines={2}>{title}</Text>
        <Text style={styles.place}>{recalled ? "Everyone comes home and the bag goes back to storage." : place}</Text>
      </View>
    </Animated.View>
  );
}

const fill = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 } as const;

const styles = StyleSheet.create({
  backdrop: { ...fill, backgroundColor: "#060b18dd", alignItems: "center", justifyContent: "center", zIndex: 20 },
  scene: { height: 200, borderRadius: 18, overflow: "hidden", borderWidth: 3, borderColor: C.edge, backgroundColor: "#243a73" },
  sky: { ...fill, backgroundColor: "#2b4687" },
  star: { position: "absolute", width: 4, height: 4, borderRadius: 2, backgroundColor: "#fff7d1" },
  hill: { position: "absolute", left: -40, right: 80, bottom: 40, height: 90, borderTopLeftRadius: 200, borderTopRightRadius: 220, backgroundColor: "#35558f" },
  ground: { position: "absolute", left: 0, right: 0, bottom: 0, height: 54, backgroundColor: "#5d4a2f", borderTopWidth: 4, borderTopColor: "#7da653" },
  cave: { position: "absolute", bottom: 40, width: 96, height: 108, borderTopLeftRadius: 48, borderTopRightRadius: 48, backgroundColor: "#6b6f7c", alignItems: "center", justifyContent: "flex-end" },
  caveMouth: { width: 60, height: 74, borderTopLeftRadius: 30, borderTopRightRadius: 30, backgroundColor: "#0b0d16" },
  party: { position: "absolute", left: 0, right: 0, bottom: 44, height: SIZE },
  walker: { position: "absolute", left: 0, bottom: 0 },
  caption: { marginTop: 14, padding: 14, borderRadius: 14, borderWidth: 2, borderColor: C.edge, backgroundColor: C.panel },
  kicker: { fontWeight: "900", fontSize: 13, letterSpacing: 1, textTransform: "uppercase" },
  title: { color: C.text, fontWeight: "800", fontSize: 17, marginTop: 4 },
  place: { color: C.dim, marginTop: 2 },
});
