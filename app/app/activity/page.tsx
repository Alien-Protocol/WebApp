"use client";

import { protocol } from "@/lib/protocol";
import { Button } from "@/components/ui/button";
import { useEffect, useState } from "react";
import { ConnectWalletButton } from "@/components/app/ConnectWalletButton";
import { useWallet } from "@/context/WalletContext";
import { useProtocolState } from "@/hooks/useProtocol";
import { appConfig } from "@/lib/config";
import { formatAmount, truncateAddress } from "@/lib/format";

const statuses = { success: "Confirmed", pending: "Pending", failed: "Failed" };
const control = "w-full sm:w-auto min-w-0 border glass-field px-3 py-2.5 text-sm text-white outline-none focus:border-white/70";
const actionName = (type: string) => type.replace(/([a-z])([A-Z])/g, "$1 $2");

export default function ActivityPage() {
  const state = useProtocolState();
  const { address, isConnected } = useWallet();
  const [loadingMore, setLoadingMore] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!isConnected || !address || !("loadAllActivity" in protocol)) return;
    let active = true;
    Promise.resolve().then(async () => {
      if (!active) return;
      setLoadingMore(true);
      setHistoryError(null);
      if ("loadAllActivity" in protocol) await protocol.loadAllActivity();
    })
      .catch(error => { if (active) setHistoryError(error instanceof Error ? error.message : "Could not load activity"); })
      .finally(() => { if (active) setLoadingMore(false); });
    return () => { active = false; };
  }, [address, isConnected, retry]);
  const [status, setStatus] = useState("all");
  const [action, setAction] = useState("all");
  const events = state.events.filter(event => !event.user || event.user === address)
    .toSorted((a, b) => b.at - a.at);
  const visible = events.filter(event =>
    (status === "all" || event.status === status) &&
    (action === "all" || event.type === action));

  return <div className="space-y-6">
    <h1 className="font-orbitron text-2xl uppercase tracking-wider">Activity</h1>
    {isConnected && loadingMore && <p role="status" className="text-sm text-white/65">Loading all saved activity…</p>}
    {isConnected && historyError && <div role="alert" className="space-y-2 text-sm text-white/65"><p>{historyError}</p><Button onClick={() => setRetry(value => value + 1)}>Retry</Button></div>}
    <div className="flex flex-wrap gap-2">
          <select aria-label="Filter by action" className={control} value={action} onChange={e => setAction(e.target.value)}>
            <option value="all">All actions</option>
            {[...new Set(events.map(e => e.type))].map(type => <option key={type} value={type}>{actionName(type)}</option>)}
          </select>
          <select aria-label="Filter by status" className={control} value={status} onChange={e => setStatus(e.target.value)}>
            <option value="all">All statuses</option>
            {Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>

        <div className="mt-5 overflow-x-auto">
          <table className="mobile-records w-full min-w-[680px] text-left text-sm">
            <caption className="sr-only">{appConfig.dataSource === "mock" ? "Demo transactions" : "Recorded wallet transaction history"}</caption>
            <thead><tr className="border-b border-white/25 text-white/55">
              <th className="py-3 pr-4" scope="col">Action</th><th className="px-4 py-3 text-right" scope="col">Amount</th>
              <th className="px-4 py-3" scope="col">Status</th><th className="px-4 py-3" scope="col">Date & time</th><th className="py-3 pl-4" scope="col">Transaction</th>
            </tr></thead>
            <tbody>{!isConnected || !visible.length ? <tr><td colSpan={5} className="py-8 text-center text-white/65">{!isConnected ? <ConnectWalletButton /> : events.length ? "No matching transactions" : "No activity yet"}</td></tr> : visible.map(event => <tr key={event.id} className="border-b border-white/10 transition-colors hover:bg-white/[0.04]">
              <td data-label="Action" className="py-4 pr-4"><p className="font-medium">{actionName(event.type)}</p>{event.note && <p className="mt-1 max-w-xs text-xs text-white/50">{event.note}</p>}</td>
              <td data-label="Amount" className="px-4 py-4 text-right tabular-nums">{event.amount != null ? formatAmount(event.amount) : "—"} {event.asset}</td>
              <td data-label="Status" className="px-4 py-4">{statuses[event.status]}</td>
              <td data-label="Date & time" className="px-4 py-4 text-white/65"><time dateTime={new Date(event.at * 1000).toISOString()}>{new Date(event.at * 1000).toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</time></td>
              <td data-label="Transaction" className="py-4 pl-4">{appConfig.dataSource === "mock" ? <span className="text-white/50">Demo</span> : event.txHash ? <a className="underline underline-offset-4 hover:text-white/70" href={`${appConfig.explorerTxUrl}/${encodeURIComponent(event.txHash)}`} target="_blank" rel="noreferrer" aria-label={`View ${actionName(event.type)} transaction on Stellar Expert`}>{truncateAddress(event.txHash, 6, 6)} ↗</a> : "—"}</td>
            </tr>)}</tbody>
          </table>
        </div>

  </div>;
}
