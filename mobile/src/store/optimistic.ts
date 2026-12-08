// What the server is expected to answer, applied to cached views before it answers. Each recipe mutates an Immer
// draft of one cached response. They only predict what can be predicted exactly from the request (a transfer of
// a known amount, a bag leaving storage); anything computed server side, like a mission's payout split, is left
// to the refetch that follows every write.

import { catalog, item } from "../../../web/src/api/catalog";
import type { ItemStack, MemberView, Mission, MissionStatus, Recruit, StorageView, TeamDetail } from "../../../web/src/api/types";

const order = new Map(catalog.items.map((it, i) => [it.code, i]));

/** Adds `delta` of one item to storage, keeping catalog order and dropping empty stacks, like the server does. */
export function shelve(s: StorageView, itemCode: string, delta: number) {
  const stack = s.items.find((x) => x.itemCode === itemCode);
  if (stack) stack.quantity += delta;
  else s.items.push({ itemCode, quantity: delta });
  s.items = s.items.filter((x) => x.quantity !== 0).sort((a, b) => (order.get(a.itemCode) ?? 0) - (order.get(b.itemCode) ?? 0));
  s.storageValue += (item(itemCode)?.refValue ?? 0) * delta;
}

export function treasury(s: StorageView | TeamDetail, delta: number) {
  s.treasury += delta;
}

export function wallet(members: MemberView[], membershipId: number, delta: number) {
  const m = members.find((x) => x.membershipId === membershipId);
  if (m) m.wallet += delta;
}

export function setStatus(missions: Mission[], missionId: number, status: MissionStatus, at: string) {
  const m = missions.find((x) => x.id === missionId);
  if (!m) return null;
  m.status = status;
  if (status === "DEPARTED") m.departedAt = at;
  else m.closedAt = at;
  return m;
}

/** The bag leaves storage and the party leaves home; the reverse of `packBack`. */
export function depart(s: StorageView, mission: Pick<Mission, "id" | "title" | "bag">) {
  for (const x of mission.bag) shelve(s, x.itemCode, -x.quantity);
  s.inTheField.push({ missionId: mission.id, title: mission.title, items: mission.bag.map((x) => ({ ...x })) });
}

/** Closing a departed mission: unused items come home on success, the whole bag is lost on failure. */
export function packBack(s: StorageView, missionId: number, outcome: "COMPLETED" | "FAILED", used: ItemStack[]) {
  const bag = s.inTheField.find((b) => b.missionId === missionId);
  s.inTheField = s.inTheField.filter((b) => b.missionId !== missionId);
  if (!bag || outcome === "FAILED") return;
  for (const x of bag.items) {
    const back = x.quantity - (used.find((u) => u.itemCode === x.itemCode)?.quantity ?? 0);
    if (back > 0) shelve(s, x.itemCode, back);
  }
}

export function partyStatus(recruits: Recruit[], ids: number[], missionId: number | null) {
  for (const r of recruits) {
    if (!ids.includes(r.id)) continue;
    r.status = missionId == null ? "AVAILABLE" : "ON_MISSION";
    r.missionId = missionId;
  }
}
