import { test, expect } from "bun:test";
import { Account, Contract, Keypair, Networks, TransactionBuilder, StrKey, nativeToScVal } from "@stellar/stellar-sdk";
import { protocol } from "../lib/stellar/server/protocol";
import { transactionRecord, activityEvent } from "../lib/stellar/server/history";
import { storageScope } from "../lib/db/storage";

const user = Keypair.random();
const contract = StrKey.encodeContract(Buffer.alloc(32, 7));
const deployment = protocol({ LENDING_POOL_ID: contract });
function transaction(id = contract) {
  return new TransactionBuilder(new Account(user.publicKey(), "0"), { fee: "100", networkPassphrase: Networks.TESTNET })
    .addOperation(new Contract(id).call("supply", nativeToScVal(user.publicKey(), { type: "address" }), nativeToScVal(BigInt("9007199254740993123"), { type: "i128" })))
    .setTimeout(30).build();
}
test("history derives source, method and exact amounts from the envelope", () => {
  const tx = transaction();
  const row = transactionRecord(deployment, tx, "success", 100);
  expect(row?.hash).toBe(Buffer.from(tx.hash()).toString("hex"));
  expect(row?.wallet).toBe(user.publicKey());
  expect(row?.args.amount).toBe("9007199254740993123");
  expect(row?.confirmed_at).toBe("1970-01-01T00:01:40.000Z");
  expect(activityEvent(row, []).amount).toBeUndefined();
  expect(activityEvent(row, []).type).toBe("Supplied");
});
test("unrelated contracts cannot be indexed as protocol transactions", () => {
  expect(transactionRecord(deployment, transaction(StrKey.encodeContract(Buffer.alloc(32, 8))), "success")).toBeNull();
});
test("storage namespaces differ across networks and contracts", () => {
  expect(storageScope(deployment)).not.toBe(storageScope(protocol({ LENDING_POOL_ID: contract, STELLAR_NETWORK_PASSPHRASE: Networks.PUBLIC })));
  expect(storageScope(deployment)).not.toBe(storageScope(protocol({ LENDING_POOL_ID: StrKey.encodeContract(Buffer.alloc(32, 9)) })));
});
