import { createApi, type BaseQueryFn } from "@reduxjs/toolkit/query/react";
import type {
  AuthResponse, ItemStack, LedgerEntry, Me, MemberView, Mission, Page, Recruit, StorageView, TeamDetail, TeamEvent,
} from "../../../web/src/api/types";
import { pushed, signedOut, type SessionState } from "./session";
import * as recipe from "./optimistic";
import type { Transport } from "./transport";

/** A refused request, from the problem detail's stable `code`. Status 0 means the server was never reached. */
export interface ApiFailure { status: number; code: string; detail: string }

export interface Extra { transport: { current: Transport } }

interface Req { method?: string; path: string; body?: unknown }

const baseQuery: BaseQueryFn<Req, unknown, ApiFailure> = async (req, api) => {
  const { transport } = api.extra as Extra;
  const token = (api.getState() as { session: SessionState }).session.token;
  const res = await transport.current.send(req.method ?? "GET", req.path, req.body, token);
  if (res.status === 401 && token) api.dispatch(signedOut());
  if (res.status === 0 || res.status >= 400) {
    return { error: { status: res.status, code: res.body?.code ?? "error", detail: res.body?.detail ?? `Request failed (${res.status})` } };
  }
  return { data: res.body };
};

const T = (teamId: number) => `/api/teams/${teamId}`;

export const baseApi = createApi({
  reducerPath: "api",
  baseQuery,
  tagTypes: ["Me", "Team", "Members", "Missions", "Recruits", "Storage", "Ledger", "Events"],
  endpoints: (b) => ({
    login: b.mutation<AuthResponse, { username: string; password: string }>({
      query: (body) => ({ method: "POST", path: "/api/auth/login", body }),
    }),
    me: b.query<Me, void>({ query: () => ({ path: "/api/me" }), providesTags: ["Me"] }),
    team: b.query<TeamDetail, number>({ query: (t) => ({ path: T(t) }), providesTags: ["Team"] }),
    members: b.query<MemberView[], number>({ query: (t) => ({ path: `${T(t)}/members` }), providesTags: ["Members"] }),
    missions: b.query<Mission[], number>({ query: (t) => ({ path: `${T(t)}/missions` }), providesTags: ["Missions"] }),
    recruits: b.query<Recruit[], number>({ query: (t) => ({ path: `${T(t)}/recruits` }), providesTags: ["Recruits"] }),
    storage: b.query<StorageView, number>({ query: (t) => ({ path: `${T(t)}/storage` }), providesTags: ["Storage"] }),
    events: b.query<TeamEvent[], number>({ query: (t) => ({ path: `${T(t)}/events?limit=30` }), providesTags: ["Events"] }),
    ledger: b.query<Page<LedgerEntry>, number>({ query: (t) => ({ path: `${T(t)}/ledger?size=60` }), providesTags: ["Ledger"] }),
  }),
});

type Draft<K extends "team" | "members" | "missions" | "recruits" | "storage"> =
  K extends "team" ? TeamDetail : K extends "members" ? MemberView[] : K extends "missions" ? Mission[] : K extends "recruits" ? Recruit[] : StorageView;

/** Patches cached views for one team; every patch is remembered so a refusal can undo all of them. */
interface Patcher {
  <K extends "team" | "members" | "missions" | "recruits" | "storage">(view: K, fn: (draft: Draft<K>) => void): void;
}

interface Lifecycle { dispatch: (action: any) => any; queryFulfilled: Promise<unknown> }

/**
 * Wraps a recipe as an onQueryStarted handler: apply it to the cache now, and if the server refuses (a 409 state
 * conflict, a 422 like insufficient funds, a 403, or no answer at all), undo every patch in reverse order. Every
 * write also invalidates the views it touches whatever the outcome, so after a rollback the screen refetches and
 * shows what actually happened on the server, including the conflicting change that caused the refusal.
 */
