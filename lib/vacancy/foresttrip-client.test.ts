import { describe, expect, it } from "vitest";

import { ForesttripClient, VacancyError } from "./foresttrip-client";
import type { NetFunnelClient, NetFunnelOutcome } from "./netfunnel";

const CSRF_PAGE = `<html><input type="hidden" name="_csrf" value="tok"/><a>로그아웃</a></html>`;

/** Fake foresttrip: login pages, then the two JSON endpoints. Records JSON bodies by path. */
function fakeForesttrip() {
  const bodies: Record<string, unknown[]> = {};
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    const path = new URL(url).pathname;
    if (path === "/com/login") return new Response("", { status: 302, headers: { location: "/main.do" } });
    if (path === "/rep/or/sssn/selectRsrvtGoodsListForMonthRsrvt.do") {
      (bodies[path] ??= []).push(JSON.parse(String(init?.body)));
      return Response.json({ rsrvtGoodsList: [{ goodsId: "G1", goodsNm: "고라니", goodsClsscNm: "숲속의집" }] });
    }
    if (path === "/rep/or/selectRsrvtAvailInfoListForMonthRsrvt.do") {
      (bodies[path] ??= []).push(JSON.parse(String(init?.body)));
      return Response.json([]);
    }
    return new Response(CSRF_PAGE);
  }) as unknown as typeof fetch;
  return { bodies, fetchImpl };
}

function fakeNetFunnel(outcome: NetFunnelOutcome) {
  const released: Array<string | null> = [];
  const entered: string[] = [];
  const client = {
    enter: async (actionId: string) => {
      entered.push(actionId);
      return outcome;
    },
    release: async (key: string | null) => {
      released.push(key);
    },
  } as unknown as NetFunnelClient;
  return { client, released, entered };
}

describe("ForesttripClient room list through NetFunnel", () => {
  it("waits for a ticket, sends its key with the room-list request and releases it", async () => {
    const site = fakeForesttrip();
    const nf = fakeNetFunnel({ status: "enter", key: "KEY1", waitedMs: 0 });
    const client = new ForesttripClient({ id: "u", password: "p" }, site.fetchImpl, nf.client);

    const month = await client.fetchMonth("0111", "01", "202612");

    expect(month.rooms.map((r) => r.goodsId)).toEqual(["G1"]);
    expect(nf.entered).toEqual(["action8"]);
    expect(site.bodies["/rep/or/sssn/selectRsrvtGoodsListForMonthRsrvt.do"]).toEqual([
      { insttId: "0111", upperGoodsClsscCd: "01", srchDate: "202612", inqurSctin: "01", lastDay: "20261231", netfunnelKey: "KEY1" },
    ]);
    expect(nf.released).toEqual(["KEY1"]);
  });

  it("turns a wait that runs out into queue_timeout without calling foresttrip", async () => {
    const site = fakeForesttrip();
    const nf = fakeNetFunnel({ status: "timeout", nwait: 300, waitedMs: 30_000 });
    const client = new ForesttripClient({ id: "u", password: "p" }, site.fetchImpl, nf.client);

    const error = await client.fetchMonth("0111", "01", "202612").catch((e: unknown) => e);

    expect(error).toBeInstanceOf(VacancyError);
    expect((error as VacancyError).reason).toBe("queue_timeout");
    expect(site.bodies["/rep/or/sssn/selectRsrvtGoodsListForMonthRsrvt.do"]).toBeUndefined();
  });
});
