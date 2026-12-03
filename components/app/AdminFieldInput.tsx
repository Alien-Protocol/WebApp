"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { fieldLabel, type AdminField } from "@/lib/protocol/admin-form";

const control = "mt-2 block w-full border glass-field px-3 py-2.5 text-sm text-white focus-visible:outline-2 focus-visible:outline-white/60";
type Props = { name: string; shape: AdminField; method: string; title?: string };

function helpFor(key: string, method: string) {
  if (key.endsWith("_bps")) return "Basis points: 100 = 1%, 7500 = 75%.";
  if (key.includes("decimals")) return "Decimal places. Source target decimals must match the asset’s oracle price decimals in the vault.";
  const help: Record<string, string> = {
    timestamp: "Unix seconds at the time the price was observed.",
    threshold: method === "set_redstone_config" ? "Required signatures: 1–255, no more than the number of unique signers." : "Maximum price age in seconds (300 = 5 minutes).",
    price: "Exact positive integer in oracle units. With 6 decimals, 1000000 represents 1.",
    sources: "Sources are tried from top to bottom. Use only feeds verified to price this exact asset in USD. Available providers depend on the deployed oracle version.",
    redstone: "Sep40 reads a Stellar oracle feed. MultiFeed uses a feed name and its decimal scale.",
    reflector: "Choose Stellar for a token contract address, or Other for a symbol such as BTC.",
    signers: "Add each trusted RedStone signer once. Each signer is a 20-byte address (40 hex characters).",
    feed_ids: "Add the feed symbols contained in the signed payload, for example BTC or ETH.",
    payload: "Paste the complete signed RedStone payload obtained from your data provider. Encoding conversion does not create a signature.",
    wasm_hash: "Hash of WASM already uploaded to Stellar: 32 bytes (64 hex characters). This is not a WASM file upload.",
    expected_version: "Contract version implemented by the new WASM. Finalization verifies this value.",
    target_storage_schema_version: "Schema version supported by the installed contract. This is separate from the contract version.",
    limit: "Number of legacy positions to migrate (1–32 per transaction). Repeat as needed; the contract caps each batch at 32.",
    new_admin: "Address that will control this contract after confirmation. Make sure you can authorize transactions from it.",
    reason: "Short reason: up to 32 letters, numbers or underscores (for example Maintenance).",
    name: "Provider name registered by the contract, for example redstone or reflector.",
    feed_id: "RedStone feed symbol, for example BTC. Use the exact provider feed ID.",
  };
  return help[key];
}

export function AdminFieldInput({ name, shape, method, title }: Props) {
  const key = name.split(".").at(-1)!;
  const label = title ?? fieldLabel(key);
  const help = helpFor(key, method);
  if (typeof shape === "object" && "fields" in shape) return <fieldset className="min-w-0 space-y-4 border-l border-white/20 pl-2 sm:pl-4"><legend className="mb-3 text-sm text-white/60">{label}</legend>{Object.entries(shape.fields).map(([k, s]) => <AdminFieldInput key={k} name={`${name}.${k}`} shape={s} method={method} />)}</fieldset>;
  if (typeof shape === "object" && "list" in shape) return <ListInput name={name} shape={shape.list} method={method} title={label} help={help} />;
  if (typeof shape === "object" && "variants" in shape) return <VariantInput name={name} variants={shape.variants} method={method} title={label} help={help} />;
  return <div><label htmlFor={name} className="text-sm font-medium">{label}</label>
    {shape === "bytes" || typeof shape === "object" ? <BytesInput name={name} /> : <input id={name} name={name} className={control} autoComplete="off" spellCheck={false} aria-describedby={`${name}-help`} inputMode={/^[ui]\d+$/.test(shape) ? "numeric" : undefined} placeholder={shape === "address" ? "G… or C…" : shape === "symbol" ? "BTC" : undefined} />}
    <p id={`${name}-help`} className="mt-2 text-xs leading-relaxed text-white/45">{help ?? (shape === "address" ? "Paste a complete Stellar wallet or contract address." : shape === "symbol" ? "1–32 letters, numbers or underscores." : "")}</p>
    {key === "timestamp" && <Button type="button" variant="ghost" size="sm" className="mt-1" onClick={() => { const input = document.getElementById(name) as HTMLInputElement; input.value = String(Math.floor(Date.now() / 1000)); }}>Use current time</Button>}
  </div>;
}

function BytesInput({ name }: { name: string }) {
  return <><select name={`${name}.__encoding`} aria-label="Byte encoding" className={control}><option value="hex">Hexadecimal (0x optional)</option><option value="base64">Base64</option></select><textarea id={name} name={name} className={control + " font-mono break-all"} rows={3} spellCheck={false} aria-describedby={`${name}-help`} placeholder="Paste encoded bytes" /></>;
}

function VariantInput({ name, variants, method, title, help }: Omit<Props, "shape"> & { variants: Record<string, AdminField[]>; help?: string }) {
  const [tag, setTag] = useState(Object.keys(variants)[0]);
  const titles = tag === "MultiFeed" ? ["Feed name", "Feed decimals"] : tag === "Stellar" ? ["Token contract address"] : tag === "Other" ? ["Asset symbol"] : ["Feed type"];
  return <fieldset className="min-w-0 space-y-3"><legend className="text-sm font-medium">{title}</legend><select aria-label={title} name={`${name}.__tag`} className={control} value={tag} onChange={e => setTag(e.target.value)}>{Object.keys(variants).map(t => <option key={t} value={t}>{fieldLabel(t)}</option>)}</select>{help && <p className="text-xs leading-relaxed text-white/45">{help}</p>}<div key={tag} className={variants[tag].length ? "min-w-0 space-y-4 border-l border-white/20 pl-2 sm:pl-4" : ""}>{variants[tag].map((s, i) => <AdminFieldInput key={i} name={`${name}.${tag}.${i}`} shape={s} method={method} title={titles[i] ?? `Value ${i + 1}`} />)}</div></fieldset>;
}

function ListInput({ name, shape, method, title, help }: Props & { help?: string }) {
  const [items, setItems] = useState<number[]>([0]);
  const nextId = useRef(1);
  return <fieldset className="min-w-0 space-y-4"><legend className="text-sm font-medium">{title}</legend>{help && <p className="text-xs leading-relaxed text-white/45">{help}</p>}<input type="hidden" name={`${name}.__items`} value={JSON.stringify(items)} />{items.map((id, i) => <div key={id} className="min-w-0 space-y-2 border border-white/15 p-2 sm:p-3"><AdminFieldInput name={`${name}.${id}`} shape={shape} method={method} title={`Item ${i + 1}`} /><Button type="button" size="sm" variant="ghost" onClick={() => setItems(items.filter(v => v !== id))} aria-label={`Remove ${title} item ${i + 1}`}>Remove</Button></div>)}<Button type="button" size="sm" variant="outline" onClick={() => setItems([...items, nextId.current++])}>Add item</Button></fieldset>;
}
