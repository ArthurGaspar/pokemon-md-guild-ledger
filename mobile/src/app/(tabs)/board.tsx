import { router } from "expo-router";
import { useCallback, useState } from "react";
import { RefreshControl, StyleSheet, Text, View } from "react-native";
import { ScrollView } from "react-native-gesture-handler";
import Animated, { FadeIn, FadeOut, LinearTransition } from "react-native-reanimated";
import { itemName } from "../../../../web/src/api/catalog";
import type { Mission } from "../../../../web/src/api/types";
import { useCancelMutation, useDepartMutation, useMissionsQuery, useReportMutation } from "../../store/api";
import { pushed } from "../../store/session";
import { useAppDispatch } from "../../store/store";
import { Expedition } from "../../ui/Expedition";
import { Loading, T } from "../../ui/kit";
import { Sprite } from "../../ui/Sprite";
import { SwipeCard, type SwipeAction } from "../../ui/SwipeCard";
import { useTeam } from "../../ui/useTeam";
import { C, DIFF_COLORS, STATUS_COLORS, fmt } from "../../ui/theme";

const STAGE: Record<string, number> = { DEPARTED: 0, PLANNED: 1, POSTED: 2 };
const OPEN = new Set(Object.keys(STAGE));

interface Trip { id: number; party: number[]; title: string; place: string; recalled: boolean }

function Notice({ m }: { m: Mission }) {
  return (
    <View style={[styles.card, { borderColor: STATUS_COLORS[m.status] }]}>
      <View style={styles.pin} />
      <View style={T.row}>
        <Text style={[styles.diff, { backgroundColor: DIFF_COLORS[m.difficulty] }]}>{m.difficulty === "STAR" ? "★" : m.difficulty}</Text>
        <Text style={[styles.status, { backgroundColor: STATUS_COLORS[m.status] }]}>{m.status.toLowerCase()}</Text>
        <View style={{ flex: 1 }} />
        <Text style={styles.reward}>{fmt(m.rewardPoke)} P</Text>
      </View>
      <View style={[T.row, { alignItems: "flex-start" }]}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.title}>{m.title}</Text>
          <Text style={styles.ink}>{m.dungeonName} {m.floorLabel} · {m.kind.toLowerCase()}</Text>
        </View>
        {m.clientSpeciesId != null && <Sprite speciesId={m.clientSpeciesId} size={52} />}
      </View>
      {m.leader && (
        <View style={[T.row, { gap: 0 }]}>
          <Sprite speciesId={m.leader.speciesId} size={34} framed />
          {m.party.map((p) => <Sprite key={p.recruitId} speciesId={p.speciesId} size={34} style={{ marginLeft: -4 }} />)}
          <Text style={[styles.ink, { marginLeft: 8, flex: 1, fontSize: 12 }]} numberOfLines={2}>
            {m.leader.displayName} leads{m.bag.length ? ` · ${m.bag.map((b) => `${b.quantity} ${itemName(b.itemCode)}`).join(", ")}` : ""}
          </Text>
        </View>
      )}
    </View>
  );
}

