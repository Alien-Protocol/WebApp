"use client";

import { useProtocolState } from "@/hooks/useProtocol";
import { useWallet } from "@/context/WalletContext";
import { EmptyState } from "./EmptyState";
import { useAdmin } from "@/context/AdminContext";
import { AlienSkeleton } from "./AlienSkeleton";
import { appConfig } from "@/lib/config";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MenuIcon } from "lucide-react";
import { ConnectWalletButton } from "@/components/app/ConnectWalletButton";
import { PauseBanner } from "@/components/app/PauseBanner";
import { SpaceFx } from "@/components/app/Starfield";
import { TxModal } from "@/components/app/TxModal";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useEffect, useState, type ReactNode } from "react";

const NAV = [
  { href: "/app", label: "Dashboard" },
  { href: "/app/vault", label: "Vault" },
  { href: "/app/lend", label: "Lend" },
  { href: "/app/borrow", label: "Borrow" },
  { href: "/app/activity", label: "Activity" },
];

function isActive(path: string, href: string) {
  return href === "/app" ? path === "/app" : path.startsWith(href);
}

export function AppShell({ children }: { children: ReactNode }) {
  const state = useProtocolState();
  const { isConnected, address } = useWallet();
  const { roles } = useAdmin();
  const links = roles.length ? [...NAV, { href: "/app/admin", label: "Admin" }] : NAV;
  useEffect(() => {
    if (isConnected && state.loadError) toast.error("Unable to update balances", { id: "protocol-load", description: "Please check your connection. We will retry automatically." });
    else toast.dismiss("protocol-load");
  }, [isConnected, state.loadError]);
  const path = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="app-root relative min-h-dvh text-white">
      <SpaceFx />
      <div className="relative z-10 flex min-h-dvh flex-col">
        <header className="fixed inset-x-0 top-0 z-50 border-b border-white/15 bg-black/90 pt-[env(safe-area-inset-top)] backdrop-blur-md">
          <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-2 px-3 sm:h-20 sm:gap-4 sm:px-6 lg:gap-6 lg:px-8">
            <Link href="/" className="flex min-w-0 shrink-0 items-center gap-2 sm:gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/Alien-Protocol_2.png"
                alt=""
                width={36}
                height={36}
                className="h-8 w-8 mix-blend-screen sm:h-10 sm:w-10"
                style={{ animation: "glow-pulse 3s ease-in-out infinite" }}
              />
              <span className="hidden truncate font-orbitron text-sm font-extrabold uppercase tracking-[0.16em] shimmer-text sm:inline sm:text-base sm:tracking-[0.2em]">
                Alien Protocol
              </span>
            </Link>

            <nav className="hidden min-w-0 flex-1 items-center justify-center gap-5 xl:gap-8 lg:flex">
              {links.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  data-active={isActive(path, item.href)}
                  className="nav-link"
                >
                  {item.label}
                </Link>
              ))}
            </nav>

            <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
              <ConnectWalletButton compact />
              <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
                <SheetTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="size-10 lg:hidden"
                    aria-label={menuOpen ? "Close menu" : "Open menu"}
                  >
                    <MenuIcon className="size-4" />
                  </Button>
                </SheetTrigger>
                <SheetContent
                  side="right"
                  className="w-[min(100%,20rem)] p-0"
                >
                  <SheetHeader className="border-b border-white/10 px-4 py-5 text-left">
                    <SheetTitle className="font-orbitron text-sm uppercase tracking-[0.18em]">
                      Navigate
                    </SheetTitle>
                  </SheetHeader>
                  <nav className="flex flex-col px-2 py-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
                    {links.map((item) => (
                      <Link
                        key={item.href}
                        href={item.href}
                        data-active={isActive(path, item.href)}
                        onClick={() => setMenuOpen(false)}
                        className={cn("nav-link !block px-3 py-3.5 text-base")}
                      >
                        {item.label}
                      </Link>
                    ))}
                  </nav>
                </SheetContent>
              </Sheet>
            </div>
          </div>
        </header>

        <div className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col gap-4 px-3 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[calc(4.5rem+env(safe-area-inset-top))] sm:px-6 sm:pb-10 sm:pt-[calc(6.25rem+env(safe-area-inset-top))] lg:px-8">
          {isConnected && <PauseBanner />}
          <main key={address} className="app-fade min-w-0 flex-1">
            {!isConnected ? (
              <EmptyState title="Connect your wallet" body="Connect to view your balances and position." action={<ConnectWalletButton />} />
            ) : (<>
            {state.loadError && <p role="alert" className="mb-4 break-words border border-white/25 bg-[#141414] p-4 text-sm text-amber-200">
              {state.assets.length ? "Showing the last update. " : ""}{state.loadError} Retrying…
            </p>}
            {appConfig.dataSource === "http" && !state.assets.length && path !== "/app/admin" && path !== "/app/activity" ? state.loadError ? <div className="border border-white/30 bg-[#101010] p-8 text-center"><h2 className="text-lg font-semibold">Unable to load your data</h2><p className="mt-2 text-sm text-white/60">Check your connection. We are retrying automatically.</p><Button className="mt-5" variant="outline" onClick={() => window.location.reload()}>Reload page</Button></div> : <AlienSkeleton /> : children}
            </>)}
          </main>
        </div>
      </div>
      {isConnected && <TxModal />}
    </div>
  );
}
