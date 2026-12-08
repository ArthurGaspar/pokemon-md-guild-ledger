import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { UserView } from "../../../web/src/api/types";

export type Mode = "device" | "api";

export interface Settings {
  mode: Mode;
  apiUrl: string;
  latencyMs: number;
  race: boolean;
}

export interface SessionState extends Settings {
  token: string | null;
  user: UserView | null;
  teamId: number | null;
}

export const defaultSettings: Settings = { mode: "device", apiUrl: "http://10.0.2.2:8080", latencyMs: 700, race: false };

const initialState: SessionState = { ...defaultSettings, token: null, user: null, teamId: null };

export const session = createSlice({
  name: "session",
  initialState,
  reducers: {
    hydrated: (s, a: PayloadAction<Partial<SessionState>>) => ({ ...s, ...a.payload }),
    signedIn: (s, a: PayloadAction<{ token: string; user: UserView; teamId: number | null }>) => {
      s.token = a.payload.token;
      s.user = a.payload.user;
      s.teamId = a.payload.teamId;
    },
    signedOut: (s) => {
      s.token = null;
      s.user = null;
      s.teamId = null;
    },
    settingsChanged: (s, a: PayloadAction<Partial<Settings>>) => ({ ...s, ...a.payload }),
  },
});

export const { hydrated, signedIn, signedOut, settingsChanged } = session.actions;

export interface Notice { id: number; kind: "rollback" | "rival" | "done"; text: string; detail?: string }

let nextNotice = 1;

export const notices = createSlice({
  name: "notices",
  initialState: [] as Notice[],
  reducers: {
    pushed: {
      reducer: (s, a: PayloadAction<Notice>) => [...s.slice(-3), a.payload],
      prepare: (n: Omit<Notice, "id">) => ({ payload: { ...n, id: nextNotice++ } }),
    },
    dismissed: (s, a: PayloadAction<number>) => s.filter((n) => n.id !== a.payload),
  },
});

export const { pushed, dismissed } = notices.actions;
