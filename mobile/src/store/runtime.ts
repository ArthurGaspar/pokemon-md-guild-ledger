import AsyncStorage from "@react-native-async-storage/async-storage";
import { Engine, type State } from "../../../web/src/engine/engine";
import { seed } from "../../../web/src/engine/seed";
import { baseApi } from "./api";
import { hydrated, pushed, signedOut, type SessionState } from "./session";
import { makeStore } from "./store";
import { DeviceTransport, HttpTransport, type Transport } from "./transport";

const ENGINE_KEY = "guild-ledger.engine.v1";
const SESSION_KEY = "guild-ledger.session.v1";

const transport = { current: null as unknown as Transport };
export const store = makeStore(transport);

let device: DeviceTransport | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;

// Writing the whole engine state on every request would stall the JS thread during quick taps; a short debounce
// coalesces a burst into one write. Losing the last few hundred milliseconds on a crash only loses demo data.
function persistEngine(state: State) {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    AsyncStorage.setItem(ENGINE_KEY, JSON.stringify(state)).catch(() => {});
  }, 300);
}

function makeDevice(state: State | null) {
  const engine = new Engine(state ?? undefined);
  if (!state) seed(engine);
  device = new DeviceTransport(engine, {
    latencyMs: () => store.getState().session.latencyMs,
    race: () => store.getState().session.race,
    onRival: (text) => store.dispatch(pushed({ kind: "rival", text })),
    persist: persistEngine,
  });
  if (!state) persistEngine(engine.state);
}

export function applyMode() {
  const s = store.getState().session;
  transport.current = s.mode === "api" ? new HttpTransport(s.apiUrl) : device!;
}

export function deviceTransport() {
  return device!;
}

export async function boot() {
  const [savedSession, savedEngine] = await Promise.all([
    AsyncStorage.getItem(SESSION_KEY).catch(() => null),
    AsyncStorage.getItem(ENGINE_KEY).catch(() => null),
  ]);
  if (savedSession) store.dispatch(hydrated(JSON.parse(savedSession) as Partial<SessionState>));
  makeDevice(savedEngine ? (JSON.parse(savedEngine) as State) : null);
  applyMode();

  let last = store.getState().session;
  store.subscribe(() => {
    const now = store.getState().session;
    if (now === last) return;
    if (now.mode !== last.mode || now.apiUrl !== last.apiUrl) applyMode();
    last = now;
    AsyncStorage.setItem(SESSION_KEY, JSON.stringify(now)).catch(() => {});
  });
}

export function signOut() {
  store.dispatch(signedOut());
  store.dispatch(baseApi.util.resetApiState());
}

/** Reseeds the on-device demo, like "Reset browser data" in the web build. */
export async function resetDemo() {
  signOut();
  await AsyncStorage.removeItem(ENGINE_KEY).catch(() => {});
  makeDevice(null);
  applyMode();
}