function optimistic<A extends { teamId: number }>(what: (arg: A) => string, apply: (arg: A, patch: Patcher) => void) {
  return async (arg: A, { dispatch, queryFulfilled }: Lifecycle) => {
    const undo: (() => void)[] = [];
    const patch: Patcher = (view, fn) => {
      // The view name picks the cached endpoint; every one of them is keyed by team id.
      const result = dispatch(baseApi.util.updateQueryData(view as "storage", arg.teamId, fn as (d: StorageView) => void));
      undo.push(result.undo);
    };
    apply(arg, patch);
    try {
      await queryFulfilled;
    } catch (e) {
      for (const u of undo.reverse()) u();
      const err = (e as { error?: ApiFailure }).error;
      dispatch(pushed({
        kind: "rollback",
        text: `${what(arg)}: refused, rolled back`,
        detail: err ? `${err.status || "offline"} ${err.code} · ${err.detail}` : undefined,
      }));
    }
  };
}

const VALUE_TAGS = ["Storage", "Team", "Members", "Ledger", "Events"] as const;
const MISSION_TAGS = ["Missions", "Recruits", ...VALUE_TAGS] as const;

type ItemMove = { teamId: number; itemCode: string; quantity: number; memo?: string | null };
type PokeMove = { teamId: number; amount: number; me: number; memo?: string | null };
type MissionArg = { teamId: number; missionId: number };
type Report = MissionArg & { outcome: "COMPLETED" | "FAILED"; itemsUsed: ItemStack[]; note: string | null };

const now = () => new Date().toISOString();

