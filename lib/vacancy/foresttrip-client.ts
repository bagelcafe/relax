import { lastDayOfMonth, toCompact } from "@/lib/dates";

import { NetFunnelClient } from "./netfunnel";
import type { ForesttripAvailRow } from "./status";
import type { VacancyFailureReason } from "./types";

const BASE = "https://www.foresttrip.go.kr";
const MONTH_PAGE = "/rep/or/sssn/monthRsrvtStatus.do?hmpgId=FRIP&menuId=001004";
const SESSION_TTL_MS = 20 * 60 * 1000;
const LOGIN_WINDOW_MS = 10 * 60 * 1000;
const MAX_LOGINS_PER_WINDOW = 3;
/** foresttrip's own page requests availability five rooms at a time. */
const ROOMS_PER_REQUEST = 5;
const USER_AGENT = "Mozilla/5.0 (compatible; relax-forest-vacancy/0.1)";
/** NetFunnel action the month view page uses before its room-list request. */
const ROOM_LIST_ACTION = "action8";
const MAX_QUEUE_WAIT_MS = 30_000;
/** Time kept after the NetFunnel wait for the room-list and availability requests themselves. */
const QUEUE_DEADLINE_MARGIN_MS = 5_000;

export class VacancyError extends Error {
  constructor(
    readonly reason: VacancyFailureReason,
    message?: string,
  ) {
    super(message ?? reason);
    this.name = "VacancyError";
  }
}

export type ForesttripRoom = {
  goodsId: string;
  goodsNm: string;
  goodsClsscNm: string;
  mnmmAccptCnt?: string | null;
  insttArea?: string | null;
};

export type MonthAvailability = {
  rooms: ForesttripRoom[];
  rows: ForesttripAvailRow[];
};

export type NightPrice = { date: string; price: number };

/** `deadline` (epoch ms): give up waiting in the NetFunnel line before this time. */
export type FetchOptions = { deadline?: number };

/** Anything that can return one forest-month of availability. Lets tests and the service swap sources. */
export interface AvailabilitySource {
  fetchMonth(forestId: string, categoryCode: "01" | "02", yyyymm: string, options?: FetchOptions): Promise<MonthAvailability>;
  /** Nightly prices for one room from `start` (YYYY-MM-DD) for `nights` nights. Optional for sources without prices. */
  fetchPrices?(forestId: string, goodsId: string, start: string, nights: number): Promise<NightPrice[]>;
}

type Session = { cookies: Map<string, string>; csrf: string; expiresAt: number };

type FetchLike = typeof fetch;

/**
 * Server-side client for foresttrip.go.kr's month view (월별현황조회).
 *
 * Logs in with the service account from FORESTTRIP_ID / FORESTTRIP_PASSWORD and
 * replays the same JSON requests the month view page makes. The room-list
 * request goes through foresttrip's NetFunnel waiting room exactly like the
 * page: take a ticket for "action8", wait for our turn, send the key, release
 * the ticket. Tickets are taken one at a time per instance.
 */
