import { COINGECKO_IDS, type AssetLogoMap } from "@/lib/assets/ids";

type MarketRow = {
  id: string;
  symbol: string;
  image?: string | null;
};

function coingeckoConfig() {
  const plan = process.env.COINGECKO_API_PLAN === "pro" ? "pro" : "demo";
  const apiKey = process.env.COINGECKO_API_KEY?.trim() ?? "";
  const apiBase =
    process.env.COINGECKO_API_BASE?.replace(/\/$/, "") ||
    (plan === "pro"
      ? "https://pro-api.coingecko.com/api/v3"
      : "https://api.coingecko.com/api/v3");
  const headerName =
    plan === "pro" ? "x-cg-pro-api-key" : "x-cg-demo-api-key";
  return { apiBase, apiKey, headerName };
}

function assetCoinIds(): Record<string, string> {
  try {
    const configured: unknown = JSON.parse(process.env.ASSET_COINGECKO_IDS || "{}");
    if (!configured || typeof configured !== "object" || Array.isArray(configured)) return {};
    return Object.fromEntries(Object.entries(configured).filter(([asset, id]) =>
      /^C[A-Z2-7]{55}$/.test(asset) && typeof id === "string" && /^[a-z0-9-]+$/.test(id)));
  } catch { return {}; }
}

/** One CoinGecko /coins/markets call → symbol → logo URL. */
export async function fetchCoingeckoLogos(): Promise<AssetLogoMap> {
  const { apiBase, apiKey, headerName } = coingeckoConfig();
  const assetIds = assetCoinIds();
  const allIds = [...new Set([...Object.values(COINGECKO_IDS), ...Object.values(assetIds)])];
  const url = `${apiBase}/coins/markets?vs_currency=usd&ids=${allIds.join(",")}&per_page=${allIds.length}`;
  const headers: Record<string, string> = { Accept: "application/json" };
  if (apiKey) headers[headerName] = apiKey;

  const res = await fetch(url, {
    headers,
    next: { revalidate: 86_400 },
  });
  if (!res.ok) {
    throw new Error(`CoinGecko ${res.status}`);
  }

  const rows = (await res.json()) as MarketRow[];
  const byId = new Map(rows.map((row) => [row.id, row.image ?? ""]));
  const logos: AssetLogoMap = {};
  for (const [symbol, id] of Object.entries(COINGECKO_IDS)) {
    const image = byId.get(id);
    if (image) logos[symbol] = image;
  }
  for (const [asset, id] of Object.entries(assetIds)) {
    const image = byId.get(id);
    if (image) logos[asset] = image;
  }
  return logos;
}
