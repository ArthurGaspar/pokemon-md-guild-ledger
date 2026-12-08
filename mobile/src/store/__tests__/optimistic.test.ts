import { Engine } from "../../../../web/src/engine/engine";
import { seed } from "../../../../web/src/engine/seed";
import type { Mission, StorageView } from "../../../../web/src/api/types";
import { api } from "../api";
import * as recipe from "../optimistic";
import { pushed, signedIn } from "../session";
import { makeStore, type AppStore } from "../store";
import { DeviceTransport } from "../transport";

// These run the real engine (the same one the web build and the contract scenario use) behind the real store, so a
// refusal is the engine applying its rules to a conflicting write, not a mocked error.

let engine: Engine;
let store: AppStore;
let race = false;
let teamId: number;
let me: number;

function setup(username: string) {
  engine = new Engine();
  seed(engine, Date.parse("2026-11-20T12:00:00Z"));
  race = false;
  const transport = new DeviceTransport(engine, {
    latencyMs: () => 20, race: () => race, onRival: (text) => store.dispatch(pushed({ kind: "rival", text })),
  });
  store = makeStore({ current: transport });
  const auth = engine.impersonate(username);
  const meView = engine.handle("GET", "/api/me", null, auth.token).body as any;
  teamId = meView.teams[0].id;
  store.dispatch(signedIn({ token: auth.token, user: auth.user, teamId }));
  me = (engine.handle("GET", `/api/teams/${teamId}`, null, auth.token).body as any).myMembershipId;
}

async function load<K extends "storage" | "missions" | "team" | "members" | "recruits">(endpoint: K) {
  await store.dispatch((api.endpoints[endpoint] as any).initiate(teamId));
}

const cached = () => api.endpoints.storage.select(teamId)(store.getState()).data as StorageView;
const missions = () => api.endpoints.missions.select(teamId)(store.getState()).data as Mission[];
const qty = (code: string) => cached().items.find((x) => x.itemCode === code)?.quantity ?? 0;

/** Every distinct value the selector takes while the store changes, starting from the current one. */
function trace<T>(read: () => T) {
  const seen: T[] = [read()];
  const unsubscribe = store.subscribe(() => {
    const v = read();
    if (v !== seen[seen.length - 1]) seen.push(v);
  });
  return { seen, unsubscribe };
}

const settle = () => new Promise((r) => setTimeout(r, 150));

// RTK Query keeps unused cache entries alive on a timer; clear them so nothing fires after the environment is gone.
afterEach(() => store.dispatch(api.util.resetApiState()));

