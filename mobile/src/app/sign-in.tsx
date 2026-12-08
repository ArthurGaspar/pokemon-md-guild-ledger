import { router } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SEED_ACCOUNTS, SEED_PASSWORD } from "../../../web/src/engine/seed";
import { api, useLoginMutation, type ApiFailure } from "../store/api";
import { settingsChanged, signedIn } from "../store/session";
import { useAppDispatch, useAppSelector } from "../store/store";
import { Button, Chip, Panel, T } from "../ui/kit";
import { Sprite } from "../ui/Sprite";
import { C } from "../ui/theme";

export default function SignIn() {
  const dispatch = useAppDispatch();
  const insets = useSafeAreaInsets();
  const { mode, apiUrl } = useAppSelector((s) => s.session);
  const [login, { isLoading }] = useLoginMutation();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  const signIn = async (user: string, pass: string) => {
    setError(null);
    try {
      const auth = await login({ username: user, password: pass }).unwrap();
      dispatch(signedIn({ token: auth.token, user: auth.user, teamId: null }));
      const me = await dispatch(api.endpoints.me.initiate(undefined, { forceRefetch: true })).unwrap();
      dispatch(signedIn({ token: auth.token, user: auth.user, teamId: me.teams[0]?.id ?? null }));
      router.replace("/base");
    } catch (e) {
      const f = e as ApiFailure;
      setError(f.detail ?? "Sign-in failed");
    }
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={[styles.page, { paddingTop: insets.top + 24 }]}>
      <Text style={styles.brand}>Guild Ledger</Text>
      <Text style={T.dim}>Every Poké and item your exploration team moves, in your pocket.</Text>

      <View style={[T.row, { marginTop: 8 }]}>
        <Chip label="On this phone" active={mode === "device"} onPress={() => dispatch(settingsChanged({ mode: "device" }))} />
        <Chip label="Spring API" active={mode === "api"} onPress={() => dispatch(settingsChanged({ mode: "api" }))} />
      </View>

      {mode === "device" ? (
        <Panel title="Pick an explorer">
          <Text style={T.dim}>Team Lanterna's demo data runs on this device, with the same engine as the browser build.</Text>
          {SEED_ACCOUNTS.map((a, i) => (
            <Animated.View key={a.username} entering={FadeInDown.delay(60 * i).springify().damping(16)}>
              <Pressable
                accessibilityRole="button"
                disabled={isLoading}
                onPress={() => signIn(a.username, SEED_PASSWORD)}
                style={({ pressed }) => [styles.account, pressed && { backgroundColor: C.panelHi }]}
              >
                <Sprite speciesId={a.speciesId} size={48} framed />
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{a.displayName} <Text style={T.faint}>@{a.username}</Text></Text>
                  <Text style={T.dim}>{a.note}</Text>
                </View>
              </Pressable>
            </Animated.View>
          ))}
        </Panel>
      ) : (
        <Panel title="Sign in to the API">
          <Text style={T.dim}>Server</Text>
          <TextInput style={styles.input} value={apiUrl} autoCapitalize="none" autoCorrect={false}
            onChangeText={(v) => dispatch(settingsChanged({ apiUrl: v }))} placeholder="http://10.0.2.2:8080" placeholderTextColor={C.faint} />
          <Text style={T.faint}>10.0.2.2 is the host machine from the Android emulator.</Text>
          <TextInput style={styles.input} value={username} onChangeText={setUsername} autoCapitalize="none" placeholder="Username" placeholderTextColor={C.faint} />
          <TextInput style={styles.input} value={password} onChangeText={setPassword} secureTextEntry placeholder="Password" placeholderTextColor={C.faint} />
          <Button label={isLoading ? "Signing in…" : "Sign in"} disabled={isLoading || !username || !password} onPress={() => signIn(username, password)} />
        </Panel>
      )}
      {error && <Text style={{ color: C.red }}>{error}</Text>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 14, paddingBottom: 48 },
  brand: { color: C.gold, fontSize: 34, fontWeight: "900", letterSpacing: 0.5 },
  account: { flexDirection: "row", alignItems: "center", gap: 12, padding: 8, borderRadius: 12 },
  name: { color: C.text, fontSize: 16, fontWeight: "800" },
  input: { borderWidth: 2, borderColor: C.edge, borderRadius: 10, color: C.text, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
});
