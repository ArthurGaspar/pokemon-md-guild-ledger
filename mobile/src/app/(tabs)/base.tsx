import { router } from "expo-router";
import { useEffect } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, LinearTransition, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { rank } from "../../../../web/src/api/catalog";
import { useEventsQuery, useMissionsQuery, useStorageQuery } from "../../store/api";
import { Bobbing } from "../../ui/Expedition";
import { Loading, Panel, T } from "../../ui/kit";
import { PokeCounter } from "../../ui/PokeCounter";
import { useTeam } from "../../ui/useTeam";
import { C, DIFF_COLORS } from "../../ui/theme";

function ago(iso: string | null) {
  if (!iso) return "";
  const h = Math.max(0, (Date.now() - Date.parse(iso)) / 3_600_000);
  return h < 1 ? "just now" : h < 48 ? `${Math.round(h)} h ago` : `${Math.round(h / 24)} days ago`;
}

function RankBar({ points, from, to }: { points: number; from: number; to: number | null }) {
  const p = useSharedValue(0);
  const target = to == null ? 1 : Math.min(1, (points - from) / Math.max(1, to - from));
  useEffect(() => {
    p.value = withTiming(target, { duration: 900 });
  }, [p, target]);
  const fill = useAnimatedStyle(() => ({ width: `${p.value * 100}%` }));
  return (
    <View style={styles.bar}>
      <Animated.View style={[styles.barFill, fill]} />
    </View>
  );
}

export default function Base() {
  const { teamId, team, user } = useTeam();
  const storage = useStorageQuery(teamId);
  const missions = useMissionsQuery(teamId);
  const events = useEventsQuery(teamId);
  const out = (missions.data ?? []).filter((m) => m.status === "DEPARTED");
  const ready = (missions.data ?? []).filter((m) => m.status === "PLANNED").length;
  const refetch = () => { storage.refetch(); missions.refetch(); events.refetch(); };

  return (
    <ScrollView
      contentContainerStyle={styles.page}
      refreshControl={<RefreshControl refreshing={storage.isFetching && !storage.isLoading} onRefresh={refetch} tintColor={C.gold} />}
    >
      <Panel title="Poké">
        <View style={styles.money}>
          <View style={{ flex: 1 }}>
            <Text style={T.dim}>Treasury</Text>
            <PokeCounter value={storage.data?.treasury} size={32} label="Treasury" />
          </View>
          <View>
            <Text style={T.dim}>{user.displayName}'s wallet</Text>
            <PokeCounter value={storage.data?.myWallet} size={22} color={C.text} label="Your wallet" />
          </View>
        </View>
      </Panel>

      {team && (
        <Panel title="Rank" right={<Text style={T.dim}>{team.rankPoints} pts</Text>}>
          <Text style={T.body}>{team.rankName}{team.nextRank ? ` → ${team.nextRank.name} at ${team.nextRank.minPoints}` : " (top rank)"}</Text>
          <RankBar points={team.rankPoints} from={rank(team.rank)?.minPoints ?? 0} to={team.nextRank?.minPoints ?? null} />
          <Text style={T.faint}>Jobs up to {team.maxDifficulty} · {team.rosterCap} recruits · bag of {team.bagCap}</Text>
        </Panel>
      )}

      <Panel title="In the field" right={<Text style={T.dim}>{ready} ready to go</Text>}>
        {missions.isLoading && <Loading />}
        {missions.data && out.length === 0 && <Text style={T.dim}>Nobody is out. Swipe a planned job on the board to send a party.</Text>}
        {out.map((m) => (
          <Animated.View key={m.id} entering={FadeIn} layout={LinearTransition}>
            <Pressable onPress={() => router.push("/board")} style={styles.trip} accessibilityRole="button">
              <View style={T.row}>
                <Text style={[styles.diff, { backgroundColor: DIFF_COLORS[m.difficulty] }]}>{m.difficulty === "STAR" ? "★" : m.difficulty}</Text>
                <Text style={[T.body, { flex: 1, fontWeight: "800" }]} numberOfLines={1}>{m.title}</Text>
              </View>
              <View style={styles.trail}>
                {m.leader && <Bobbing speciesId={m.leader.speciesId} size={44} mirrored />}
                {m.party.map((p, i) => <Bobbing key={p.recruitId} speciesId={p.speciesId} size={44} delay={(i + 1) * 90} mirrored />)}
                <View style={{ flex: 1 }} />
                <Text style={styles.where}>{m.dungeonName}{"\n"}<Text style={{ color: C.gold }}>{m.floorLabel}</Text></Text>
              </View>
              <Text style={T.faint}>Left {ago(m.departedAt)} · reward {m.rewardPoke.toLocaleString("en-US")} P</Text>
            </Pressable>
          </Animated.View>
        ))}
      </Panel>

      <Panel title="Logbook">
        {events.isLoading && <Loading />}
        {(events.data ?? []).slice(0, 10).map((e) => (
          <Animated.View key={e.id} entering={FadeIn} layout={LinearTransition} style={styles.event}>
            <Text style={T.body}>{e.summary}</Text>
            <Text style={T.faint}>{e.actor ? `${e.actor} · ` : ""}{ago(e.createdAt)}</Text>
          </Animated.View>
        ))}
      </Panel>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 14, paddingBottom: 32 },
  money: { flexDirection: "row", alignItems: "flex-end", gap: 12 },
  bar: { height: 12, borderRadius: 6, backgroundColor: C.bg, overflow: "hidden", borderWidth: 1, borderColor: C.edge },
  barFill: { height: "100%", backgroundColor: C.gold, borderRadius: 6 },
  trip: { backgroundColor: C.bg, borderRadius: 12, padding: 10, gap: 6 },
  trail: { flexDirection: "row", alignItems: "flex-end", gap: 2, borderBottomWidth: 2, borderStyle: "dashed", borderBottomColor: C.faint, paddingBottom: 2 },
  where: { color: C.dim, fontSize: 12, textAlign: "right", fontWeight: "700" },
  diff: { color: C.bg, fontWeight: "900", paddingHorizontal: 7, paddingVertical: 1, borderRadius: 6, overflow: "hidden" },
  event: { borderLeftWidth: 3, borderLeftColor: C.edge, paddingLeft: 10 },
});
