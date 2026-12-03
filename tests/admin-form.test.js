import assert from "node:assert/strict";
import { test } from "node:test";
import { Keypair } from "@stellar/stellar-sdk";
import { readAdminField, validateAdminValue, reviewAdminArgs } from "../lib/protocol/admin-form";

test("admin forms preserve integer precision and reject out-of-range or malformed values", () => {
  const exact = "9007199254740993123";
  assert.equal(validateAdminValue("i128", exact, "price"), exact);
  assert.throws(() => validateAdminValue("u64", 100, "timestamp"), /quotes/);
  for (const value of ["", "1.2", "-1", "4294967296", "NaN"]) assert.throws(() => validateAdminValue("u32", value, "decimals"));
  assert.equal(validateAdminValue("u32", "4294967295", "decimals"), 4294967295);
  assert.throws(() => validateAdminValue("i128", (BigInt(2) ** BigInt(127)).toString(), "price"));
  assert.throws(() => validateAdminValue("address", "Ginvalid", "asset"));
  const address = Keypair.random().publicKey();
  assert.equal(validateAdminValue("address", address, "feeder"), address);
});

test("guided fields serialize nested collateral settings and enum selections", () => {
  const data = new FormData();
  data.set("config.max_ltv_bps", "7500");
  data.set("config.token_decimals", "7");
  data.set("operation", "Borrow");
  assert.deepEqual(readAdminField({fields:{max_ltv_bps:"u32",token_decimals:"u32"}}, data, "config"), {max_ltv_bps:7500,token_decimals:7});
  assert.deepEqual(readAdminField({variants:{Borrow:[]}}, data, "operation"), {tag:"Borrow",values:[]});
  assert.deepEqual(reviewAdminArgs({config:{max_ltv_bps:7500}}), [{label:"Config · Maximum loan-to-value",value:"75% (7500 bps)"}]);
});

test("advanced provider configuration validates nested variants before signing", () => {
  const shape = {list:{variants:{Reflector:[{variants:{Other:["symbol"]}}]}}};
  const value = [{tag:"Reflector",values:[{tag:"Other",values:["USD"]}]}];
  const data = new FormData();
  data.set("sources", JSON.stringify(value));
  assert.deepEqual(readAdminField(shape, data, "sources"), value);
  data.set("sources", "not JSON");
  assert.throws(() => readAdminField(shape, data, "sources"), /valid JSON/);
  assert.throws(() => validateAdminValue(shape, [{tag:"Reflector",values:[]}], "sources"));
});

test("guided source lists preserve order, removed rows, and nested union values", () => {
  const shape = {list:{variants:{RedStone:[{variants:{MultiFeed:["string","u32"]}}],Reflector:[{variants:{Other:["symbol"]}}]}}};
  const data = new FormData();
  for (const [key, value] of Object.entries({"sources.__items":"[2,0]", "sources.2.__tag":"RedStone", "sources.2.RedStone.0.__tag":"MultiFeed", "sources.2.RedStone.0.MultiFeed.0":"BTC", "sources.2.RedStone.0.MultiFeed.1":"8", "sources.0.__tag":"Reflector", "sources.0.Reflector.0.__tag":"Other", "sources.0.Reflector.0.Other.0":"BTC", "sources.1.__tag":"invalid-removed-row"})) data.set(key,value);
  assert.deepEqual(readAdminField(shape,data,"sources"), [{tag:"RedStone",values:[{tag:"MultiFeed",values:["BTC",8]}]}, {tag:"Reflector",values:[{tag:"Other",values:["BTC"]}]}]);
});

test("hash and signer inputs convert hex to wire base64 and enforce lengths and thresholds", async () => {
  const {validateAdminArgs} = await import("../lib/protocol/admin-form");
  const data = new FormData();
  data.set("wasm_hash.__encoding","hex"); data.set("wasm_hash","0x" + "ab".repeat(32));
  assert.equal(readAdminField({bytes:32},data,"wasm_hash"), Buffer.alloc(32,171).toString("base64"));
  data.set("wasm_hash","ab"); assert.throws(() => readAdminField({bytes:32},data,"wasm_hash"));
  data.set("wasm_hash","abc"); assert.throws(() => readAdminField({bytes:32},data,"wasm_hash"));
  assert.throws(() => validateAdminValue("symbol","not a symbol","reason"));
  const signer = Buffer.alloc(20,1).toString("base64");
  validateAdminArgs("set_redstone_config",{signers:[signer],threshold:1});
  assert.throws(() => validateAdminArgs("set_redstone_config",{signers:[signer],threshold:2}));
  assert.throws(() => validateAdminArgs("set_redstone_config",{signers:[signer,signer],threshold:1}));
  assert.throws(() => validateAdminArgs("set_redstone_config",{signers:["AA=="],threshold:1}));
});

test("all management actions exist in bindings, have descriptions, and encode guided values", async () => {
  const {adminActions} = await import("../lib/protocol/admin");
  const {adminDescriptions} = await import("../lib/protocol/admin-descriptions");
  const {protocol} = await import("../lib/stellar/server/protocol");
  const {decode} = await import("../lib/stellar/server/wire");
  const {Spec} = await import("@stellar/stellar-sdk/contract");
  const bindings = (await import("../lib/stellar/server/specifications.json")).default;
  const address = Keypair.random().publicKey();
  function fill(shape, data, path) {
    if (typeof shape === "string") { data.set(path,shape === "address" ? address : shape === "bytes" ? "AA==" : /^[ui]\d+$/.test(shape) ? "1" : "BTC"); return; }
    if (shape.bytes) { data.set(path,Buffer.alloc(shape.bytes).toString("base64")); return; }
    if (shape.fields) { for(const [k,s] of Object.entries(shape.fields)) fill(s,data,`${path}.${k}`); return; }
    if (shape.list) { data.set(`${path}.__items`,"[0]"); fill(shape.list,data,`${path}.0`); return; }
    const [tag, types] = Object.entries(shape.variants)[0]; data.set(`${path}.__tag`,tag); types.forEach((s,i) => fill(s,data,`${path}.${tag}.${i}`));
  }
  for (const [name, actions] of Object.entries(adminActions)) {
    const contract = protocol({ ORACLE_ADAPTER_SPEC_VERSION: "2" }).contracts.find(c => c.name === name);
    const spec = new Spec(name === "oracle-adapter" ? (await import("../lib/stellar/server/oracle-v2.json")).default : bindings[name]);
    assert.ok(actions.includes("set_admin"));
    const management = contract.methods.filter(m => /^(set_|add_|remove_|pause|unpause|upgrade$|finalize_upgrade$|migrate|write_prices$)/.test(m.method));
    for (const m of management) assert.ok(actions.includes(m.method), `Missing management action ${name}.${m.method}`);
    for (const method of actions) {
      const action = contract.methods.find(m => m.method === method);
      assert.equal(action?.action,"prepare",`${name}.${method}`);
      assert.ok(adminDescriptions[method],method);
      const data = new FormData(); const args = {};
      for(const [key,shape] of Object.entries(action.args)) { fill(shape,data,key); args[key] = readAdminField(shape,data,key); }
      assert.doesNotThrow(() => spec.funcArgsToScVals(method,decode({fields:action.args},args,"args")),`${name}.${method}`);
    }
  }
});
