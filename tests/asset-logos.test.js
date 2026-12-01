import { afterEach, expect, spyOn, test } from "bun:test";
import { StrKey } from "@stellar/stellar-sdk";
import { fetchCoingeckoLogos } from "../lib/assets/coingecko";

const previous = process.env.ASSET_COINGECKO_IDS;

afterEach(() => {
  if (previous === undefined) delete process.env.ASSET_COINGECKO_IDS;
  else process.env.ASSET_COINGECKO_IDS = previous;
});

test("RWA logos are keyed by contract ID, even when symbols repeat", async () => {
  const first = StrKey.encodeContract(Buffer.alloc(32, 1));
  const second = StrKey.encodeContract(Buffer.alloc(32, 2));
  process.env.ASSET_COINGECKO_IDS = JSON.stringify({ [first]: "cetes" });
  const request = spyOn(globalThis, "fetch").mockResolvedValue({
    ok: true,
    json: async () => [{ id: "cetes", symbol: "cetes", image: "https://assets.coingecko.com/cetes.png" }],
  });
  try {
    const logos = await fetchCoingeckoLogos();
    expect(logos[first]).toBe("https://assets.coingecko.com/cetes.png");
    expect(logos[second]).toBeUndefined();
    expect(logos.CETES).toBeUndefined();
    expect(request.mock.calls[0][0]).toContain("cetes");
  } finally {
    request.mockRestore();
  }
});
