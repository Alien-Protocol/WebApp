"use client";

import { toast } from "sonner";
import { ToastNotice } from "@/components/app/ToastNotice";
import { useState, type FormEvent } from "react";
import { useAdmin, type AdminAction } from "@/context/AdminContext";
import { useTx } from "@/context/TxContext";
import { useWallet } from "@/context/WalletContext";
import { Button } from "@/components/ui/button";
import { GlassCard } from "@/components/app/MetricCard";
import { PageHeader } from "@/components/app/PageHeader";
import { ConnectWalletButton } from "@/components/app/ConnectWalletButton";
import { protocol } from "@/lib/protocol";
import { AdminFieldInput as FieldInput } from "@/components/app/AdminFieldInput";
import { adminDescriptions } from "@/lib/protocol/admin-descriptions";
import { appConfig } from "@/lib/config";
import type { AdminContract } from "@/lib/protocol/admin";
import { fieldLabel, readAdminField, reviewAdminArgs, validateAdminArgs } from "@/lib/protocol/admin-form";

const contracts: Record<AdminContract, string> = { "lending-pool": "Lending pool", "collateral-vault": "Collateral vault", "oracle-adapter": "Price oracle", "liquidation-engine": "Liquidations" };


function ActionForm({ contract, action, address }: { contract: AdminContract; action: AdminAction; address: string }) {
  const { execute, open } = useTx();
  const [submitting, setSubmitting] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || open) return;
    try {
      const data = new FormData(event.currentTarget);
      const args = Object.fromEntries(Object.entries(action.args).map(([key, shape]) => [key, key === "caller" ? address : readAdminField(shape, data, key)]));
      validateAdminArgs(action.method, args);
      if (!("adminWrite" in protocol)) throw new Error("Connect to a live deployment");
      const client = protocol;
      setSubmitting(true);
      await execute({ title: fieldLabel(action.method), detail: adminDescriptions[action.method],
        review: [{ label: "Contract", value: contracts[contract] }, { label: "Network", value: appConfig.stellarNetwork === "public" ? "Stellar Mainnet" : "Stellar Testnet" }, { label: "Signing wallet", value: address }, ...reviewAdminArgs(args)],
        successDetail: "The contract update is confirmed on-chain." },
        () => client.adminWrite(contract, action.method, address, args), "Contract update confirmed");
    } catch (err) { toast.error(err instanceof Error ? err.message : "Check the contract arguments"); }
    finally { setSubmitting(false); }
  }
  const fields = Object.entries(action.args).filter(([key]) => key !== "caller");
  return <form onSubmit={submit} noValidate className="space-y-5">
    {fields.map(([key, shape]) => <FieldInput key={key} name={key} shape={shape} method={action.method} />)}
    {!fields.length && <p className="text-sm text-white/50">This action does not need any additional details.</p>}
    <div className="border-t border-white/15 pt-5"><Button type="submit" disabled={submitting || open}>{submitting ? "Transaction in progress…" : "Review & sign"}</Button><p className="mt-3 text-xs text-white/45">Review the details, approve in your wallet, then wait for confirmation.</p></div>
  </form>;
}

export default function AdminPage() {
  const { roles, loading, error } = useAdmin();
  const { address } = useWallet();
  const { open } = useTx();
  const [selected, setSelected] = useState("");
  const [method, setMethod] = useState("");
  const [search, setSearch] = useState("");
  const role = roles.find(r => r.contract === selected) ?? roles[0];
  const action = role?.actions.find(a => a.method === method) ?? role?.actions[0];
  return <div className="max-w-5xl space-y-6">
    <PageHeader kicker="Protocol" title="Administration" description="Choose a contract, make your changes, and sign with your admin wallet." />
    {!address ? <GlassCard className="space-y-4"><h2 className="text-lg">Connect your admin wallet</h2><p className="text-sm text-white/50">Your available contracts and actions will appear after connecting.</p><ConnectWalletButton /></GlassCard> : loading ? <p role="status">Checking contract permissions…</p> :
      error ? <ToastNotice tone="error" message={error} /> : !role || !action ? <><ToastNotice message="This wallet has no admin permissions on this deployment." /><ConnectWalletButton /></> : <>
      <div className="flex flex-wrap gap-2" aria-label="Admin contracts">{roles.map(r => <Button key={r.contract} disabled={open} variant={r.contract === role.contract ? "default" : "outline"} aria-pressed={r.contract === role.contract} onClick={() => { setSelected(r.contract); setMethod(""); setSearch(""); }}>{contracts[r.contract]}</Button>)}</div>
      <div className="grid items-start gap-5 md:grid-cols-[230px_minmax(0,1fr)]">
        <div className="md:hidden"><label htmlFor="mobile-admin-action" className="text-sm text-white/60">Action</label><select id="mobile-admin-action" disabled={open} value={action.method} onChange={e => setMethod(e.target.value)} className="mt-2 w-full min-w-0 border glass-field px-3 py-3">{role.actions.map(a => <option key={a.method} value={a.method}>{fieldLabel(a.method)}</option>)}</select></div>
        <nav aria-label="Contract actions" className="hidden space-y-1 md:block"><p className="px-3 pb-2 text-xs uppercase tracking-widest text-white/40">{contracts[role.contract]}</p><input aria-label="Find an action" placeholder="Find an action…" className="mb-3 w-full border glass-field px-3 py-2 text-sm" value={search} onChange={e => setSearch(e.target.value)} />{role.actions.filter(a => (fieldLabel(a.method) + " " + a.method + " " + adminDescriptions[a.method]).toLowerCase().includes(search.toLowerCase())).map(a => <button key={a.method} disabled={open} aria-current={a.method === action.method ? "true" : undefined} onClick={() => setMethod(a.method)} className={`w-full border px-3 py-3 text-left text-sm transition-colors disabled:opacity-50 ${a.method === action.method ? "border-white/30 bg-white/10 text-white" : "border-transparent text-white/55 hover:bg-white/5 hover:text-white"}`}>{fieldLabel(a.method)}</button>)}</nav>
        <GlassCard className="min-w-0 space-y-6"><div><h2 className="text-xl font-medium">{fieldLabel(action.method)}</h2><p className="mt-2 text-sm leading-relaxed text-white/50">{adminDescriptions[action.method]}</p></div><ActionForm key={address + role.contract + action.method} address={address} contract={role.contract} action={action} /></GlassCard>
      </div></>}
  </div>;
}
