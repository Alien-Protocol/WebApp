import { fetchCoingeckoLogos } from "@/lib/assets/coingecko";
import type { AssetLogoMap } from "@/lib/assets/ids";
import { NextResponse } from "next/server";

export const revalidate = 86_400;

function customLogos(): AssetLogoMap {
  try {
    const configured: unknown = JSON.parse(process.env.ASSET_LOGO_URLS || "{}");
    if (!configured || typeof configured !== "object" || Array.isArray(configured)) return {};
    return Object.fromEntries(Object.entries(configured).filter(([asset, image]) => {
      if (!/^C[A-Z2-7]{55}$/.test(asset) || typeof image !== "string") return false;
      try { return new URL(image).protocol === "https:"; } catch { return false; }
    }));
  } catch { return {}; }
}

export async function GET() {
  const logos = await fetchCoingeckoLogos().catch(() => ({}));
  return NextResponse.json({ logos: { ...logos, ...customLogos() } });
}
