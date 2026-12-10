import { describe, expect, it } from "vitest";

import { NetFunnelClient, parseNetFunnelReply } from "./netfunnel";

const reply = (result: string) => `NetFunnel.gRtype=5101;NetFunnel.gControl.result='${result}'; NetFunnel.gControl._showResult();`;

/** Fake NetFunnel server: answers each call with the next scripted reply and records the URLs. */
function fakeServer(replies: string[]) {
  const urls: string[] = [];
  const fetchImpl = (async (url: string) => {
    urls.push(String(url));
    return new Response(reply(replies.shift() ?? "5004:200:msg=\"Success\""));
  }) as unknown as typeof fetch;
  return { urls, fetchImpl };
}

function fakeClock() {
  let t = 1_000_000;
  const slept: number[] = [];
  return {
    slept,
    now: () => t,
    sleep: async (ms: number) => {
      slept.push(ms);
      t += ms;
    },
  };
}

describe("parseNetFunnelReply", () => {
  it("reads code, key, queue length and poll interval", () => {
    expect(parseNetFunnelReply(reply("5002:201:key=ABC123&nwait=12&nnext=0&tps=0.5&ttl=3&ip=nf.foresttrip.go.kr&port=443"))).toEqual({
      code: 201,
      key: "ABC123",
      nwait: 12,
      ttl: 3,
      msg: undefined,
    });
    expect(parseNetFunnelReply(reply('5004:503:msg="Wrong Server ID"'))).toMatchObject({ code: 503, msg: "Wrong Server ID" });
    expect(parseNetFunnelReply("<html>maintenance</html>")).toBeNull();
  });
});

describe("NetFunnelClient.enter", () => {
  it("enters at once when the line is empty", async () => {
    const server = fakeServer(["5002:200:key=K1&nwait=0&ttl=0"]);
    const clock = fakeClock();
    const outcome = await new NetFunnelClient(server.fetchImpl, clock.sleep, clock.now).enter("action8");

    expect(outcome).toEqual({ status: "enter", key: "K1", waitedMs: 0 });
    expect(server.urls[0]).toContain("opcode=5101&nfid=0&prefix=NetFunnel.gRtype=5101;&sid=service_1&aid=action8&js=yes");
    expect(clock.slept).toEqual([]);
  });

  it("waits as long as the server asks, then polls with the same key until its turn", async () => {
    const server = fakeServer(["5002:201:key=K1&nwait=40&ttl=2", "5002:201:key=K1&nwait=5&ttl=1", "5002:200:key=K1&nwait=0"]);
    const clock = fakeClock();
    const outcome = await new NetFunnelClient(server.fetchImpl, clock.sleep, clock.now).enter("action8");

    expect(outcome).toEqual({ status: "enter", key: "K1", waitedMs: 3000 });
    expect(clock.slept).toEqual([2000, 1000]);
    expect(server.urls[1]).toContain("opcode=5002&key=K1&nfid=0&prefix=NetFunnel.gRtype=5002;&ttl=2&sid=service_1&aid=action8");
  });

  it("gives up and releases the ticket when the wait would exceed the limit", async () => {
    const server = fakeServer(["5002:201:key=K1&nwait=900&ttl=10", "5002:201:key=K1&nwait=800&ttl=10"]);
    const clock = fakeClock();
    const outcome = await new NetFunnelClient(server.fetchImpl, clock.sleep, clock.now).enter("action8", 15_000);

    expect(outcome).toEqual({ status: "timeout", nwait: 800, waitedMs: 10_000 });
    expect(server.urls.at(-1)).toContain("opcode=5004&key=K1");
  });

  it("reports a block without retrying", async () => {
    const server = fakeServer(["5002:301:"]);
    const clock = fakeClock();
    expect(await new NetFunnelClient(server.fetchImpl, clock.sleep, clock.now).enter("action8")).toEqual({ status: "blocked", code: 301 });
    expect(server.urls).toHaveLength(1);
  });
});