describe("optimistic moves against the on-device engine", () => {
  test("a discard shows at once and stays when the server accepts it", async () => {
    setup("teo");
    await load("storage");
    const before = qty("oran-berry");
    const pending = store.dispatch(api.endpoints.discardItem.initiate({ teamId, itemCode: "oran-berry", quantity: 2 }));
    expect(qty("oran-berry")).toBe(before - 2);
    await pending.unwrap();
    await settle();
    expect(qty("oran-berry")).toBe(before - 2);
    expect(store.getState().notices).toEqual([]);
  });

  test("a discard rolls back when a teammate got to the stock first", async () => {
    setup("mira");
    await load("storage");
    const before = qty("oran-berry");
    race = true;
    const t = trace(() => qty("oran-berry"));
    const result = await store.dispatch(api.endpoints.discardItem.initiate({ teamId, itemCode: "oran-berry", quantity: 2 }));
    await settle();
    t.unsubscribe();

    expect("error" in result && result.error).toMatchObject({ status: 422, code: "ledger.insufficient-stock" });
    // Optimistic value, then the rollback, then the refetched truth: the rival left exactly one fewer than needed.
    expect(t.seen).toEqual([before, before - 2, before, 1]);
    const kinds = store.getState().notices.map((n) => n.kind);
    expect(kinds).toEqual(["rival", "rollback"]);
    expect(store.getState().notices[1].detail).toContain("ledger.insufficient-stock");
  });

  test("giving Poké moves wallet and treasury together, and both come back on refusal", async () => {
    setup("teo");
    await Promise.all([load("storage"), load("team"), load("members")]);
    const wallet = cached().myWallet;
    const treasury = cached().treasury;
    expect(wallet).toBeGreaterThan(0);

    const ok = store.dispatch(api.endpoints.contribute.initiate({ teamId, amount: 10, me }));
    expect(cached().myWallet).toBe(wallet - 10);
    expect(cached().treasury).toBe(treasury + 10);
    expect(api.endpoints.team.select(teamId)(store.getState()).data!.treasury).toBe(treasury + 10);
    await ok.unwrap();
    await settle();

    // Give everything that is left; the "other device" cashes out a single Poké first, so it no longer fits.
    race = true;
    const left = wallet - 10;
    const t = trace(() => cached().myWallet);
    const refused = await store.dispatch(api.endpoints.contribute.initiate({ teamId, amount: left, me }));
    await settle();
    t.unsubscribe();
    expect("error" in refused && refused.error).toMatchObject({ status: 422, code: "ledger.insufficient-funds" });
    expect(t.seen).toEqual([left, 0, left, left - 1]);
    expect(cached().treasury).toBe(treasury + 10);
  });

  test("departing rolls back with a 409 when the job is taken down meanwhile", async () => {
    setup("mira");
    await Promise.all([load("missions"), load("storage"), load("recruits")]);
    const planned = missions().find((m) => m.status === "PLANNED")!;
    const oran = qty("oran-berry");
    race = true;

    const pending = store.dispatch(api.endpoints.depart.initiate({ teamId, missionId: planned.id }));
    expect(missions().find((m) => m.id === planned.id)!.status).toBe("DEPARTED");
    expect(qty("oran-berry")).toBe(oran - planned.bag.find((b) => b.itemCode === "oran-berry")!.quantity);
    expect(cached().inTheField.some((b) => b.missionId === planned.id)).toBe(true);

    const result = await pending;
    expect("error" in result && result.error).toMatchObject({ status: 409, code: "mission.bad-status" });
    expect(missions().find((m) => m.id === planned.id)!.status).toBe("PLANNED");
    expect(qty("oran-berry")).toBe(oran);

    await settle();
    expect(missions().find((m) => m.id === planned.id)!.status).toBe("CANCELLED");
  });

  test("departing without a race moves the bag and the party", async () => {
    setup("mira");
    await Promise.all([load("missions"), load("storage"), load("recruits")]);
    const planned = missions().find((m) => m.status === "PLANNED")!;
    await store.dispatch(api.endpoints.depart.initiate({ teamId, missionId: planned.id })).unwrap();
    await settle();
    expect(missions().find((m) => m.id === planned.id)!.status).toBe("DEPARTED");
    const recruits = api.endpoints.recruits.select(teamId)(store.getState()).data!;
    for (const p of planned.party) expect(recruits.find((r) => r.id === p.recruitId)!.status).toBe("ON_MISSION");
  });
});

describe("recipes", () => {
  const storage = (): StorageView => ({
    items: [{ itemCode: "apple", quantity: 2 }], storageValue: 0, treasury: 100, myWallet: 50, inTheField: [],
  });

  test("shelve keeps catalog order and drops empty stacks", () => {
    const s = storage();
    recipe.shelve(s, "oran-berry", 3);
    expect(s.items.map((x) => x.itemCode)).toEqual(["oran-berry", "apple"]);
    recipe.shelve(s, "apple", -2);
    expect(s.items).toEqual([{ itemCode: "oran-berry", quantity: 3 }]);
  });

  test("a bag goes out on departure and comes back minus what was used", () => {
    const s = storage();
    recipe.depart(s, { id: 7, title: "x", bag: [{ itemCode: "apple", quantity: 2 }] });
    expect(s.items).toEqual([]);
    recipe.packBack(s, 7, "COMPLETED", [{ itemCode: "apple", quantity: 1 }]);
    expect(s.items).toEqual([{ itemCode: "apple", quantity: 1 }]);
    expect(s.inTheField).toEqual([]);
  });

  test("a failed mission loses its bag", () => {
    const s = storage();
    recipe.depart(s, { id: 7, title: "x", bag: [{ itemCode: "apple", quantity: 2 }] });
    recipe.packBack(s, 7, "FAILED", []);
    expect(s.items).toEqual([]);
  });
});
