import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, FadeOut, LinearTransition } from "react-native-reanimated";
import { catalog, item, itemName } from "../../../../web/src/api/catalog";
import {
  useCashOutMutation, useContributeMutation, useDepositItemMutation, useDepositPokeMutation, useDiscardItemMutation,
  useMembersQuery, usePayoutMutation, useStorageQuery,
} from "../../store/api";
import { Button, Chip, Loading, Panel, T } from "../../ui/kit";
import { PokeCounter } from "../../ui/PokeCounter";
import { Sprite } from "../../ui/Sprite";
import { useTeam } from "../../ui/useTeam";
import { C, fmt } from "../../ui/theme";

const CATEGORY_COLORS: Record<string, string> = {
  berry: "#5aaee6", food: "#f39445", seed: "#8bc34a", drink: "#bb7af2", orb: "#4fc3f7", throwable: "#b0b0b0",
};
const AMOUNTS = [10, 50, 100, 500];

function Glyph({ code }: { code: string }) {
  const cat = item(code)?.category ?? "food";
  return <View style={[styles.glyph, { backgroundColor: CATEGORY_COLORS[cat] }, cat === "orb" && { borderRadius: 12 }]} />;
}

function Stepper({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [styles.step, { opacity: disabled ? 0.3 : pressed ? 0.6 : 1 }]}>
      <Text style={styles.stepText}>{label.startsWith("Discard") ? "−" : "+"}</Text>
    </Pressable>
  );
}

