// The engine was written for browsers. Two things it relies on are missing or partial in some React Native
// runtimes: structuredClone (used to snapshot state before a write, so a failed request rolls back) and a
// URLSearchParams whose get() works. Engine state is plain JSON, so a JSON round trip is an exact clone.

const g = globalThis as Record<string, unknown>;

if (typeof g.structuredClone !== "function") {
  g.structuredClone = (value: unknown) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
}

function searchParamsWork() {
  try {
    return new URLSearchParams("a=1&b=x%20y").get("b") === "x y";
  } catch {
    return false;
  }
}

if (!searchParamsWork()) {
  class SearchParams {
    private pairs: [string, string][] = [];

    constructor(init?: string | Record<string, string>) {
      if (typeof init === "string") {
        for (const part of init.replace(/^\?/, "").split("&")) {
          if (!part) continue;
          const [k, v = ""] = part.split("=");
          this.pairs.push([decode(k), decode(v)]);
        }
      } else if (init) {
        for (const [k, v] of Object.entries(init)) this.pairs.push([k, String(v)]);
      }
    }

    get(key: string) {
      return this.pairs.find(([k]) => k === key)?.[1] ?? null;
    }

    has(key: string) {
      return this.pairs.some(([k]) => k === key);
    }

    set(key: string, value: string) {
      this.pairs = this.pairs.filter(([k]) => k !== key);
      this.pairs.push([key, String(value)]);
    }

    append(key: string, value: string) {
      this.pairs.push([key, String(value)]);
    }

    toString() {
      return this.pairs.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join("&");
    }
  }
  g.URLSearchParams = SearchParams;
}

function decode(s: string) {
  return decodeURIComponent(s.replace(/\+/g, " "));
}

export {};
