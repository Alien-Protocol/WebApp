"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { SolarOrbit } from "@/components/landing/SolarOrbit";
import { Landmark, Layers3, Wallet } from "lucide-react";
import { SpaceFx } from "@/components/app/Starfield";
import { SiteHeader } from "@/components/app/SiteHeader";
import { AssetIcon } from "@/components/app/AssetIcon";
import { Button } from "@/components/ui/button";
import { Footer } from "@/components/landing/Footer";
import type { AssetConfig } from "@/lib/protocol/types";

const features = [
  { title: "Deposit", description: "Add supported real-world assets to your collateral vault.", icon: Landmark },
  { title: "Borrow", description: "Access USDC against your collateral. Keep your position in view.", icon: Wallet },
  { title: "Lend", description: "Supply USDC and earn interest from the lending pool.", icon: Layers3 },
];
const questions = [
  ["What is Alien Protocol?", "A lending protocol for tokenized real-world assets on Stellar and Soroban."],
  ["How do I get started?", "Select Launch and connect your Stellar wallet. Deposit collateral to borrow, or supply USDC to lend."],
  ["What determines my borrowing limit?", "Your collateral value, asset parameters, and available pool liquidity."],
  ["What should I keep an eye on?", "Your health factor and outstanding debt. A position below the liquidation threshold can be liquidated."],
];

export default function Home() {
  const [assets, setAssets] = useState<AssetConfig[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/assets", { signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(data => { if (data?.assets && !controller.signal.aborted) setAssets(data.assets); })
      .catch(() => { /* The USDC and Stellar marks remain visible when discovery is unavailable. */ });
    return () => controller.abort();
  }, []);
  const displayAssets = assets.length ? assets : [
    { symbol: "USDC", name: "Lending currency", asset: undefined },
    { symbol: "XLM", name: "Stellar network", asset: undefined },
  ];

  return (
    <div className="app-root landing-root relative min-h-dvh text-white">
      <SpaceFx />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:bg-white focus:p-3 focus:text-black">Skip to content</a>
      <SiteHeader links={[]} action={<Button asChild size="sm" className="h-10 px-5"><Link href="/app">Launch</Link></Button>} />

      <main id="main" className="relative z-10 mx-auto max-w-[1440px] px-3 pt-[calc(5rem+env(safe-area-inset-top))] sm:px-6 sm:pt-28 lg:px-8">
        <section className="landing-hero grid items-center gap-4 py-10 sm:py-16 lg:min-h-[620px] lg:grid-cols-[1.1fr_1fr] lg:gap-12">
          <div className="landing-intro">
            <p className="font-raj mb-5 text-sm font-semibold uppercase tracking-[.22em] text-white/55">Built on Stellar · Powered by Soroban</p>
            <h1 className="font-orbitron text-[clamp(1.65rem,5.5vw,4.5rem)] font-semibold leading-[1.18] tracking-tight">Real assets.<br /><span className="text-white/55">On-chain credit.</span></h1>
            <p className="mt-6 max-w-md text-base leading-relaxed text-white/65 sm:text-lg">Deposit collateral. Borrow USDC.<br />Put your capital to work.</p>
            <a href="#protocol" className="mt-9 inline-block border-b border-white/30 pb-2 text-sm tracking-wide text-white/65 transition-colors hover:border-white hover:text-white">Explore the protocol</a>
          </div>
          <SolarOrbit />
        </section>

        <section id="assets" className="landing-section border-y border-white/20 py-7 sm:py-9">
          <div className="flex flex-col justify-between gap-7 lg:flex-row lg:items-center">
            <h2 className="font-orbitron shrink-0 text-sm uppercase tracking-[.16em] text-white/60">{assets.length ? "Protocol assets" : "Currency & network"}</h2>
            <ul className="flex flex-wrap gap-x-10 gap-y-6 sm:gap-x-14">
              {displayAssets.map(asset => <li key={asset.asset ?? asset.symbol} className="flex items-center gap-3" aria-label={asset.symbol}>
                <AssetIcon symbol={asset.symbol} asset={asset.asset} size={36} shape="bare" />

              </li>)}
            </ul>
          </div>
        </section>

        <section id="protocol" className="landing-section landing-reveal py-16 sm:py-24">
          <h2 className="font-orbitron mb-8 text-2xl sm:text-3xl">Your capital. Your choice.</h2>
          <div className="grid gap-4 md:grid-cols-3">
            {features.map(({ title, description, icon: Icon }) => <article key={title} className="glass-card landing-feature p-7 sm:p-8">
              <Icon className="mb-8 size-8 text-white/65" strokeWidth={1.25} aria-hidden />
              <h3 className="font-orbitron text-lg">{title}</h3>
              <p className="mt-4 max-w-xs text-base leading-relaxed text-white/60">{description}</p>
            </article>)}
          </div>
        </section>

        <section id="how-it-works" className="landing-section landing-reveal grid gap-10 border-t border-white/15 py-16 sm:py-24 lg:grid-cols-[.8fr_1.2fr] lg:gap-20">
          <div><p className="font-raj text-sm font-semibold uppercase tracking-[.2em] text-white/45">How it works</p><h2 className="font-orbitron mt-4 text-2xl leading-snug sm:text-3xl">A few steps.<br />A clearer position.</h2></div>
          <div className="divide-y divide-white/15">
            {[
              ["Connect", "Use your Stellar wallet."],
              ["Choose", "Deposit collateral or supply USDC."],
              ["Review & sign", "Confirm in your wallet. Track your position."],
            ].map(([title, description]) => <div key={title} className="flex flex-col gap-2 py-5 first:pt-0 sm:flex-row sm:items-baseline sm:gap-8"><h3 className="min-w-36 text-lg font-medium">{title}</h3><p className="text-base text-white/55">{description}</p></div>)}
          </div>
        </section>

        <section id="faq" className="landing-section landing-reveal grid gap-10 border-t border-white/15 py-16 sm:py-24 lg:grid-cols-[.8fr_1.2fr] lg:gap-20">
          <h2 className="font-orbitron text-2xl sm:text-3xl">Good to know.</h2>
          <div>{questions.map(([question, answer]) => <details key={question} className="group border-b border-white/20 py-5 first:pt-0">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-5 text-base font-medium [&::-webkit-details-marker]:hidden">{question}<span aria-hidden className="text-xl font-light transition-transform duration-500 group-open:rotate-45">+</span></summary>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-white/55">{answer}</p>
          </details>)}</div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