export const api = baseApi.injectEndpoints({
  endpoints: (b) => ({
    depositItem: b.mutation<void, ItemMove>({
      query: ({ teamId, itemCode, quantity, memo }) => ({ method: "POST", path: `${T(teamId)}/storage/deposit`, body: { itemCode, quantity, memo: memo ?? null } }),
      onQueryStarted: optimistic((a) => `Storing ${a.quantity}`, (a, patch) => patch("storage", (s) => recipe.shelve(s, a.itemCode, a.quantity))),
      invalidatesTags: [...VALUE_TAGS],
    }),
    discardItem: b.mutation<void, ItemMove>({
      query: ({ teamId, itemCode, quantity, memo }) => ({ method: "POST", path: `${T(teamId)}/storage/discard`, body: { itemCode, quantity, memo: memo ?? null } }),
      onQueryStarted: optimistic((a) => `Discarding ${a.quantity}`, (a, patch) => patch("storage", (s) => recipe.shelve(s, a.itemCode, -a.quantity))),
      invalidatesTags: [...VALUE_TAGS],
    }),
    contribute: b.mutation<void, PokeMove>({
      query: ({ teamId, amount, memo }) => ({ method: "POST", path: `${T(teamId)}/treasury/contribute`, body: { amount, memo: memo ?? null } }),
      onQueryStarted: optimistic((a) => `Giving ${a.amount} P`, (a, patch) => {
        patch("storage", (s) => { s.myWallet -= a.amount; recipe.treasury(s, a.amount); });
        patch("team", (t) => recipe.treasury(t, a.amount));
        patch("members", (m) => recipe.wallet(m, a.me, -a.amount));
      }),
      invalidatesTags: [...VALUE_TAGS],
    }),
    cashOut: b.mutation<void, PokeMove>({
      query: ({ teamId, amount }) => ({ method: "POST", path: `${T(teamId)}/wallet/cash-out`, body: { amount } }),
      onQueryStarted: optimistic((a) => `Cashing out ${a.amount} P`, (a, patch) => {
        patch("storage", (s) => { s.myWallet -= a.amount; });
        patch("members", (m) => recipe.wallet(m, a.me, -a.amount));
      }),
      invalidatesTags: [...VALUE_TAGS],
    }),
    depositPoke: b.mutation<void, PokeMove>({
      query: ({ teamId, amount, memo }) => ({ method: "POST", path: `${T(teamId)}/treasury/deposit`, body: { amount, memo: memo ?? null } }),
      onQueryStarted: optimistic((a) => `Recording ${a.amount} P`, (a, patch) => {
        patch("storage", (s) => recipe.treasury(s, a.amount));
        patch("team", (t) => recipe.treasury(t, a.amount));
      }),
      invalidatesTags: [...VALUE_TAGS],
    }),
    payout: b.mutation<void, PokeMove & { membershipId: number }>({
      query: ({ teamId, membershipId, amount, memo }) => ({ method: "POST", path: `${T(teamId)}/treasury/payout`, body: { membershipId, amount, memo: memo ?? null } }),
      onQueryStarted: optimistic((a) => `Paying ${a.amount} P`, (a, patch) => {
        patch("storage", (s) => {
          recipe.treasury(s, -a.amount);
          if (a.membershipId === a.me) s.myWallet += a.amount;
        });
        patch("team", (t) => recipe.treasury(t, -a.amount));
        patch("members", (m) => recipe.wallet(m, a.membershipId, a.amount));
      }),
      invalidatesTags: [...VALUE_TAGS],
    }),

    plan: b.mutation<Mission, MissionArg & { leaderMembershipId: number; recruitIds: number[]; bag: ItemStack[] }>({
      query: ({ teamId, missionId, ...body }) => ({ method: "PUT", path: `${T(teamId)}/missions/${missionId}/plan`, body }),
      invalidatesTags: ["Missions", "Recruits", "Events"],
    }),
    depart: b.mutation<Mission, MissionArg>({
      query: ({ teamId, missionId }) => ({ method: "POST", path: `${T(teamId)}/missions/${missionId}/depart` }),
      onQueryStarted: optimistic(() => "Departure", (a, patch) => {
        // Copied out of the draft, which is revoked once the recipe returns.
        const left: { mission?: Pick<Mission, "id" | "title" | "bag">; party?: number[] } = {};
        patch("missions", (ms) => {
          const m = recipe.setStatus(ms, a.missionId, "DEPARTED", now());
          if (!m) return;
          left.mission = { id: m.id, title: m.title, bag: m.bag.map((x) => ({ ...x })) };
          left.party = m.party.map((p) => p.recruitId);
        });
        const { mission, party } = left;
        if (!mission || !party) return;
        patch("storage", (s) => recipe.depart(s, mission));
        patch("recruits", (rs) => recipe.partyStatus(rs, party, a.missionId));
      }),
      invalidatesTags: [...MISSION_TAGS],
    }),
    report: b.mutation<Mission, Report>({
      query: ({ teamId, missionId, outcome, itemsUsed, note }) => ({ method: "POST", path: `${T(teamId)}/missions/${missionId}/report`, body: { outcome, itemsUsed, note } }),
      onQueryStarted: optimistic((a) => (a.outcome === "COMPLETED" ? "Success report" : "Failure report"), (a, patch) => {
        let party: number[] = [];
        patch("missions", (ms) => {
          const m = recipe.setStatus(ms, a.missionId, a.outcome, now());
          if (m) party = m.party.map((p) => p.recruitId);
        });
        patch("storage", (s) => recipe.packBack(s, a.missionId, a.outcome, a.itemsUsed));
        patch("recruits", (rs) => recipe.partyStatus(rs, party, null));
      }),
      invalidatesTags: [...MISSION_TAGS],
    }),
    cancel: b.mutation<Mission, MissionArg>({
      query: ({ teamId, missionId }) => ({ method: "POST", path: `${T(teamId)}/missions/${missionId}/cancel` }),
      onQueryStarted: optimistic(() => "Taking the job down", (a, patch) => {
        patch("missions", (ms) => { recipe.setStatus(ms, a.missionId, "CANCELLED", now()); });
      }),
      invalidatesTags: ["Missions", "Recruits", "Events"],
    }),
  }),
});

export const {
  useLoginMutation, useMeQuery, useTeamQuery, useMembersQuery, useMissionsQuery, useRecruitsQuery, useStorageQuery,
  useEventsQuery, useLedgerQuery, useDepositItemMutation, useDiscardItemMutation, useContributeMutation,
  useCashOutMutation, useDepositPokeMutation, usePayoutMutation, usePlanMutation, useDepartMutation,
  useReportMutation, useCancelMutation,
} = api;
