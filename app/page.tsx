import Link from "next/link";
import Image from "next/image";
import { Landmark, Layers3, Wallet, ShieldCheck } from "lucide-react";
import { SpaceFx } from "@/components/app/Starfield";

const paths = [
  { title: "Deposit collateral", text: "Bring supported tokenized real-world assets into your vault. See your collateral value and borrowing power in one place.", href: "/app/vault", action: "Open your vault", icon: Landmark },
  { title: "Borrow USDC", text: "Access USDC against your deposited collateral. Review your borrowing limit and the impact on your position before you sign.", href: "/app/borrow", action: "Explore borrowing", icon: Wallet },
  { title: "Supply liquidity", text: "Supply USDC to the lending pool and earn interest from borrowers. Track your supply and available liquidity from the app.", href: "/app/lend", action: "Explore lending", icon: Layers3 },
];
const questions = [
  ["What is Alien Protocol?", "Alien Protocol is a lending application on Stellar and Soroban. It connects supported tokenized real-world collateral with USDC borrowing and lending."],
  ["What do I need to get started?", "Open the app and connect a supported Stellar wallet. To borrow, deposit a supported collateral asset. To lend, supply USDC. Available assets and balances appear in the app."],
  ["How much can I borrow?", "Your borrowing limit depends on your collateral, its price, asset parameters, and available pool liquidity. The app shows the current amount available before you submit a transaction."],
  ["Can I withdraw my assets?", "Collateral withdrawals must leave your position within the required collateral ratio. USDC withdrawals depend on your supplied balance and the liquidity available in the pool."],
  ["What should I monitor?", "Watch your health factor, collateral prices, and outstanding debt. A position that falls below the liquidation threshold can be liquidated. Review the current terms and transaction details in the app."],
];

