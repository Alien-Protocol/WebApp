"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useWallet } from "./WalletContext";
import { appConfig } from "@/lib/config";
import type { AdminContract } from "@/lib/protocol/admin";

export type { AdminField as Field } from "@/lib/protocol/admin-form";
import type { AdminField as Field } from "@/lib/protocol/admin-form";
export type AdminAction = { method: string; args: Record<string, Field> };
type Role = { contract: AdminContract; address: string; actions: AdminAction[] };
const AdminContext = createContext<{ roles: Role[]; loading: boolean; error?: string }>({ roles: [], loading: false });

export function AdminProvider({ children }: { children: ReactNode }) {
  const { address } = useWallet();
  const [result, setResult] = useState<{ owner: string; roles: Role[]; error?: string }>();
  useEffect(() => {
    if (!address || appConfig.dataSource !== "http") return;
    let active = true;
    async function check(owner: string) {
      try {
        const res = await fetch("/api/v1/admins", { cache: "no-store", signal: AbortSignal.timeout(12000) });
        if (!res.ok) throw new Error();
        const contracts: Role[] = await res.json();
        if (active) setResult({ owner, roles: contracts.filter(c => c.address === owner) });
      } catch {
        if (active) setResult({ owner, roles: [], error: "Could not verify contract permissions. Retrying…" });
      }
    }
    void check(address);
    const timer = setInterval(() => { if (!document.hidden) void check(address); }, 30000);
    return () => { active = false; clearInterval(timer); };
  }, [address]);
  const current = address && result?.owner === address ? result : undefined;
  return <AdminContext.Provider value={{ roles: current?.roles ?? [], error: current?.error,
    loading: Boolean(address && !current && appConfig.dataSource === "http") }}>{children}</AdminContext.Provider>;
}

export const useAdmin = () => useContext(AdminContext);
