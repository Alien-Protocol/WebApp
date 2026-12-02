import { expect, test } from "bun:test";
import { createHttpClient } from "../lib/protocol/http/adapter";

test("loads every database activity page and deduplicates transactions", async () => {
  const originalFetch = globalThis.fetch;
  const requested = [];
  globalThis.fetch = async url => {
    requested.push(url);
    return Response.json(url.includes("cursor=")
      ? { events: [{ id: "older", at: 1 }, { id: "newer", at: 2 }] }
      : { events: [{ id: "newer", at: 2 }], historyCursor: "next-page" });
  };
  try {
    const client = createHttpClient();
    client.setAccount("wallet");
    await client.loadAllActivity();
    expect(requested).toEqual(["/api/v1/activity?user=wallet", "/api/v1/activity?user=wallet&cursor=next-page"]);
    expect(client.getSnapshot().events.map(event => event.id)).toEqual(["newer", "older"]);
    expect(client.getSnapshot().historyCursor).toBeUndefined();
  } finally { globalThis.fetch = originalFetch; }
});