export default function Home() {
  return (
    <div className="relative min-h-dvh bg-black text-white">
      <SpaceFx />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:bg-white focus:p-3 focus:text-black">Skip to content</a>
      <header className="relative z-10 border-b border-white/15 bg-black/75">
        <nav aria-label="Main navigation" className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-5 px-5 py-5 sm:px-8">
          <Link href="/" aria-label="Alien Protocol home" className="flex items-center gap-3">
            <Image src="/Alien-Protocol_2.png" width={40} height={40} alt="" className="mix-blend-screen" />
            <span className="font-orbitron text-sm font-semibold tracking-widest sm:text-base">ALIEN PROTOCOL</span>
          </Link>
          <div className="hidden items-center gap-7 text-sm text-white/65 md:flex">
            <a href="#protocol" className="hover:text-white">Protocol</a>
            <a href="#how-it-works" className="hover:text-white">How it works</a>
            <a href="#faq" className="hover:text-white">FAQ</a>
          </div>
          <Link href="/app" className="border border-white bg-white px-5 py-3 text-sm font-semibold text-black transition hover:bg-white/85">Launch app</Link>
        </nav>
      </header>

      <main id="main" className="relative z-10">
        <section className="mx-auto grid max-w-7xl items-center gap-4 px-5 pb-14 pt-16 sm:px-8 sm:pt-24 lg:grid-cols-[1.15fr_1fr] lg:pb-24">
          <div>
            <p className="mb-7 text-sm uppercase tracking-[.24em] text-white/55">Real-world assets. A new orbit.</p>
            <h1 className="font-orbitron max-w-3xl text-[clamp(2.4rem,5.4vw,4.6rem)] font-semibold leading-[1.13] tracking-tight">Your assets.<br />More possibilities.</h1>
            <p className="mt-7 max-w-lg text-lg leading-relaxed text-white/60">Put tokenized real-world assets to work. Deposit collateral, borrow USDC, or supply liquidity on Stellar.</p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link href="/app" className="bg-white px-7 py-4 font-semibold text-black transition hover:bg-white/85">Enter the app</Link>
              <a href="#how-it-works" className="border border-white/35 px-7 py-4 transition hover:border-white hover:bg-white/5">See how it works</a>
            </div>
            <div className="mt-10 flex flex-wrap gap-x-6 gap-y-2 text-sm text-white/45"><span>Built on Stellar</span><span>Powered by Soroban</span><span>USDC lending</span></div>
          </div>
          <div className="landing-orbit" role="img" aria-label="Real-world assets orbiting a central collateral vault, connecting to USDC liquidity">
            <div className="landing-planet"><Image src="/Alien-Protocol_2.png" width={240} height={240} alt="" priority /></div>
            <span className="landing-orbit-label left-[2%] top-[23%]">RWA COLLATERAL</span>
            <span className="landing-orbit-label bottom-[25%] right-0">USDC LIQUIDITY</span>
            <span className="absolute bottom-[7%] text-xs uppercase tracking-[.3em] text-white/40">A different kind of gravity</span>
          </div>
        </section>

        <section id="protocol" className="landing-section border-y border-white/15 bg-black/70">
          <div className="mx-auto max-w-7xl px-5 py-20 sm:px-8">
            <div className="mb-12 flex flex-col justify-between gap-5 md:flex-row md:items-end">
              <div><p className="text-sm uppercase tracking-[.2em] text-white/45">The protocol</p><h2 className="font-orbitron mt-4 text-3xl leading-snug sm:text-4xl">One ecosystem.<br />Three ways to participate.</h2></div>
              <p className="max-w-sm text-base leading-relaxed text-white/60">Choose what your capital does next. Your vault, debt, and supply stay connected in a single portfolio.</p>
            </div>
            <div className="grid border-l border-t border-white/20 md:grid-cols-3">
              {paths.map(({ title, text, href, action, icon: Icon }) => <article key={title} className="group flex flex-col border-b border-r border-white/20 p-7 transition hover:bg-white/[.04] sm:p-9">
                <Icon strokeWidth={1} className="mb-12 size-9 text-white/65" aria-hidden />
                <h3 className="font-orbitron text-xl">{title}</h3><p className="mb-8 mt-4 flex-1 leading-relaxed text-white/60">{text}</p>
                <Link href={href} className="w-fit border-b border-white/40 pb-1 font-medium transition hover:border-white">{action}</Link>
              </article>)}
            </div>
          </div>
        </section>

        <section id="how-it-works" className="landing-section mx-auto grid max-w-7xl gap-12 px-5 py-24 sm:px-8 lg:grid-cols-2 lg:gap-24">
          <div><p className="text-sm uppercase tracking-[.2em] text-white/45">From wallet to working capital</p><h2 className="font-orbitron mt-5 text-3xl leading-snug sm:text-4xl">Start with your wallet.<br />Stay in control.</h2><p className="mt-6 max-w-md leading-relaxed text-white/60">Every action starts with a review and your wallet signature. Explore your position before choosing your next move.</p><Link href="/app" className="mt-8 inline-block border border-white/35 px-6 py-3 hover:bg-white/10">Connect in the app</Link></div>
          <div className="divide-y divide-white/20 border-y border-white/20">
            {[
              ["Connect your wallet", "Open the app to view your balances and available markets."],
              ["Choose your position", "Deposit collateral to access borrowing power, or supply USDC to lend."],
              ["Review. Sign. Monitor.", "Check the transaction, approve in your wallet, and follow your portfolio as it updates."],
            ].map(([title, text]) => <div key={title} className="py-7"><h3 className="text-xl font-medium">{title}</h3><p className="mt-3 leading-relaxed text-white/55">{text}</p></div>)}
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-5 sm:px-8">
          <div className="grid gap-9 border border-white/25 bg-gradient-to-br from-white/[.08] to-black p-8 sm:p-12 md:grid-cols-[auto_1fr]">
            <ShieldCheck className="size-12 text-white/65" strokeWidth={1} aria-hidden />
            <div><p className="text-sm uppercase tracking-[.2em] text-white/45">Keep your position in view</p><h2 className="font-orbitron mt-4 text-2xl sm:text-3xl">Know your borrowing power.<br />Watch your health factor.</h2><p className="mt-5 max-w-2xl leading-relaxed text-white/60">See collateral value, debt, and available borrowing together. Borrowing carries liquidation risk: changes in collateral prices and accrued interest can affect the health of your position.</p><Link href="/app" className="mt-7 inline-block border-b border-white/40 pb-1">Explore your portfolio</Link></div>
          </div>
        </section>

        <section id="faq" className="landing-section mx-auto grid max-w-7xl gap-10 px-5 py-24 sm:px-8 lg:grid-cols-[.7fr_1fr]">
          <div><p className="text-sm uppercase tracking-[.2em] text-white/45">Before you launch</p><h2 className="font-orbitron mt-5 text-3xl sm:text-4xl">A little clarity.</h2></div>
          <div className="border-t border-white/20">{questions.map(([question, answer]) => <details key={question} className="group border-b border-white/20 py-6"><summary className="flex cursor-pointer list-none items-center justify-between gap-5 text-lg font-medium [&::-webkit-details-marker]:hidden">{question}<span aria-hidden className="text-2xl font-light transition-transform group-open:rotate-45">+</span></summary><p className="mt-4 max-w-xl leading-relaxed text-white/60">{answer}</p></details>)}</div>
        </section>

        <section className="border-y border-white/20 bg-white/[.04] px-5 py-20 text-center"><p className="text-sm uppercase tracking-[.2em] text-white/45">Your next move starts here</p><h2 className="font-orbitron mx-auto mb-8 mt-5 max-w-3xl text-3xl leading-snug sm:text-5xl">Put your assets in motion.</h2><Link href="/app" className="inline-block bg-white px-8 py-4 font-semibold text-black hover:bg-white/85">Launch Alien Protocol</Link></section>
      </main>

      <footer className="relative z-10 mx-auto max-w-7xl px-5 py-12 sm:px-8">
        <div className="flex flex-col justify-between gap-10 md:flex-row"><div><Link href="/" className="font-orbitron text-lg">ALIEN PROTOCOL</Link><p className="mt-4 max-w-sm leading-relaxed text-white/50">Real-world collateral. On-chain credit.<br />Built on Stellar.</p></div><nav aria-label="Footer navigation" className="flex flex-wrap gap-x-10 gap-y-5 text-white/65"><Link href="/app/vault" className="hover:text-white">Vault</Link><Link href="/app/borrow" className="hover:text-white">Borrow</Link><Link href="/app/lend" className="hover:text-white">Lend</Link><a href="https://github.com/Alien-Protocol" target="_blank" rel="noreferrer" className="hover:text-white">GitHub</a><a href="https://x.com/Alien_Proto" target="_blank" rel="noreferrer" className="hover:text-white">X</a><a href="https://t.me/alien_protocol_xyz" target="_blank" rel="noreferrer" className="hover:text-white">Telegram</a></nav></div>
        <div className="mt-12 flex flex-wrap justify-between gap-4 border-t border-white/15 pt-6 text-sm text-white/40"><span>© {new Date().getFullYear()} Alien Protocol</span><a href="mailto:hello@alien-protocol.xyz" className="hover:text-white">hello@alien-protocol.xyz</a></div>
      </footer>
    </div>
  );
}
