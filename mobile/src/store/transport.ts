import { Engine, type State } from "../../../web/src/engine/engine";
import { rivalMove } from "./rival";

export interface Raw { status: number; body: any }

export interface Transport {
  readonly mode: "device" | "api";
  send(method: string, path: string, body: unknown, token: string | null): Promise<Raw>;
}

/** The Spring API over HTTP. Status 0 stands for "never reached the server". */
export class HttpTransport implements Transport {
  readonly mode = "api" as const;
  constructor(readonly base: string) {}

  async send(method: string, path: string, body: unknown, token: string | null): Promise<Raw> {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (token) headers.Authorization = `Bearer ${token}`;
    let res: globalThis.Response;
    try {
      res = await fetch(this.base.replace(/\/$/, "") + path, {
        method, headers, body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      return { status: 0, body: { code: "network", detail: `Can't reach the API at ${this.base}` } };
    }
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
  }
}

export interface DeviceOptions {
  /** Simulated round trip. The engine answers instantly, which would hide every optimistic update. */
  latencyMs: () => number;
  /** When true, a teammate gets to the same Poké or items while a write is in flight. */
  race: () => boolean;
  onRival?: (note: string) => void;
  persist?: (state: State) => void;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Runs the web client's engine on the device, so the app works with no server. The request is split around the
 * simulated latency the way a real one is: it "leaves", the rival (if racing) acts on the server side, then the
 * engine handles it and the answer "comes back". That ordering is what makes the rival's move a real conflict
 * that the engine refuses, rather than a scripted error.
 */
export class DeviceTransport implements Transport {
  readonly mode = "device" as const;
  constructor(readonly engine: Engine, private opts: DeviceOptions) {}

  async send(method: string, path: string, body: unknown, token: string | null): Promise<Raw> {
    const latency = Math.max(0, this.opts.latencyMs());
    const write = method !== "GET";
    await sleep(write ? latency / 2 : latency / 4);
    if (write && this.opts.race()) {
      const note = rivalMove(this.engine, method, path, body, token);
      if (note) this.opts.onRival?.(note);
    }
    const res = this.engine.handle(method, path, body, token);
    if (write) this.opts.persist?.(this.engine.state);
    await sleep(write ? latency / 2 : latency / 4);
    return res;
  }

  signInAs(username: string) {
    const res = this.engine.impersonate(username);
    this.opts.persist?.(this.engine.state);
    return res;
  }
}
