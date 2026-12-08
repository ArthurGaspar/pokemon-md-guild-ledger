# Mobile app internals

`mobile/` is an Expo app (React Native, TypeScript, Expo Router) for the ledger's team screens: base, job board, storage and ledger. What it does for users is in the [root README](../README.md#mobile-app). This page covers how it is built.

## Where the data comes from

The app does not have its own port of the API. Like the web client, it talks through a `Transport` (`src/store/transport.ts`):

- `DeviceTransport` runs **the web client's engine** (`web/src/engine/engine.ts`) on the phone and keeps its state in AsyncStorage (`guild-ledger.engine.v1`). This is the default, and it is why the APK works with no server.
- `HttpTransport` calls the Spring API at the URL set on the sign-in screen (`10.0.2.2:8080` reaches the host from the Android emulator). Native apps don't send an `Origin`, so `GUILD_CORS_ORIGINS` only matters for the Expo web build.

The engine files are imported from `../web/src`, not copied, so the contract scenario that keeps the engine aligned with the Java API also covers what the phone runs. Making that work needs three things:

| Where | What |
|---|---|
| `metro.config.js` | Watches `web/src` and `shared/`, resolves `@shared/…` to `shared/`, and resolves bare imports from files outside `mobile/` (Babel's runtime helpers included) as if they came from `mobile/`, so nothing is loaded from `web/node_modules` |
| `package.json` → `jest` | The same two mappings for Jest (`moduleNameMapper`, `moduleDirectories`) |
| `src/polyfills.ts` | `structuredClone` and a working `URLSearchParams.get` for runtimes that lack them. The engine needs both. |

A change to the engine, `web/src/api/types.ts` or `shared/catalog.json` can therefore break the app's build. The `mobile` CI job typechecks, tests and bundles it on every push.

## State

Redux Toolkit with RTK Query (`src/store/`):

- `session.ts`: the `session` slice (token, user, team, data source, simulated latency, the race switch), persisted to AsyncStorage, and the `notices` slice for toasts.
- `api.ts`: `baseApi` holds the queries (one per view: team, members, missions, recruits, storage, events, ledger), each tagged. The writes are injected into it as `api`.
- `runtime.ts`: the store singleton, boot (hydrating settings and engine state), and switching transports.

The transport is not in the store (it isn't serializable). It is passed as the thunk extra argument, and the base query reads it from `api.extra`.

## Optimistic updates and rollback

Every write that moves Poké or items, and every mission transition, uses the `optimistic(what, recipe)` helper in `api.ts` as its `onQueryStarted`:

1. The recipe patches the cached views it can predict exactly (`updateQueryData`). The recipes themselves are pure functions in `optimistic.ts`. Giving to the treasury, for example, patches the wallet and the treasury in `storage`, the treasury in `team` and the member's row in `members`.
2. If the request fails for any reason (a `409` state conflict, a `422` like `ledger.insufficient-funds`, a `403`, or status `0` for no answer), every patch is undone in reverse order and a "rolled back" notice shows the problem's `code` and `detail`.
3. The mutation's `invalidatesTags` runs on success and on failure, so the affected views are always refetched afterwards. After a rollback, this is what shows the change that caused the conflict.

Only predictable effects are patched. A mission payout is split by the server's policy, so reporting a success patches the mission's status and the returned bag, and the Poké arrive with the refetch.

When adding a write:

- Add the pure recipe to `optimistic.ts`, using only what the request itself determines.
- Patch every cached view that shows the affected value, or the screens will disagree until the refetch.
- List every affected tag in `invalidatesTags`.
- Add a test in `src/store/__tests__/optimistic.test.ts` that checks the optimistic value, the rollback and the refetched truth (the `trace` helper records each distinct value a selector takes).

## The race switch

On the phone, nothing else writes to the engine, so nothing would ever be refused. **Race a teammate** (Settings) makes `rival.ts` act in the middle of each write. `DeviceTransport.send` waits half the simulated latency, lets the rival act through the engine's ordinary routes as another session, then handles the request:

| Your write | The rival, first |
|---|---|
| Discard an item | An officer discards just enough of it that yours no longer fits |
| Give to treasury, cash out | Your "other device" cashes out just enough of your wallet |
| Pay a member | Your other device pays out just enough of the treasury |
| Depart | An officer takes the job down (`409 mission.bad-status`) |
| Report | An officer reports it first (`409 mission.bad-status`) |

The refusal is the engine enforcing its normal rules, so the tests and the UI see the same codes the Spring API would return.

## Animation

Reanimated 4 and Gesture Handler 3 (hook API: `usePanGesture`, callbacks marked `"worklet"`, `scheduleOnRN` to get back to JS).

- `ui/PokeCounter.tsx`: an odometer whose wheels are keyed by place value, with a floating delta and a tinted pulse. A value of `undefined` means "loading", so the first real value doesn't animate as a gain.
- `ui/SwipeCard.tsx`: the job notice. Past the threshold or on a fling it flies off, runs the action and springs back with its new state. `shakeKey` shakes it when the server refuses.
- `ui/Expedition.tsx`: the departure scene. It plays at the moment of the optimistic update. If the departure is refused, `recalled` turns the party around.

## Building

| What | Command |
|---|---|
| Dev server | `cd mobile && npx expo start` (Expo Go or a dev build; `w` for web) |
| Run on a device or emulator | `npx expo run:android` (needs the Android SDK and NDK) |
| Checks | `npm run typecheck`, `npm test` |
| Bundle only | `npx expo export --platform android` (compiles to Hermes bytecode; no SDK needed) |
| Release APK | Push a `mobile-v*` tag. `.github/workflows/mobile-release.yml` runs `expo prebuild` and `gradlew assembleRelease` and attaches the APK to a GitHub Release |

`android/` and `ios/` are generated by `expo prebuild` and are not committed. Configure native behavior in `app.json`. The release build is signed with the debug keystore, which is fine for sideloading but not for a store.

The README GIF (`docs/mobile.gif`) was recorded from the Expo web export at a phone-sized viewport.
