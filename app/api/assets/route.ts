import { protocol } from "@/lib/stellar/server/protocol";
import { loadSnapshot } from "@/lib/stellar/server/snapshot";
import { storage } from "@/lib/db/storage";

export async function GET() {
  try {
    const deployment = protocol(process.env);
    const saved = await storage(deployment)?.assets().catch(() => []);
    const assets = saved?.length ? saved : (await loadSnapshot(deployment, null)).assets;
    return Response.json({ assets: assets.filter(asset => asset.supported || asset.symbol === "USDC") },
      { headers: { "Cache-Control": "public, max-age=60, stale-while-revalidate=300" } });
  } catch {
    return Response.json({ assets: [] }, { status: 503 });
  }
}
