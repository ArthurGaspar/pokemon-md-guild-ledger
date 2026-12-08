import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { itemName } from "../../../../web/src/api/catalog";
import type { ItemStack } from "../../../../web/src/api/types";
import { useMembersQuery, useMissionsQuery, usePlanMutation, useRecruitsQuery, useStorageQuery, type ApiFailure } from "../../store/api";
import { Button, Chip, Loading, Panel, T } from "../../ui/kit";
import { Sprite } from "../../ui/Sprite";
import { useTeam } from "../../ui/useTeam";
import { C } from "../../ui/theme";

const PARTY_SIZE = 4;

export default function Plan() {
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const missionId = Number(id);
  const { teamId, team, me } = useTeam();
  const missions = useMissionsQuery(teamId);
  const recruits = useRecruitsQuery(teamId);
  const members = useMembersQuery(teamId);
  const storage = useStorageQuery(teamId);
  const [plan, { isLoading }] = usePlanMutation();
  const mission = missions.data?.find((m) => m.id === missionId);

  const [leader, setLeader] = useState<number>(mission?.leader?.membershipId ?? me);
  const [party, setParty] = useState<number[]>(mission?.party.map((p) => p.recruitId) ?? []);
  const [bag, setBag] = useState<Record<string, number>>(Object.fromEntries((mission?.bag ?? []).map((b) => [b.itemCode, b.quantity])));
  const [error, setError] = useState<string | null>(null);

  if (!mission || !team) return <View style={styles.wrap}><Loading error={missions.error} /></View>;

  // A recruit planned for a different job can't be picked here; the server would refuse it anyway.
  const elsewhere = new Set((missions.data ?? []).filter((m) => m.status === "PLANNED" && m.id !== missionId).flatMap((m) => m.party.map((p) => p.recruitId)));
  const available = (recruits.data ?? []).filter((r) => r.status === "AVAILABLE" && !elsewhere.has(r.id));
  const packed = Object.values(bag).reduce((a, b) => a + b, 0);
  const toggle = (rid: number) => setParty((p) => (p.includes(rid) ? p.filter((x) => x !== rid) : p.length < PARTY_SIZE ? [...p, rid] : p));
  const pack = (code: string, delta: number, stock: number) =>
    setBag((b) => ({ ...b, [code]: Math.max(0, Math.min(stock, (b[code] ?? 0) + delta)) }));

  const save = async () => {
    setError(null);
    const stacks: ItemStack[] = Object.entries(bag).filter(([, q]) => q > 0).map(([itemCode, quantity]) => ({ itemCode, quantity }));
    try {
      await plan({ teamId, missionId, leaderMembershipId: leader, recruitIds: party, bag: stacks }).unwrap();
      router.back();
    } catch (e) {
      const f = e as ApiFailure;
      setError(`${f.detail} (${f.code})`);
    }
  };

  return (
    <ScrollView style={styles.wrap} contentContainerStyle={[styles.page, { paddingTop: insets.top + 12 }]}>
      <Text style={T.h1}>Plan the party</Text>
      <Text style={T.dim}>{mission.title} · {mission.dungeonName} {mission.floorLabel}</Text>

      <Panel title="Leader">
        <View style={T.wrap}>
          {(members.data ?? []).map((m) => (
            <Chip key={m.membershipId} label={m.displayName} active={leader === m.membershipId} onPress={() => setLeader(m.membershipId)} />
          ))}
        </View>
      </Panel>

      <Panel title="Party" right={<Text style={T.dim}>{party.length}/{PARTY_SIZE}</Text>}>
        {available.length === 0 && <Text style={T.dim}>Nobody is home and free.</Text>}
        <View style={styles.grid}>
          {available.map((r) => {
            const on = party.includes(r.id);
            return (
              <Pressable key={r.id} onPress={() => toggle(r.id)} accessibilityRole="checkbox" accessibilityState={{ checked: on }}
                style={[styles.recruit, on && { borderColor: C.gold, backgroundColor: C.panelHi }]}>
                <Sprite speciesId={r.speciesId} size={48} />
                <Text style={T.body} numberOfLines={1}>{r.nickname ?? r.speciesName}</Text>
                <Text style={T.faint}>Lv {r.level}</Text>
              </Pressable>
            );
          })}
        </View>
      </Panel>

      <Panel title="Bag" right={<Text style={T.dim}>{packed}/{team.bagCap}</Text>}>
        {(storage.data?.items ?? []).map((s) => (
          <View key={s.itemCode} style={styles.bagRow}>
            <Text style={[T.body, { flex: 1 }]}>{itemName(s.itemCode)} <Text style={T.faint}>({s.quantity} in storage)</Text></Text>
            <Button small tone="ghost" label="−" disabled={!bag[s.itemCode]} onPress={() => pack(s.itemCode, -1, s.quantity)} />
            <Text style={[T.body, styles.qty]}>{bag[s.itemCode] ?? 0}</Text>
            <Button small tone="ghost" label="+" disabled={packed >= team.bagCap || (bag[s.itemCode] ?? 0) >= s.quantity} onPress={() => pack(s.itemCode, 1, s.quantity)} />
          </View>
        ))}
        <Text style={T.faint}>Nothing leaves storage until the party departs.</Text>
      </Panel>

      {error && <Text style={{ color: C.red }}>{error}</Text>}
      <View style={T.row}>
        <View style={{ flex: 1 }}><Button tone="ghost" label="Cancel" onPress={() => router.back()} /></View>
        <View style={{ flex: 1 }}><Button label={isLoading ? "Saving…" : "Save plan"} disabled={isLoading || party.length === 0} onPress={save} /></View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: C.bg },
  page: { padding: 16, gap: 14, paddingBottom: 48 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  recruit: { width: 96, alignItems: "center", padding: 6, borderRadius: 12, borderWidth: 2, borderColor: C.edge },
  bagRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  qty: { minWidth: 24, textAlign: "center", fontWeight: "800" },
});
