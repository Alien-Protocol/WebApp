"use client";

import { toast } from "sonner";
import { ToastNotice } from "@/components/app/ToastNotice";
import { useState, type FormEvent } from "react";
import { useAdmin, type AdminAction, type Field } from "@/context/AdminContext";
import { useTx } from "@/context/TxContext";
import { useWallet } from "@/context/WalletContext";
import { Button } from "@/components/ui/button";
import { GlassCard } from "@/components/app/MetricCard";
import { PageHeader } from "@/components/app/PageHeader";
import { ConnectWalletButton } from "@/components/app/ConnectWalletButton";
import { protocol } from "@/lib/protocol";
import type { AdminContract } from "@/lib/protocol/admin";

const control = "mt-1 block w-full border glass-field px-3 py-2 text-white";
const label = (name: string) => name.replaceAll("_", " ");

function example(shape: Field): unknown {
  if (typeof shape === "string") return shape === "u32" ? 0 : "";
  if ("fields" in shape) return Object.fromEntries(Object.entries(shape.fields).map(([key, field]) => [key, example(field)]));
  if ("variants" in shape) return { tag: Object.keys(shape.variants)[0] };
  return [];
}

function ActionForm({ contract, action, address }: { contract: AdminContract; action: AdminAction; address: string }) {
  const { execute } = useTx();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const args: Record<string, unknown> = {};
    try {
      for (const [key, shape] of Object.entries(action.args)) {
        const value = String(data.get(key) ?? "").trim();
        if (key === "caller") args[key] = address;
        else if (typeof shape === "object") args[key] = "variants" in shape && Object.values(shape.variants).every(v => !v.length) ? { tag: value } : JSON.parse(value);
        else args[key] = shape === "u32" ? Number(value) : value;
      }
      if (!("adminWrite" in protocol)) throw new Error("Connect to a live deployment");
      const client = protocol;
      await execute({ title: label(action.method), detail: contract + " · " + JSON.stringify(args) },
        () => client.adminWrite(contract, action.method, address, args), "Contract update confirmed");
    } catch (err) { toast.error(err instanceof Error ? err.message : "Check the contract arguments"); }
  }
  return <form onSubmit={submit} className="space-y-4">
    {action.method === "set_price" && <p className="text-sm text-white/60">Use the asset’s oracle decimal scale for the integer price and Unix seconds for the observation time. Assets configured with external sources use those providers for valuation.</p>}
    {Object.entries(action.args).filter(([key]) => key !== "caller").map(([key, shape]) => <label className="block capitalize" key={key}>{label(key)}
      {typeof shape === "string" ? <input required className={control} name={key}
        type={shape === "u32" ? "number" : "text"} min={shape === "u32" ? 0 : undefined}
        placeholder={shape === "address" ? "Stellar address" : shape === "u64" ? "Whole seconds" : undefined} /> :
        "variants" in shape && Object.values(shape.variants).every(v => !v.length) ?
          <select className={control} name={key}>{Object.keys(shape.variants).map(tag => <option key={tag}>{tag}</option>)}</select> :
          <><textarea className={control + " font-mono"} rows={4} name={key} required defaultValue={JSON.stringify(example(shape), null, 2)} />
            <details className="mt-1 text-xs normal-case text-white/60"><summary>Argument format</summary><pre className="overflow-auto">{JSON.stringify(shape, null, 2)}</pre></details></>}
    </label>)}
    <Button type="submit">Review transaction</Button>
  </form>;
}

export default function AdminPage() {
  const { roles, loading, error } = useAdmin();
  const { address } = useWallet();
  const [selected, setSelected] = useState("");
  const [method, setMethod] = useState("");
  const role = roles.find(r => r.contract === selected) ?? roles[0];
  const action = role?.actions.find(a => a.method === method) ?? role?.actions[0];
  return <div className="max-w-2xl space-y-5">
    <PageHeader kicker="Protocol" title="Administration" description="Manage the contracts assigned to your connected wallet." />
    {!address ? <ConnectWalletButton /> : loading ? <p role="status">Checking contract permissions…</p> :
      error ? <ToastNotice tone="error" message={error} /> : !role || !action ? <ToastNotice message="This wallet has no admin permissions on this deployment." /> :
      <GlassCard className="space-y-4">
        <label className="block">Contract<select className={control} value={role.contract} onChange={e => { setSelected(e.target.value); setMethod(""); }}>
          {roles.map(r => <option key={r.contract}>{r.contract}</option>)}</select></label>
        <label className="block">Action<select className={control} value={action.method} onChange={e => setMethod(e.target.value)}>
          {role.actions.map(a => <option key={a.method} value={a.method}>{label(a.method)}</option>)}</select></label>
        <ActionForm key={address + role.contract + action.method} address={address} contract={role.contract} action={action} />
      </GlassCard>}
  </div>;
}