export class ForesttripClient implements AvailabilitySource {
  private session: Session | null = null;
  private loginAttempts: number[] = [];
  private loginInFlight: Promise<Session> | null = null;
  /** Serializes waiting-room tickets: one in hand at a time. */
  private ticketQueue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly credentials: { id: string; password: string },
    private readonly fetchImpl: FetchLike = fetch,
    private readonly netFunnel: NetFunnelClient = new NetFunnelClient(fetchImpl),
  ) {}

  async fetchMonth(
    forestId: string,
    categoryCode: "01" | "02",
    yyyymm: string,
    options: FetchOptions = {},
  ): Promise<MonthAvailability> {
    const session = await this.getSession();
    const base = { insttId: forestId, upperGoodsClsscCd: categoryCode, srchDate: yyyymm, inqurSctin: "01" };
    const lastDay = toCompact(lastDayOfMonth(yyyymm));

    const goodsResponse = await this.withTicket(ROOM_LIST_ACTION, options.deadline, (netfunnelKey) =>
      this.postJson(session, "/rep/or/sssn/selectRsrvtGoodsListForMonthRsrvt.do", {
        ...base,
        lastDay,
        ...(netfunnelKey ? { netfunnelKey } : {}),
      }),
    );
    if (isRecord(goodsResponse) && goodsResponse.netfunnelRslt === "N") {
      throw new VacancyError("netfunnel_required", "foresttrip rejected the room list despite a NetFunnel key");
    }
    const rooms = extractRooms(goodsResponse);
    if (rooms.length === 0) return { rooms, rows: [] };

    const rows: ForesttripAvailRow[] = [];
    for (let i = 0; i < rooms.length; i += ROOMS_PER_REQUEST) {
      const goodsIdList = rooms.slice(i, i + ROOMS_PER_REQUEST).map((room) => room.goodsId);
      const chunk = await this.postJson(session, "/rep/or/selectRsrvtAvailInfoListForMonthRsrvt.do", {
        ...base,
        lastDay,
        goodsIdList,
      });
      if (!Array.isArray(chunk)) throw new VacancyError("upstream_error", "unexpected availability payload");
      rows.push(...(chunk as ForesttripAvailRow[]));
    }
    return { rooms, rows };
  }

  /** The room detail the month view opens when a date cell is clicked: nightly prices with season and weekday type. */
  async fetchPrices(forestId: string, goodsId: string, start: string, nights: number): Promise<NightPrice[]> {
    const session = await this.getSession();
    const data = await this.postJson(session, "/rep/or/innerFcfsRsrvtPssblGoodsDtl.do", {
      srchInsttId: forestId,
      srchGoodsId: goodsId,
      srchRsrvtBgDt: toCompact(start),
      srchSthngCnt: String(nights),
    });
    return extractNightPrices(data);
  }

  /** Waits in the NetFunnel line, runs `request` with the key, and always gives the ticket back. */
  private withTicket<T>(actionId: string, deadline: number | undefined, request: (key: string | null) => Promise<T>): Promise<T> {
    const run = async () => {
      // Wait at most 30 s, and stop early enough to answer before the request's deadline.
      const maxWaitMs = Math.min(MAX_QUEUE_WAIT_MS, deadline === undefined ? Infinity : deadline - Date.now() - QUEUE_DEADLINE_MARGIN_MS);
      if (maxWaitMs <= 0) throw new VacancyError("time_budget", "no time left to wait in the NetFunnel line");
      const outcome = await this.netFunnel.enter(actionId, maxWaitMs);
      if (outcome.status === "timeout") {
        // A wait cut short by the deadline is this request running out of time, not a full 30 s wait.
        const reason = maxWaitMs < MAX_QUEUE_WAIT_MS ? "time_budget" : "queue_timeout";
        throw new VacancyError(reason, `still ${outcome.nwait} ahead after ${outcome.waitedMs} ms`);
      }
      if (outcome.status === "blocked") throw new VacancyError("queue_blocked", `NetFunnel code ${outcome.code}`);
      if (outcome.status === "error") {
        throw new VacancyError("upstream_error", `NetFunnel code ${outcome.code} ${outcome.message ?? ""}`.trim());
      }
      try {
        return await request(outcome.key);
      } finally {
        await this.netFunnel.release(outcome.key);
      }
    };
    const result = this.ticketQueue.then(run, run);
    this.ticketQueue = result.catch(() => undefined);
    return result;
  }

  private async getSession(): Promise<Session> {
    if (this.session && this.session.expiresAt > Date.now()) return this.session;
    this.loginInFlight ??= this.login().finally(() => {
      this.loginInFlight = null;
    });
    this.session = await this.loginInFlight;
    return this.session;
  }

  private async login(): Promise<Session> {
    const now = Date.now();
    this.loginAttempts = this.loginAttempts.filter((t) => now - t < LOGIN_WINDOW_MS);
    if (this.loginAttempts.length >= MAX_LOGINS_PER_WINDOW) {
      // Protect the account from lockout when credentials are wrong.
      throw new VacancyError("login_failed", "too many login attempts; waiting before retrying");
    }
    this.loginAttempts.push(now);

    const cookies = new Map<string, string>();
    const loginPage = await this.request(cookies, "/com/login.do?hmpgId=FRIP");
    const loginCsrf = findCsrf(await loginPage.text());
    if (!loginCsrf) throw new VacancyError("login_failed", "login form token not found");

    const form = new URLSearchParams({
      _csrf: loginCsrf,
      loginId: this.credentials.id,
      loginPwd: this.credentials.password,
      targetUrl: MONTH_PAGE,
    });
    await this.request(cookies, "/com/login", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form,
    });

    const monthPage = await this.request(cookies, MONTH_PAGE);
    if (monthPage.status === 401) throw new VacancyError("login_failed", "month view still requires login");
    const monthHtml = await monthPage.text();
    // A failed login lands on a page that still carries the login form instead of a logout link.
    if (/name=["']loginPwd["']/.test(monthHtml) && !/로그아웃/.test(monthHtml)) {
      throw new VacancyError("login_failed", "login form still shown after login");
    }
    const csrf = findCsrf(monthHtml);
    if (!csrf) throw new VacancyError("login_failed", "session token not found after login");

    return { cookies, csrf, expiresAt: Date.now() + SESSION_TTL_MS };
  }

  private async postJson(session: Session, path: string, body: unknown): Promise<unknown> {
    const response = await this.request(session.cookies, path, {
      method: "POST",
      headers: {
        "Content-Type": "application/json; charset=UTF-8",
        Accept: "application/json",
        "X-CSRF-TOKEN": session.csrf,
        "X-Requested-With": "XMLHttpRequest",
        "X-Ajax-call": "true",
      },
      body: JSON.stringify(body),
    });
    if (response.status === 401 || response.status === 403) {
      this.session = null;
      throw new VacancyError("login_failed", `foresttrip answered ${response.status}`);
    }
    if (!response.ok) throw new VacancyError("upstream_error", `foresttrip answered ${response.status}`);
    try {
      return await response.json();
    } catch {
      throw new VacancyError("upstream_error", "foresttrip returned a non-JSON response");
    }
  }

  private async request(cookies: Map<string, string>, path: string, init: RequestInit = {}): Promise<Response> {
    const headers = new Headers(init.headers);
    headers.set("User-Agent", USER_AGENT);
    headers.set("Referer", BASE + MONTH_PAGE);
    if (cookies.size > 0) {
      headers.set("Cookie", [...cookies].map(([k, v]) => `${k}=${v}`).join("; "));
    }
    let response: Response;
    try {
      response = await this.fetchImpl(BASE + path, { ...init, headers, redirect: "manual", cache: "no-store" });
    } catch (error) {
      throw new VacancyError("upstream_error", error instanceof Error ? error.message : "network error");
    }
    storeCookies(cookies, response);

    // Follow same-site redirects manually so cookies set along the way are kept.
    const location = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && location) {
      const next = new URL(location, BASE);
      if (next.origin === BASE) return this.request(cookies, next.pathname + next.search);
    }
    return response;
  }
}

