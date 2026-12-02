import { StrKey } from "@stellar/stellar-sdk";

export type AdminField = string | { fields: Record<string, AdminField> } | { variants: Record<string, AdminField[]> } | { list: AdminField } | { bytes: number };
export const fieldLabel = (name: string): string => ({ max_ltv_bps: "Maximum loan-to-value", liquidation_threshold_bps: "Liquidation threshold", timestamp: "Observation time", threshold: "Threshold", price: "Oracle price" }[name] ?? name.replaceAll("_", " ").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, c => c.toUpperCase()));

export function validateAdminValue(shape: AdminField, value: unknown, path: string): unknown {
  const fail = (message: string): never => { throw new Error(`${fieldLabel(path)}: ${message}`); };
  if (shape === "bytes" || (typeof shape === "object" && "bytes" in shape)) {
    if (typeof value !== "string") return fail("enter base64-encoded bytes.");
    try {
      const decoded = atob(value);
      if (btoa(decoded) !== value) return fail("enter canonical base64.");
      if (typeof shape === "object" && decoded.length !== shape.bytes) return fail(`requires exactly ${shape.bytes} bytes.`);
    } catch { return fail("enter valid base64 with the required byte length."); }
    return value;
  }
  if (typeof shape === "object") {
    if ("list" in shape) {
      if (!Array.isArray(value)) return fail("enter a JSON array.");
      return value.map((v, i) => validateAdminValue(shape.list, v, `${path}[${i}]`));
    }
    if (!value || typeof value !== "object" || Array.isArray(value)) return fail("enter an object.");
    const obj = value as Record<string, unknown>;
    if ("fields" in shape) {
      if (Object.keys(obj).some(k => !(k in shape.fields))) return fail("contains an unknown field.");
      return Object.fromEntries(Object.entries(shape.fields).map(([k, s]) => [k, validateAdminValue(s, obj[k], k)]));
    }
    if (typeof obj.tag !== "string" || !Object.hasOwn(shape.variants, obj.tag)) return fail("choose a valid option.");
    const types = shape.variants[obj.tag];
    const values = obj.values ?? [];
    if (!Array.isArray(values) || values.length !== types.length) return fail("check the option's values.");
    return { tag: obj.tag, values: types.map((s, i) => validateAdminValue(s, values[i], `${path}.${obj.tag}[${i}]`)) };
  }
  const text = typeof value === "string" ? value.trim() : typeof value === "number" && Number.isSafeInteger(value) ? String(value) : "";
  if (!text) return fail("enter a value.");
  if (shape === "symbol" && !/^[a-zA-Z0-9_]{1,32}$/.test(text)) return fail("use 1–32 letters, numbers or underscores.");
  if (shape === "address" && !StrKey.isValidEd25519PublicKey(text) && !StrKey.isValidContract(text)) return fail("enter a valid Stellar wallet or contract address.");
  if (/^[ui](32|64|128)$/.test(shape)) {
    if (!/^-?(0|[1-9]\d*)$/.test(text)) return fail("enter a whole number without decimals.");
    // Large integers must remain strings, including inside advanced JSON.
    if (shape !== "u32" && shape !== "i32" && typeof value !== "string") return fail("wrap large integers in quotes to preserve precision.");
    const bits = BigInt(shape.slice(1));
    const signed = shape.startsWith("i");
    const n = BigInt(text);
    const max = (BigInt(1) << (signed ? bits - BigInt(1) : bits)) - BigInt(1);
    const min = signed ? -(BigInt(1) << (bits - BigInt(1))) : BigInt(0);
    if (n < min || n > max) return fail(`value is outside the ${shape} range.`);
    return bits === BigInt(32) ? Number(text) : text;
  }
  return text;
}

export function readAdminField(shape: AdminField, data: FormData, path: string): unknown {
  if (typeof shape === "object" && "fields" in shape) return Object.fromEntries(Object.entries(shape.fields).map(([k, s]) => [k, readAdminField(s, data, `${path}.${k}`)]));
  if (typeof shape === "object" && "list" in shape && data.has(`${path}.__items`)) {
    const ids: string[] = JSON.parse(String(data.get(`${path}.__items`)));
    return ids.map(id => readAdminField(shape.list, data, `${path}.${id}`));
  }
  if (typeof shape === "object" && "variants" in shape && data.has(`${path}.__tag`)) {
    const tag = String(data.get(`${path}.__tag`));
    if (!Object.hasOwn(shape.variants, tag)) throw new Error(`${fieldLabel(path)}: choose a valid option.`);
    return { tag, values: shape.variants[tag].map((s, i) => readAdminField(s, data, `${path}.${tag}.${i}`)) };
  }
  let value = String(data.get(path) ?? "").trim();
  if (shape === "bytes" || (typeof shape === "object" && "bytes" in shape)) {
    if (data.get(`${path}.__encoding`) === "hex") {
      value = value.replace(/^0x/i, "");
      if (!/^(?:[a-fA-F0-9]{2})+$/.test(value)) throw new Error(`${fieldLabel(path)}: enter complete hexadecimal byte pairs.`);
      value = btoa(value.match(/../g)!.map(v => String.fromCharCode(parseInt(v, 16))).join(""));
    }
    return validateAdminValue(shape, value, path);
  }
  if (typeof shape === "string") return validateAdminValue(shape, value, path);
  if ("variants" in shape && Object.values(shape.variants).every(v => !v.length)) return validateAdminValue(shape, { tag: value }, path);
  let parsed: unknown;
  try { parsed = JSON.parse(value); } catch { throw new Error(`${fieldLabel(path)}: enter valid JSON.`); }
  return validateAdminValue(shape, parsed, path);
}

export function reviewAdminArgs(args: Record<string, unknown>, prefix = ""): { label: string; value: string }[] {
  return Object.entries(args).flatMap(([k, v]) => {
    const label = prefix + fieldLabel(k);
    if (v && typeof v === "object" && !Array.isArray(v) && !("tag" in v)) return reviewAdminArgs(v as Record<string, unknown>, label + " · ");
    const value = v && typeof v === "object" && "tag" in v && (! ("values" in v) || (Array.isArray(v.values) && !v.values.length))
      ? fieldLabel(String(v.tag)) : v && typeof v === "object" ? JSON.stringify(v, null, 2) : String(v);
    return [{ label, value: k.endsWith("_bps") ? `${Number(v) / 100}% (${value} bps)` : value }];
  });
}

/** Contract-specific constraints that can be checked without reading chain state. */
export function validateAdminArgs(method: string, args: Record<string, unknown>) {
  if (method === "set_redstone_config") {
    const signers = args.signers as string[];
    const threshold = args.threshold as number;
    if (!signers.length || signers.some(s => atob(s).length !== 20)) throw new Error("Each RedStone signer must be a 20-byte address.");
    if (new Set(signers).size !== signers.length) throw new Error("Remove duplicate RedStone signers.");
    if (threshold < 1 || threshold > Math.min(signers.length, 255)) throw new Error("Signature threshold must be between 1 and the number of signers (maximum 255).");
  }
  if (method === "set_price_sources" && !(args.sources as unknown[]).length) throw new Error("Add at least one price source.");
  if (method === "write_prices" && (!(args.feed_ids as unknown[]).length || !args.payload)) throw new Error("Add feed IDs and a signed payload.");
}
