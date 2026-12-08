import { Image } from "expo-image";
import { useState } from "react";
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { speciesById } from "../../../web/src/api/catalog";
import { TYPE_COLORS } from "./theme";

// The same Black/White sprites as the web client. Without network, a type-colored disc with the initial stands in.
const spriteUrl = (id: number) =>
  `https://cdn.jsdelivr.net/gh/PokeAPI/sprites@master/sprites/pokemon/versions/generation-v/black-white/${id}.png`;

export function Sprite({ speciesId, size = 56, framed, style }: {
  speciesId: number; size?: number; framed?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const s = speciesById(speciesId);
  const [a, b] = s?.types ?? ["normal"];
  const [failed, setFailed] = useState(false);
  return (
    <View
      style={[
        { width: size, height: size, alignItems: "center", justifyContent: "center" },
        framed && { borderRadius: size / 2, backgroundColor: TYPE_COLORS[a] + "55", borderWidth: 2, borderColor: TYPE_COLORS[b ?? a] },
        style,
      ]}
    >
      {failed ? (
        <View style={[styles.fallback, { width: size * 0.8, height: size * 0.8, borderRadius: size, backgroundColor: TYPE_COLORS[a] }]}>
          <Text style={{ color: "#fff", fontWeight: "800", fontSize: size * 0.4 }}>{(s?.name ?? "?")[0]}</Text>
        </View>
      ) : (
        <Image
          source={{ uri: spriteUrl(speciesId) }}
          style={{ width: size * 1.15, height: size * 1.15 }}
          contentFit="contain"
          cachePolicy="disk"
          accessibilityLabel={s?.name}
          onError={() => setFailed(true)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fallback: { alignItems: "center", justifyContent: "center" },
});