export default function Storage() {
  const { teamId, me, role, can } = useTeam();
  const storage = useStorageQuery(teamId);
  const members = useMembersQuery(teamId);
  const [depositItem] = useDepositItemMutation();
  const [discardItem] = useDiscardItemMutation();
  const [contribute] = useContributeMutation();
  const [cashOut] = useCashOutMutation();
  const [depositPoke] = useDepositPokeMutation();
  const [payout] = usePayoutMutation();
  const [amount, setAmount] = useState(50);
  const [payee, setPayee] = useState<number | null>(null);

  const s = storage.data;
  const officer = can("OFFICER");
  const leader = role === "LEADER";
  const missing = catalog.items.filter((it) => !s?.items.some((x) => x.itemCode === it.code));
  // Errors are surfaced as rollback notices by the store, so the promises only need to not be left unhandled.
  const quiet = (p: { unwrap: () => Promise<unknown> }) => p.unwrap().catch(() => {});

  return (
    <ScrollView
      contentContainerStyle={styles.page}
      refreshControl={<RefreshControl refreshing={storage.isFetching && !storage.isLoading} onRefresh={() => { storage.refetch(); members.refetch(); }} tintColor={C.gold} />}
    >
      {storage.isLoading || storage.error ? <Loading error={storage.error} /> : null}

      <Panel title="Move Poké">
        <View style={styles.money}>
          <View style={{ flex: 1 }}>
            <Text style={T.dim}>Treasury</Text>
            <PokeCounter value={s?.treasury} size={30} label="Treasury" />
          </View>
          <View>
            <Text style={T.dim}>Your wallet</Text>
            <PokeCounter value={s?.myWallet} size={22} color={C.text} label="Your wallet" />
          </View>
        </View>
        <View style={T.wrap}>
          {AMOUNTS.map((a) => <Chip key={a} label={`${a} P`} active={amount === a} onPress={() => setAmount(a)} />)}
        </View>
        <View style={T.wrap}>
          <Button small label="Give to treasury" onPress={() => quiet(contribute({ teamId, amount, me }))} />
          <Button small tone="ghost" label="Cash out" onPress={() => quiet(cashOut({ teamId, amount, me }))} />
          {officer && <Button small tone="blue" label="Record income" onPress={() => quiet(depositPoke({ teamId, amount, me, memo: "Recorded on mobile" }))} />}
        </View>
        {leader && (
          <View style={{ gap: 8 }}>
            <Text style={T.dim}>Pay a member from the treasury</Text>
            <View style={T.wrap}>
              {(members.data ?? []).map((m) => (
                <Chip key={m.membershipId} label={m.displayName} active={payee === m.membershipId} onPress={() => setPayee(m.membershipId)} />
              ))}
            </View>
            <Button small tone="blue" label={`Pay ${fmt(amount)} P`} disabled={payee == null}
              onPress={() => payee != null && quiet(payout({ teamId, amount, me, membershipId: payee, memo: "Paid on mobile" }))} />
          </View>
        )}
      </Panel>

      <Panel title="Shelves" right={<Text style={T.dim}>worth {fmt(s?.storageValue ?? 0)} P</Text>}>
        {s && s.items.length === 0 && <Text style={T.dim}>Storage is empty.</Text>}
        {(s?.items ?? []).map((x) => (
          <Animated.View key={x.itemCode} entering={FadeIn} exiting={FadeOut} layout={LinearTransition} style={styles.shelf}>
            <Glyph code={x.itemCode} />
            <View style={{ flex: 1 }}>
              <Text style={T.body}>{itemName(x.itemCode)}</Text>
              <Text style={T.faint}>{item(x.itemCode)?.refValue} P each</Text>
            </View>
            {officer && <Stepper label={`Discard one ${itemName(x.itemCode)}`} onPress={() => quiet(discardItem({ teamId, itemCode: x.itemCode, quantity: 1 }))} />}
            <View style={{ minWidth: 44, alignItems: "flex-end" }}>
              <PokeCounter value={x.quantity} size={20} color={C.text} unit="" label={itemName(x.itemCode)} />
            </View>
            <Stepper label={`Store one ${itemName(x.itemCode)}`} onPress={() => quiet(depositItem({ teamId, itemCode: x.itemCode, quantity: 1 }))} />
          </Animated.View>
        ))}
        {missing.length > 0 && (
          <>
            <Text style={[T.dim, { marginTop: 6 }]}>Store something new</Text>
            <View style={T.wrap}>
              {missing.map((it) => (
                <Chip key={it.code} label={`+ ${it.name}`} onPress={() => quiet(depositItem({ teamId, itemCode: it.code, quantity: 1 }))} />
              ))}
            </View>
          </>
        )}
        <Text style={T.faint}>{officer ? "Anyone can store items; officers can discard." : "Anyone can store items; only officers discard."}</Text>
      </Panel>

      <Panel title="Packed and out">
        {s && s.inTheField.length === 0 && <Text style={T.dim}>No bags are out.</Text>}
        {(s?.inTheField ?? []).map((b) => (
          <Animated.View key={b.missionId} entering={FadeIn} exiting={FadeOut} layout={LinearTransition} style={styles.bag}>
            <Text style={[T.body, { fontWeight: "800" }]}>{b.title}</Text>
            <Text style={T.dim}>{b.items.map((x) => `${x.quantity} × ${itemName(x.itemCode)}`).join(", ") || "Nothing packed"}</Text>
          </Animated.View>
        ))}
      </Panel>

      <Panel title="Wallets">
        {(members.data ?? []).map((m) => (
          <View key={m.membershipId} style={styles.shelf}>
            <Sprite speciesId={m.speciesId} size={36} framed />
            <Text style={[T.body, { flex: 1 }]}>{m.displayName} <Text style={T.faint}>{m.role.toLowerCase()}</Text></Text>
            <PokeCounter value={m.wallet} size={16} color={C.text} label={`${m.displayName}'s wallet`} />
          </View>
        ))}
      </Panel>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 14, paddingBottom: 40 },
  money: { flexDirection: "row", alignItems: "flex-end", gap: 12 },
  shelf: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 4 },
  glyph: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: "#0004" },
  step: { width: 36, height: 36, borderRadius: 10, borderWidth: 2, borderColor: C.edge, alignItems: "center", justifyContent: "center" },
  stepText: { color: C.text, fontSize: 20, fontWeight: "900", lineHeight: 22 },
  bag: { backgroundColor: C.bg, borderRadius: 12, padding: 10, gap: 2 },
});
