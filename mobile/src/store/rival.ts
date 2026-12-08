// The "race a teammate" demo switch. On a phone talking to the on-device engine, nobody else ever writes, so the
// cache is never stale and nothing is ever refused. This makes another session (an officer, or the same person on
// another device) act on the same Poké or items while a write is in flight, through the engine's normal routes.
// It takes just enough that the user's request no longer fits, so the engine refuses it with its usual codes
// (ledger.insufficient-stock, ledger.insufficient-funds, mission.bad-status) and the app has to roll back.

import type { Engine } from "../../../web/src/engine/engine";
import { itemName } from "../../../web/src/api/catalog";
import type { MemberView, Mission, StorageView } from "../../../web/src/api/types";

const tokens = new Map<string, string>();

export function rivalMove(engine: Engine, method: string, path: string, body: any, token: string | null): string | null {
  const m = path.match(/^\/api\/teams\/(\d+)\/(.+)$/);
  const userId = token ? engine.state.sessions[token] : undefined;
  if (method !== "POST" || !m || userId == null) return null;
  const T = `/api/teams/${m[1]}`;
  const route = m[2];

  const as = (username: string, verb: string, p: string, b?: unknown) => {
    let t = tokens.get(username);
    if (!t || engine.state.sessions[t] == null) {
      t = engine.impersonate(username).token;
      tokens.set(username, t);
    }
    return engine.handle(verb, p, b, t);
  };
  const mine = <X,>(p: string) => {
    const res = engine.handle("GET", p, null, token);
    return res.status === 200 ? (res.body as X) : null;
  };

  const members = mine<MemberView[]>(`${T}/members`);
  const me = members?.find((x) => x.userId === userId);
  if (!members || !me) return null;
  const officer = members.find((x) => x.userId !== userId && x.role !== "MEMBER");
  const ok = (res: { status: number }) => res.status < 300;

  if (route === "storage/discard" && officer) {
    const have = mine<StorageView>(`${T}/storage`)?.items.find((s) => s.itemCode === body?.itemCode)?.quantity ?? 0;
    const take = have - Number(body?.quantity ?? 0) + 1;
    if (take < 1 || have < 1) return null;
    const res = as(officer.username, "POST", `${T}/storage/discard`, { itemCode: body.itemCode, quantity: Math.min(take, have), memo: "Got there first" });
    return ok(res) ? `${officer.displayName} discarded ${Math.min(take, have)} × ${itemName(body.itemCode)} a moment before you` : null;
  }

  if (route === "treasury/contribute" || route === "wallet/cash-out") {
    const take = me.wallet - Number(body?.amount ?? 0) + 1;
    if (take < 1 || me.wallet < 1) return null;
    const res = as(me.username, "POST", `${T}/wallet/cash-out`, { amount: Math.min(take, me.wallet) });
    return ok(res) ? `Your other device cashed out ${Math.min(take, me.wallet)} P from your wallet` : null;
  }

  if (route === "treasury/payout" && me.role === "LEADER") {
    const treasury = mine<StorageView>(`${T}/storage`)?.treasury ?? 0;
    const take = treasury - Number(body?.amount ?? 0) + 1;
    if (take < 1 || treasury < 1) return null;
    const res = as(me.username, "POST", `${T}/treasury/payout`, { membershipId: me.membershipId, amount: Math.min(take, treasury), memo: "Paid from another device" });
    return ok(res) ? `Your other device paid ${Math.min(take, treasury)} P out of the treasury` : null;
  }

  const mission = route.match(/^missions\/(\d+)\/(depart|report)$/);
  if (mission && officer) {
    const id = Number(mission[1]);
    const current = mine<Mission[]>(`${T}/missions`)?.find((x) => x.id === id);
    if (!current) return null;
    if (mission[2] === "depart" && current.status === "PLANNED") {
      return ok(as(officer.username, "POST", `${T}/missions/${id}/cancel`)) ? `${officer.displayName} took “${current.title}” off the board` : null;
    }
    if (mission[2] === "report" && current.status === "DEPARTED") {
      const res = as(officer.username, "POST", `${T}/missions/${id}/report`, { outcome: "COMPLETED", itemsUsed: [], note: "Reported from the guild" });
      return ok(res) ? `${officer.displayName} already reported “${current.title}”` : null;
    }
  }
  return null;
}
