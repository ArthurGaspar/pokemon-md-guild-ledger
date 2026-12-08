import { router } from "expo-router";
import { ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { resetDemo, signOut } from "../store/runtime";
import { settingsChanged } from "../store/session";
import { useAppDispatch, useAppSelector } from "../store/store";
import { Button, Chip, Panel, T } from "../ui/kit";
import { Sprite } from "../ui/Sprite";
import { C } from "../ui/theme";

const LATENCIES = [0, 300, 700, 1500];

export default function Settings() {
  const dispatch = useAppDispatch();
  const insets = useSafeAreaInsets();
  const s = useAppSelector((x) => x.session);
  const device = s.mode === "device";

  const leave = () => {
    signOut();
    router.dismissAll();
    router.replace("/sign-in");
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={[styles.page, { paddingTop: insets.top + 12 }]}>
      <Text style={T.h1}>Account</Text>
      {s.user && (
        <Panel>
          <View style={T.row}>
            <Sprite speciesId={s.user.speciesId} size={56} framed />
            <View style={{ flex: 1 }}>
              <Text style={[T.body, { fontWeight: "800", fontSize: 18 }]}>{s.user.displayName}</Text>
              <Text style={T.dim}>@{s.user.username} · {device ? "demo data on this phone" : s.apiUrl}</Text>
            </View>
          </View>
          <Button tone="ghost" label={device ? "Switch explorer" : "Sign out"} onPress={leave} />
        </Panel>
      )}

      {device && (
        <Panel title="Conflict lab">
          <Text style={T.body}>Moves show up at once and are confirmed or undone when the answer comes back.</Text>
          <Text style={T.dim}>Simulated round trip</Text>
          <View style={T.wrap}>
            {LATENCIES.map((ms) => <Chip key={ms} label={`${ms} ms`} active={s.latencyMs === ms} onPress={() => dispatch(settingsChanged({ latencyMs: ms }))} />)}
          </View>
          <View style={[T.row, { marginTop: 6 }]}>
            <View style={{ flex: 1 }}>
              <Text style={T.body}>Race a teammate</Text>
              <Text style={T.dim}>
                While your move is in flight, an officer (or you, on another device) takes the same items or Poké, or
                takes the job down. The engine refuses your move with its usual 409/422 and the app rolls it back.
              </Text>
            </View>
            <Switch value={s.race} onValueChange={(race) => { dispatch(settingsChanged({ race })); }}
              trackColor={{ true: C.orange, false: C.panelHi }} thumbColor={C.text} accessibilityLabel="Race a teammate" />
          </View>
        </Panel>
      )}

      <Panel title="Data source">
        <View style={T.wrap}>
          <Chip label="On this phone" active={device} onPress={() => { dispatch(settingsChanged({ mode: "device" })); leave(); }} />
          <Chip label="Spring API" active={!device} onPress={() => { dispatch(settingsChanged({ mode: "api" })); leave(); }} />
        </View>
        <Text style={T.dim}>Switching signs you out. The Spring API runs from api/ in this repository.</Text>
        {device && <Button tone="red" small label="Reset demo data" onPress={() => resetDemo().then(() => { router.dismissAll(); router.replace("/sign-in"); })} />}
      </Panel>

      <Button tone="ghost" label="Close" onPress={() => router.back()} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 14, paddingBottom: 48 },
});
