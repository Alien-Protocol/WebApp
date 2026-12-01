import { Address, xdr } from "@stellar/stellar-sdk";
import type { Spec } from "@stellar/stellar-sdk/contract";

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export function invalid(message: string): never { throw new ApiError(400, message); }
export function record(value: unknown, path: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) invalid(path + " must be an object");
  return value as Record<string, unknown>;
}

// The same description drives both the public catalog and the JSON-to-contract conversion.
type Shape = string | { list: Shape } | { map: [Shape, Shape] } | { fields: Fields }
  | { variants: Record<string, Shape[]> } | { bytes: number } | { optional: Shape };
type Fields = { [name: string]: Shape };

export function shape(spec: Spec, type: xdr.ScSpecTypeDef): Shape {
  switch (type.type) {
    case "scSpecTypeBytesN": return { bytes: type.bytesN.n };
    case "scSpecTypeVec": return { list: shape(spec, type.vec.elementType) };
    case "scSpecTypeMap": return { map: [shape(spec, type.map.keyType), shape(spec, type.map.valueType)] };
    case "scSpecTypeOption": return { optional: shape(spec, type.option.valueType) };
    case "scSpecTypeUdt": {
      const entry = spec.findEntry(type.udt.name.toString());
      if (entry.type === "scSpecEntryUdtStructV0") {
        return { fields: fields(spec, entry.udtStructV0.fields) };
      }
      if (entry.type !== "scSpecEntryUdtUnionV0") throw new Error("Unsupported contract type");
      const variants = entry.udtUnionV0.cases.map(c => c.type === "scSpecUdtUnionCaseVoidV0"
        ? [c.voidCase.name.toString(), []]
        : [c.tupleCase.name.toString(), c.tupleCase.type.map(t => shape(spec, t))]);
      return { variants: Object.fromEntries(variants) };
    }
    default: return type.type.slice("scSpecType".length).toLowerCase();
  }
}

export function fields(spec: Spec, entries: { name: unknown; type: xdr.ScSpecTypeDef }[]): Fields {
  return Object.fromEntries(entries.map(e => [String(e.name), shape(spec, e.type)]));
}

function base64(v: unknown, path: string) {
  if (typeof v !== "string" || Buffer.from(v, "base64").toString("base64") !== v)
    invalid(path + " must be canonical base64");
  return Buffer.from(v, "base64");
}

export function decode(s: Shape, v: unknown, path: string): unknown {
  if (typeof s === "object") {
    if ("optional" in s) return v == null ? undefined : decode(s.optional, v, path);
    if ("fields" in s) {
      const obj = record(v, path);
      for (const key of Object.keys(obj)) if (!Object.hasOwn(s.fields, key)) invalid("Unknown field " + path + "." + key);
      return Object.fromEntries(Object.entries(s.fields).map(([k,t]) => [k, decode(t, obj[k], path + "." + k)]));
    }
    if ("list" in s || "map" in s) {
      if (!Array.isArray(v)) invalid(path + " must be an array");
      return v.map((item, i) => {
        const at = path + "[" + i + "]";
        if ("list" in s) return decode(s.list, item, at);
        if (!Array.isArray(item) || item.length !== 2) invalid(at + " must be a [key,value] pair");
        return s.map.map((t,j) => decode(t,item[j],at));
      });
    }
    if ("variants" in s) {
      const obj = record(v, path);
      if (typeof obj.tag !== "string" || !Object.hasOwn(s.variants, obj.tag)) invalid(path + " has an invalid tag");
      const types = s.variants[obj.tag];
      const values = obj.values ?? [];
      if (!Array.isArray(values) || values.length !== types.length) invalid(path + " has invalid variant values");
      return { tag: obj.tag, values: types.map((t,i) => decode(t,values[i],path + ".values[" + i + "]")) };
    }
    const buf = base64(v,path);
    if (buf.length !== s.bytes) invalid(path + " requires " + s.bytes + " bytes");
    return buf;
  }
  switch (s) {
    case "address":
      if (typeof v !== "string") invalid(path + " requires a Stellar address");
      try { return Address.fromString(v); } catch { invalid(path + " requires a Stellar address"); }
    case "bytes": return base64(v,path);
    case "val":
      try { return xdr.ScVal.fromXDR(base64(v,path)); } catch { invalid(path + " requires base64 ScVal XDR"); }
    case "symbol": case "string":
      if (typeof v !== "string") invalid(path + " requires a string");
      return v;
    case "u32": case "i32":
      if (typeof v !== "number" || !Number.isSafeInteger(v)) invalid(path + " requires an integer");
      return v;
    case "u64": case "u128": case "i64": case "i128":
      if (typeof v !== "string" || !/^-?(0|[1-9]\d*)$/.test(v) || v.length > 40)
        invalid(path + " requires a decimal integer string");
      return BigInt(v);
    default: throw new Error("Unsupported binding input type " + s);
  }
}

export function jsonValue(value: unknown): unknown {
  if (value == null) return null;
  if (typeof value === "bigint") return value.toString();
  if (value instanceof Uint8Array) return Buffer.from(value).toString("base64");
  if (value instanceof Address) return value.toString();
  if (value instanceof Map) return Array.from(value, ([k,v]) => [jsonValue(k), jsonValue(v)]);
  if (Array.isArray(value)) return value.map(jsonValue);
  if (typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k,v]) => [k,jsonValue(v)]));
  return value;
}
