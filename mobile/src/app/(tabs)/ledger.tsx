import { FlatList, StyleSheet, Text, View } from "react-native";
import { itemName } from "../../../../web/src/api/catalog";
import type { LedgerEntry } from "../../../../web/src/api/types";
import { useLedgerQuery, useMembersQuery } from "../../store/api";
import { Loading, T } from "../../ui/kit";
import { useTeam } from "../../ui/useTeam";
import { C, fmt } from "../../ui/theme";

function account(key: string, names: Map<number, string>) {
  const [kind, id] = key.split(":");
  if (kind === "wallet") return `${names.get(Number(id)) ?? "member"}'s wallet`;
  if (kind === "bag") return `bag of job #${id}`;
  return kind;
}

export default function Ledger() {
  const { teamId } = useTeam();
  const ledger = useLedgerQuery(teamId);
  const members = useMembersQuery(teamId);
  const names = new Map((members.data ?? []).map((m) => [m.membershipId, m.displayName]));
  const items = ledger.data?.items ?? [];

  // Entries come newest first; a stripe per transaction shows which legs belong together.
  const stripe = new Map<string, number>();
  for (const e of items) if (!stripe.has(e.txn)) stripe.set(e.txn, stripe.size % 2);

  const render = ({ item: e }: { item: LedgerEntry }) => (
    <View style={[styles.entry, stripe.get(e.txn) ? styles.alt : null]}>
      <View style={{ flex: 1 }}>
        <Text style={T.body}>{account(e.accountKey, names)}</Text>
        <Text style={T.faint}>{e.reason.toLowerCase().replace(/_/g, " ")}{e.memo ? ` · ${e.memo}` : ""}{e.actor ? ` · ${e.actor}` : ""}</Text>
      </View>
      <View style={{ alignItems: "flex-end" }}>
        <Text style={[styles.delta, { color: e.delta > 0 ? C.green : C.red }]}>
          {e.delta > 0 ? "+" : "−"}{fmt(Math.abs(e.delta))} {e.asset === "POKE" ? "P" : itemName(e.asset)}
        </Text>
        <Text style={T.faint}>= {fmt(e.balanceAfter)}</Text>
      </View>
    </View>
  );

  return (
    <FlatList
      data={items}
      keyExtractor={(e) => String(e.id)}
      renderItem={render}
      contentContainerStyle={styles.page}
      refreshing={ledger.isFetching && !ledger.isLoading}
      onRefresh={() => { ledger.refetch(); }}
      ListHeaderComponent={
        <Text style={[T.dim, { marginBottom: 8 }]}>
          {ledger.data ? `Latest ${items.length} of ${fmt(ledger.data.total)} entries. Every transaction nets to zero per asset; the world account is the outside.` : ""}
        </Text>
      }
      ListEmptyComponent={ledger.isLoading || ledger.error ? <Loading error={ledger.error} /> : undefined}
    />
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, paddingBottom: 40 },
  entry: { flexDirection: "row", gap: 10, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 8 },
  alt: { backgroundColor: C.panel },
  delta: { fontWeight: "800", fontVariant: ["tabular-nums"] },
});
