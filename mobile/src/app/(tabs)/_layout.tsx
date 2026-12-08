import { Redirect, router } from "expo-router";
import { Tabs } from "expo-router/js-tabs";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTeamQuery } from "../../store/api";
import { useAppSelector } from "../../store/store";
import { Button, Panel, T } from "../../ui/kit";
import { Sprite } from "../../ui/Sprite";
import { C } from "../../ui/theme";

const ICONS: Record<string, string> = { base: "⌂", board: "✦", storage: "▤", ledger: "≡" };

function Header() {
  const insets = useSafeAreaInsets();
  const { teamId, user } = useAppSelector((s) => s.session);
  const { data: team } = useTeamQuery(teamId!);
  return (
    <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
      <View style={{ flex: 1 }}>
        <Text style={styles.team} numberOfLines={1}>{team?.name ?? " "}</Text>
        <Text style={T.faint}>{team ? `${team.rankName} rank · ${team.myRole.toLowerCase()}` : " "}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Account and settings" onPress={() => router.push("/settings")} style={styles.me}>
        <Sprite speciesId={user!.speciesId} size={40} framed />
      </Pressable>
    </View>
  );
}

export default function TabsLayout() {
  const { token, teamId } = useAppSelector((s) => s.session);
  const insets = useSafeAreaInsets();
  if (!token) return <Redirect href="/sign-in" />;
  if (teamId == null) {
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, padding: 16, justifyContent: "center" }}>
        <Panel title="No team yet">
          <Text style={T.body}>This account isn't on a team. Accept an invitation from the web client, or pick another explorer.</Text>
          <Button label="Account and settings" onPress={() => router.push("/settings")} />
        </Panel>
      </View>
    );
  }
  return (
    <Tabs
      screenOptions={({ route }) => ({
        header: () => <Header />,
        sceneStyle: { backgroundColor: C.bg },
        tabBarStyle: { backgroundColor: C.panel, borderTopColor: C.edge, borderTopWidth: 2, height: 62 + insets.bottom, paddingTop: 4, paddingBottom: insets.bottom + 6 },
        tabBarActiveTintColor: C.gold,
        tabBarInactiveTintColor: C.dim,
        tabBarLabelStyle: { fontWeight: "800", fontSize: 11 },
        tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 18, lineHeight: 22, fontWeight: "900" }}>{ICONS[route.name]}</Text>,
      })}
    >
      <Tabs.Screen name="base" options={{ title: "Base" }} />
      <Tabs.Screen name="board" options={{ title: "Job Board" }} />
      <Tabs.Screen name="storage" options={{ title: "Storage" }} />
      <Tabs.Screen name="ledger" options={{ title: "Ledger" }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingBottom: 10, backgroundColor: C.bg, borderBottomWidth: 2, borderBottomColor: C.panelHi },
  team: { color: C.text, fontSize: 20, fontWeight: "900" },
  me: { padding: 2 },
});