export default function Board() {
  const dispatch = useAppDispatch();
  const { teamId, me, can } = useTeam();
  const missions = useMissionsQuery(teamId);
  const [depart] = useDepartMutation();
  const [report] = useReportMutation();
  const [cancel] = useCancelMutation();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [refusals, setRefusals] = useState<Record<number, number>>({});
  const closeTrip = useCallback(() => setTrip(null), []);

  const refused = (id: number) => setRefusals((r) => ({ ...r, [id]: (r[id] ?? 0) + 1 }));

  const open = (missions.data ?? [])
    .filter((m) => OPEN.has(m.status))
    .sort((a, b) => STAGE[a.status] - STAGE[b.status] || b.id - a.id);

  const actionsFor = (m: Mission): { left?: SwipeAction; right?: SwipeAction } => {
    const officer = can("OFFICER");
    const leads = officer || m.leader?.membershipId === me;
    const takeDown: SwipeAction | undefined = officer
      ? { label: "Take down", color: C.faint, onSwipe: () => cancel({ teamId, missionId: m.id }).unwrap().catch(() => refused(m.id)) }
      : undefined;

    if (m.status === "POSTED") {
      return { left: takeDown, right: officer ? { label: "Plan", color: C.blue, onSwipe: () => router.push(`/plan/${m.id}`) } : undefined };
    }
    if (m.status === "PLANNED") {
      return {
        left: takeDown,
        right: leads ? {
          label: "Depart", color: C.gold,
          onSwipe: () => {
            setTrip({
              id: m.id, title: m.title, place: `${m.dungeonName} ${m.floorLabel}`, recalled: false,
              party: [...(m.leader ? [m.leader.speciesId] : []), ...m.party.map((p) => p.speciesId)],
            });
            depart({ teamId, missionId: m.id }).unwrap().catch(() => {
              setTrip((t) => (t && t.id === m.id ? { ...t, recalled: true } : t));
              refused(m.id);
            });
          },
        } : undefined,
      };
    }
    if (m.status === "DEPARTED" && leads) {
      const close = (outcome: "COMPLETED" | "FAILED") => () =>
        report({ teamId, missionId: m.id, outcome, itemsUsed: [], note: null }).unwrap()
          .then(() => dispatch(pushed({
            kind: "done",
            text: outcome === "COMPLETED" ? `“${m.title}” done: ${fmt(m.rewardPoke)} P paid out` : `“${m.title}” failed; the bag is lost`,
          })))
          .catch(() => refused(m.id));
      return {
        left: { label: "Failed", color: C.red, onSwipe: close("FAILED") },
        right: { label: "Success", color: C.green, onSwipe: close("COMPLETED") },
      };
    }
    return {};
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={styles.page}
        refreshControl={<RefreshControl refreshing={missions.isFetching && !missions.isLoading} onRefresh={() => { missions.refetch(); }} tintColor={C.gold} />}
      >
        <Text style={T.dim}>Swipe a notice right to move it forward (plan, depart, report a success) or left to take it down or report a failure.</Text>
        {missions.isLoading || missions.error ? <Loading error={missions.error} /> : null}
        {missions.data && open.length === 0 && <Text style={T.body}>The board is empty.</Text>}
        {open.map((m) => {
          const { left, right } = actionsFor(m);
          return (
            <Animated.View key={m.id} layout={LinearTransition.springify().damping(18)} entering={FadeIn} exiting={FadeOut}>
              <SwipeCard left={left} right={right} shakeKey={refusals[m.id]}>
                <Notice m={m} />
              </SwipeCard>
            </Animated.View>
          );
        })}
      </ScrollView>
      {trip && <Expedition key={trip.id} party={trip.party} title={trip.title} place={trip.place} recalled={trip.recalled} onClose={closeTrip} />}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 14, paddingBottom: 40 },
  card: { backgroundColor: "#f3e6c4", borderRadius: 16, borderWidth: 3, padding: 14, paddingTop: 18, gap: 8 },
  pin: { position: "absolute", top: -7, alignSelf: "center", width: 14, height: 14, borderRadius: 7, backgroundColor: C.red, borderWidth: 2, borderColor: "#8f2b2b" },
  diff: { color: C.bg, fontWeight: "900", paddingHorizontal: 8, paddingVertical: 1, borderRadius: 6, overflow: "hidden" },
  status: { color: C.bg, fontWeight: "900", textTransform: "uppercase", fontSize: 11, letterSpacing: 1, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: "hidden" },
  ink: { color: "#4d4c60", fontSize: 13 },
  reward: { color: "#8a5a00", fontWeight: "900", fontSize: 16 },
  title: { color: "#2a2a3a", fontSize: 17, fontWeight: "900" },
});
