"use client";

import { useProtocolState } from "@/hooks/useProtocol";
import { useWallet } from "@/context/WalletContext";
import { EmptyState } from "./EmptyState";
import { useAdmin } from "@/context/AdminContext";
import { AlienSkeleton } from "./AlienSkeleton";
import { appConfig } from "@/lib/config";
import { SiteHeader } from "./SiteHeader";
import { usePathname } from "next/navigation";
import { ConnectWalletButton } from "@/components/app/ConnectWalletButton";
import { PauseBanner, StaleOracleBanner } from "@/components/app/PauseBanner";
import { SpaceFx } from "@/components/app/Starfield";
import { TxModal } from "@/components/app/TxModal";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useEffect, type ReactNode } from "react";

const NAV = [
  { href: "/app", label: "Dashboard" },
  { href: "/app/borrow", label: "Borrow" },
  { href: "/app/vault", label: "Vault" },
  { href: "/app/lend", label: "Lend" },
  { href: "/app/marketplace", label: "Marketplace" },
  { href: "/app/activity", label: "Activity" },
];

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

  return (
    <div className="app-root relative min-h-dvh text-white">
      <SpaceFx />
      <div className="relative z-10 flex min-h-dvh flex-col">
        <SiteHeader links={links} path={path} action={<ConnectWalletButton compact />} />

        <div className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col gap-4 px-3 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[calc(4.5rem+env(safe-area-inset-top))] sm:px-6 sm:pb-10 sm:pt-[calc(6.25rem+env(safe-area-inset-top))] lg:px-8">
          {isConnected && <><PauseBanner /><StaleOracleBanner /></>}
          <main key={address} className="app-fade min-w-0 flex-1">
            {!isConnected && path !== "/app/marketplace" ? (
              <EmptyState title="Connect your wallet" body="Connect to view your balances and position." action={<ConnectWalletButton />} />
            ) : (<>
            {appConfig.dataSource === "http" && !state.assets.length && path !== "/app/admin" && path !== "/app/activity" ? state.loadError ? <div className="border border-white/30 bg-[#101010] p-8 text-center"><Button className="mt-5" variant="outline" onClick={() => window.location.reload()}>Reload page</Button></div> : <AlienSkeleton /> : children}
            </>)}
          </main>
        </div>
      </div>
      {isConnected && <TxModal />}
    </div>
  );
}
