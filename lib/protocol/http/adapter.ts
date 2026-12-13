"use client";

import { toast } from "sonner";
import { supportsAdminAction, type AdminContract } from "../admin";
import { appConfig } from "@/lib/config";
import { emptySnapshot, type ProtocolSnapshot, type CollateralPurchaseQuote } from "../types";


let historyWarning: string | undefined;

async function request<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch("/api/v1/" + path, {
    method: body === undefined ? "GET" : "POST",
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store", signal: AbortSignal.timeout(appConfig.requestTimeoutMs),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? data.status ?? "Contract request failed");
  if (data.historyWarning && data.historyWarning !== historyWarning) {
    historyWarning = data.historyWarning;
    toast.warning(data.historyWarning, { id: "history-storage" });
  } else if (!data.historyWarning && historyWarning && /^(state|activity)/.test(path)) {
    historyWarning = undefined;
    toast.dismiss("history-storage");
  }
  return data as T;
}

function rawAmount(value: string, decimals: number) {
  const match = /^(\d*)(?:\.(\d*))?$/.exec(value.replace(/,/g, "").trim());
  if (!match || (match[2]?.replace(/0+$/, "").length ?? 0) > decimals) throw new Error("Invalid token precision");
  const raw = BigInt((match[1] || "0") + (match[2] ?? "").slice(0, decimals).padEnd(decimals, "0"));
  if (raw <= 0 || raw >= BigInt(2) ** BigInt(127)) throw new Error("Invalid token amount");
  return raw.toString();
}

export function createHttpClient() {
  let snapshot = emptySnapshot();
  let user: string | null = null;
  let revision = 0;
  let activityExpanded = false;
  let loading: number | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;
  const listeners = new Set<() => void>();
  function emit() { listeners.forEach(listener => listener()); }

  // Keep recent views in this tab so returning to a page can paint immediately.
  const cacheKey = () => "alien:state:pool-asset-v3:" + appConfig.stellarNetwork + ":" + (user ?? "public");
  function restore() {
    try {
      const data = JSON.parse(sessionStorage.getItem(cacheKey()) ?? "null");
      if (data && Date.now() - data.at < 30_000 && data.snapshot.assets?.length) {
        snapshot = data.snapshot;
      }
    } catch { /* Storage can be disabled in private browsing. */ }
  }

  async function refresh() {
    const version = revision;
    if (loading === version) return;
    loading = version;
    try {
      const next = await request<ProtocolSnapshot>("state" + (user ? "?user=" + encodeURIComponent(user) : ""));
      if (version === revision) {
        const events = new Map(snapshot.events.map(event => [event.id, event]));
        next.events.forEach(event => events.set(event.id, event));
        snapshot = { ...next, events: [...events.values()].sort((a, b) => b.at - a.at),
          historyCursor: activityExpanded ? snapshot.historyCursor : next.historyCursor };
        try { sessionStorage.setItem(cacheKey(), JSON.stringify({ at: Date.now(), snapshot })); }
        catch { /* The in-memory snapshot is still available. */ }
      }
    } catch (error) {
      if (version === revision) {
        snapshot = { ...snapshot, loadError: error instanceof Error ? error.message : "Failed to load contract state" };
        if (user) {
          try {
            const history = await request<Pick<ProtocolSnapshot, "events" | "historyCursor" | "historyWarning">>("activity?user=" + encodeURIComponent(user));
            if (version === revision && !history.historyWarning) snapshot = { ...snapshot, ...history };
          } catch { /* Keep the last known history if both services are unavailable. */ }
        }
      }
    } finally {
      if (loading === version) loading = undefined;
      if (version === revision) emit();
    }
  }
  function setAccount(address: string | null) {
    if (address === user) return;
    revision++;
    user = address;
    activityExpanded = false;
    snapshot = emptySnapshot();
    restore();
    emit();
    if (listeners.size) void refresh();
  }

  async function write(contract: string, method: string, source: string, symbol: string, value: string) {
    const token = snapshot.assets.find(a => a.symbol === symbol);
    if (!token || source !== user) throw new Error("Refresh your wallet and token balances before signing");
    const args = { user: source, amount: rawAmount(value, token.tokenDecimals),
      ...(["supply", "withdraw_liquidity"].includes(method) ? {} : { asset: token.asset }) };
    const hash = await send(contract, method, source, args);
    if (source === user) {
      const types = { supply: "Supplied", withdraw_liquidity: "LiquidityWithdrawn", borrow: "Borrowed", repay: "Repaid", deposit: "Deposited", withdraw: "Withdrawn" } as const;
      const type = types[method as keyof typeof types];
      snapshot = { ...snapshot, events: [{ id: hash, type, at: Math.floor(Date.now()/1000), module: contract === "lending-pool" ? "pool" : "vault",
        user: source, asset: symbol, amount: Number(value), txHash: hash, status: "success" }, ...snapshot.events] };
      revision++;
      emit();
      void refresh();
    }
    return { txHash: hash };
  }
  async function send(contract: string, method: string, source: string, args: Record<string, unknown>) {
    if (source !== user) throw new Error("Wallet account changed");
    const prepared = await request<{ transactionXdr: string; networkPassphrase: string; requiredAuthSigners: string[] }>(
      'contracts/' + contract + '/' + method + '/prepare', { args, source });
    if (prepared.requiredAuthSigners.length) throw new Error("This operation requires additional authorization signatures");
    const { ensureStellarKit, walletNetwork } = await import("@/lib/stellar/kit");
    if (prepared.networkPassphrase !== walletNetwork()) throw new Error("Wallet and contract network settings differ");
    const kit = await ensureStellarKit();
    if ((await kit.getAddress()).address !== source) throw new Error("Wallet account changed");
    const { signedTxXdr } = await kit.signTransaction(prepared.transactionXdr, { address: source, networkPassphrase: prepared.networkPassphrase });
    const { hash } = await request<{ hash: string }>("transactions", { signedXdr: signedTxXdr });
    window.dispatchEvent(new CustomEvent("protocol-submitted", { detail: hash }));
    const until = Date.now() + 90_000;
    while (Date.now() < until) {
      await new Promise(resolve => setTimeout(resolve, 2000));
      const tx = await request<{ status: string }>("transactions/" + hash);
      if (tx.status === "FAILED") throw new Error("Transaction failed on Stellar: " + hash);
      if (tx.status === "SUCCESS") {
        return hash;
      }
    }
    throw new Error("Confirmation is still pending. Check Stellar Expert before retrying: " + hash);
  }
  const pool = (method: string, user: string, amount: string) => write("lending-pool", method, user, snapshot.pool.borrowAsset, amount);
  return {
    marketplace: {
      async quote(borrower: string): Promise<CollateralPurchaseQuote | null> {
        const read = async <T>(method: string, args: Record<string, unknown>) =>
          (
            await request<{ result: T }>("contracts/liquidation-engine/" + method + "/read", {
              args,
            })
          ).result;
        if (!(await read<boolean>("is_liquidatable", { user: borrower }))) return null;
        const maxRepayRaw = await read<string>("calculate_partial_repayment", { user: borrower });
        if (BigInt(maxRepayRaw) <= BigInt(0)) return null;
        const bonusRaw = await read<string>("calculate_bonus", { repaid_amount: maxRepayRaw });
        const token = snapshot.assets.find((asset) => asset.symbol === snapshot.pool.borrowAsset);
        if (!token) throw new Error("Payment token unavailable. Refresh the page.");
        const scale = 10 ** token.tokenDecimals;
        return {
          maxRepayRaw,
          payment: Number(maxRepayRaw) / scale,
          bonus: Number(bonusRaw) / scale,
        };
      },
      async buy(buyer: string, borrower: string, quote: CollateralPurchaseQuote) {
        const txHash = await send("liquidation-engine", "liquidate", buyer, {
          liquidator: buyer,
          user: borrower,
          max_repay_amount: quote.maxRepayRaw,
        });
        revision++;
        void refresh();
        return { txHash };
      },
    },
    async loadAllActivity() {
      const version = revision;
      if (!user) return;
      const account = user;
      const events = new Map<ProtocolSnapshot["events"][number]["id"], ProtocolSnapshot["events"][number]>();
      let cursor: string | undefined;
      do {
        const page = await request<Pick<ProtocolSnapshot, "events" | "historyCursor" | "historyWarning">>(
          "activity?user=" + encodeURIComponent(account) + (cursor ? "&cursor=" + encodeURIComponent(cursor) : ""));
        if (version !== revision) return;
        if (page.historyWarning) throw new Error(page.historyWarning);
        page.events.forEach(event => events.set(event.id, event));
        cursor = page.historyCursor;
      } while (cursor);
      snapshot.events.forEach(event => { if (!events.has(event.id)) events.set(event.id, event); });
      activityExpanded = true;
      snapshot = { ...snapshot, events: [...events.values()].sort((a, b) => b.at - a.at), historyCursor: undefined };
      emit();
    },
    async loadMoreActivity() {
      const version = revision;
      if (!user || !snapshot.historyCursor) return;
      const page = await request<Pick<ProtocolSnapshot, "events" | "historyCursor" | "historyWarning">>(
        "activity?user=" + encodeURIComponent(user) + "&cursor=" + encodeURIComponent(snapshot.historyCursor));
      if (version !== revision) return;
      if (page.historyWarning) throw new Error(page.historyWarning);
      const events = new Map(snapshot.events.map(event => [event.id, event]));
      page.events.forEach(event => events.set(event.id, event));
      activityExpanded = true;
      snapshot = { ...snapshot, events: [...events.values()].sort((a, b) => b.at - a.at), historyCursor: page.historyCursor };
      emit();
    },
    async adminWrite(contract: AdminContract, method: string, source: string, args: Record<string, unknown>) {
      if (!supportsAdminAction(contract, method)) throw new Error("Unknown admin action");
      const txHash = await send(contract, method, source, args);
      revision++;
      void refresh();
      return { txHash };
    },
    mode: "http" as const, setAccount, reset: () => setAccount(null), getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      if (!timer) {
        if (!snapshot.assets.length) restore();
        void refresh();
        timer = setInterval(() => { if (!document.hidden) void refresh(); }, appConfig.pollIntervalMs);
      }
      return () => { listeners.delete(listener); if (!listeners.size) { clearInterval(timer); timer = undefined; } };
    },
    vault: {
      async isWithdrawalSafe(user: string, symbol: string, amount: string) {
        const config = snapshot.assets.find(asset => asset.symbol === symbol);
        if (!config?.supported) return false;
        const args = { user, asset: config.asset, amount: rawAmount(amount, config.tokenDecimals) };
        const response = await request<{ result: boolean }>("contracts/collateral-vault/is_withdrawal_safe/read", { args });
        return response.result;
      },
      deposit: (user: string, symbol: string, amount: string) => write("collateral-vault", "deposit", user, symbol, amount),
      withdraw: (user: string, symbol: string, amount: string) => write("collateral-vault", "withdraw", user, symbol, amount),
    },
    pool: {
      supply: (u: string, a: string) => pool("supply", u, a),
      withdrawLiquidity: (u: string, a: string) => pool("withdraw_liquidity", u, a),
      borrow: (u: string, asset: string, a: string) => {
        if (asset !== snapshot.pool.borrowAsset) throw new Error("The selected asset does not match the lending pool");
        return pool("borrow", u, a);
      },
      repay: (u: string, a: string) => pool("repay", u, a),
    },
  };
}
