/**
 * Client for foresttrip's NetFunnel waiting room (STCLab), used the way the
 * month view page uses it: take a ticket, wait for our turn when the server
 * says so, use the key once, then give the ticket back.
 *
 * It never fabricates keys or skips the wait. The protocol mirrors
 * /js/netfunnel.js on foresttrip.go.kr:
 *   5101 getTidChkEnter  -> "5002:200:key=…" (enter now) or "5002:201:key=…&nwait=N&ttl=S" (wait)
 *   5002 chkEnter        -> poll with the key after `ttl` seconds until 200
 *   5004 setComplete     -> release the ticket
 */

const NF_BASE = "https://nf.foresttrip.go.kr/ts.wseq";
const SERVICE_ID = "service_1";
const REFERER = "https://www.foresttrip.go.kr/";
const USER_AGENT = "Mozilla/5.0 (compatible; relax-forest-vacancy/0.1)";

const OP_GET_TICKET = 5101;
const OP_CHECK = 5002;
const OP_COMPLETE = 5004;

export const NF_SUCCESS = 200;
export const NF_CONTINUE = 201;
export const NF_BYPASS = 300;
export const NF_BLOCK = 301;
export const NF_IP_BLOCK = 302;

/** Longest we wait in line for one request before giving up. */
export const DEFAULT_MAX_WAIT_MS = 30_000;
/** The page clamps the server's suggested poll interval to 1–30 s (TS_MAX_TTL). */
const MIN_POLL_S = 1;
const MAX_POLL_S = 30;

export type NetFunnelReply = {
  code: number;
  key?: string;
  /** People ahead of us. */
  nwait?: number;
  /** Seconds the server asks us to wait before polling again. */
  ttl?: number;
  msg?: string;
};

export type NetFunnelOutcome =
  | { status: "enter"; key: string | null; waitedMs: number }
  | { status: "blocked"; code: number }
  | { status: "timeout"; nwait: number; waitedMs: number }
  | { status: "error"; code: number; message?: string };

type FetchLike = typeof fetch;

/**
 * Parses `NetFunnel.gControl.result='5002:201:key=…&nwait=12&ttl=3'`.
 * Returns null when the body does not carry a NetFunnel result.
 */
export function parseNetFunnelReply(body: string): NetFunnelReply | null {
  const result = body.match(/result\s*=\s*'([^']*)'/)?.[1];
  if (!result) return null;
  const [, codeText, ...rest] = result.split(":");
  const code = Number(codeText);
  if (!Number.isFinite(code)) return null;
  const params = new URLSearchParams(rest.join(":").replace(/"/g, ""));
  const number = (name: string) => {
    const value = params.get(name);
    return value === null || value === "" ? undefined : Number(value);
  };
  return {
    code,
    key: params.get("key") ?? undefined,
    nwait: number("nwait"),
    ttl: number("ttl"),
    msg: params.get("msg") ?? undefined,
  };
}

export class NetFunnelClient {
  /** NetFunnel routes a ticket to the node that issued it via cookies, so keep them per client. */
  private readonly cookies = new Map<string, string>();

  constructor(
    private readonly fetchImpl: FetchLike = fetch,
    private readonly sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
    private readonly now: () => number = Date.now,
  ) {}

  /** Takes a ticket for `actionId` and waits in line until it is our turn or `maxWaitMs` passes. */
  async enter(actionId: string, maxWaitMs = DEFAULT_MAX_WAIT_MS): Promise<NetFunnelOutcome> {
    const started = this.now();
    let reply = await this.call({ opcode: OP_GET_TICKET, sid: SERVICE_ID, aid: actionId });

    for (;;) {
      if (!reply) return { status: "error", code: 0, message: "unreadable NetFunnel reply" };
      const waitedMs = this.now() - started;

      if (reply.code === NF_SUCCESS) return { status: "enter", key: reply.key ?? null, waitedMs };
      if (reply.code === NF_BYPASS) return { status: "enter", key: null, waitedMs };
      if (reply.code === NF_BLOCK || reply.code === NF_IP_BLOCK) return { status: "blocked", code: reply.code };
      if (reply.code !== NF_CONTINUE || !reply.key) return { status: "error", code: reply.code, message: reply.msg };

      // Our turn has not come yet: wait as long as the server asks, then check again with the same key.
      const pollS = Math.min(MAX_POLL_S, Math.max(MIN_POLL_S, reply.ttl ?? MIN_POLL_S));
      if (waitedMs + pollS * 1000 > maxWaitMs) {
        await this.release(reply.key);
        return { status: "timeout", nwait: reply.nwait ?? 0, waitedMs };
      }
      await this.sleep(pollS * 1000);
      reply = await this.call({ opcode: OP_CHECK, key: reply.key, ttl: String(pollS), sid: SERVICE_ID, aid: actionId });
    }
  }

  /** Gives the ticket back. Best effort: an unreleased ticket expires on its own. */
  async release(key: string | null): Promise<void> {
    if (!key) return;
    try {
      await this.call({ opcode: OP_COMPLETE, key });
    } catch {
      // ignore
    }
  }

  private async call(params: Record<string, string | number>): Promise<NetFunnelReply | null> {
    const opcode = params.opcode;
    // Same parameter order as netfunnel.js; the trailing timestamp defeats caches.
    const query = [
      `opcode=${opcode}`,
      ...(params.key ? [`key=${params.key}`] : []),
      "nfid=0",
      `prefix=NetFunnel.gRtype=${opcode};`,
      ...(params.ttl ? [`ttl=${params.ttl}`] : []),
      ...(params.sid ? [`sid=${params.sid}`, `aid=${params.aid}`] : []),
      "js=yes",
      String(this.now()),
    ].join("&");

    const headers = new Headers({ "User-Agent": USER_AGENT, Referer: REFERER });
    if (this.cookies.size) headers.set("Cookie", [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; "));
    const response = await this.fetchImpl(`${NF_BASE}?${query}`, { headers, cache: "no-store" });
    for (const header of response.headers.getSetCookie?.() ?? []) {
      const [pair] = header.split(";");
      const eq = pair.indexOf("=");
      if (eq > 0) this.cookies.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
    }
    return parseNetFunnelReply(await response.text());
  }
}