function storeCookies(cookies: Map<string, string>, response: Response) {
  for (const header of response.headers.getSetCookie?.() ?? []) {
    const [pair] = header.split(";");
    const eq = pair.indexOf("=");
    if (eq > 0) cookies.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
  }
}

export function findCsrf(html: string): string | null {
  return (
    html.match(/name=["']_csrf["'][^>]*value=["']([^"']+)["']/)?.[1] ??
    html.match(/value=["']([^"']+)["'][^>]*name=["']_csrf["']/)?.[1] ??
    html.match(/["']X-CSRF-TOKEN["']\s*:\s*["']([^"']+)["']/)?.[1] ??
    null
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isRoom(value: unknown): value is ForesttripRoom {
  return isRecord(value) && typeof value.goodsId === "string";
}

/** `listGoodsUnprc: [{ rsrvtDate: "20261213", goodsUnprc: 58000, ... }]` -> `[{ date: "2026-12-13", price: 58000 }]` */
export function extractNightPrices(payload: unknown): NightPrice[] {
  const list = isRecord(payload) && Array.isArray(payload.listGoodsUnprc) ? payload.listGoodsUnprc : [];
  return list.flatMap((item) => {
    if (!isRecord(item) || typeof item.rsrvtDate !== "string") return [];
    const price = Number(item.goodsUnprc);
    if (!Number.isFinite(price) || price <= 0 || !/^\d{8}$/.test(item.rsrvtDate)) return [];
    const d = item.rsrvtDate;
    return [{ date: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`, price }];
  });
}

/** The room list comes back either as a bare array or wrapped in an object. */
export function extractRooms(payload: unknown): ForesttripRoom[] {
  if (Array.isArray(payload)) return payload.filter(isRoom);
  if (isRecord(payload)) {
    for (const value of Object.values(payload)) {
      if (Array.isArray(value) && value.some(isRoom)) return value.filter(isRoom);
    }
  }
  return [];
}
