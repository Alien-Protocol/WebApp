"use client";

import { cancelTxSign, confirmTxSign, useTx } from "@/context/TxContext";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { truncateAddress } from "@/lib/format";
import { cn } from "@/lib/utils";

export function TxModal() {
  const { open, phase, request, error, txHash, expertUrl, close } = useTx();
  if (!request) return null;

  const busy = phase === "signing" || phase === "pending";

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && phase === "idle") cancelTxSign();
        else if (!next && !busy) close();
      }}
    >
      <DialogContent showCloseButton={false} className="gap-0 sm:max-w-md" onPointerDownOutside={e => { if (busy) e.preventDefault(); }} onEscapeKeyDown={e => { if (busy) e.preventDefault(); }}>
        <DialogHeader>
          <p className="font-orbitron text-[11px] font-semibold uppercase tracking-[0.22em] text-white/55">
            {phase === "success" ? "Transaction complete" : phase === "error" ? "Transaction needs attention" : "Review transaction"}
          </p>
          <DialogTitle className="mt-2 font-orbitron text-lg font-semibold tracking-wide text-white">
            {request.title}
          </DialogTitle>
          <DialogDescription className="mt-2 break-words text-sm leading-relaxed text-white/60">
            {request.detail}
          </DialogDescription>
        </DialogHeader>

        <div aria-live="polite" className="mt-5 space-y-2 border border-white/25 bg-white/[0.03] p-3 text-sm">
          <Row
            k="Status"
            v={
              phase === "idle"
                ? "Awaiting signature"
                : phase === "signing"
                  ? "Signing with wallet…"
                  : phase === "pending"
                    ? "Waiting for confirmation…"
                    : phase === "success"
                      ? "Confirmed"
                      : txHash ? "Check transaction status" : "Failed"
            }
          />
          {phase === "error" && expertUrl ? <a href={expertUrl} target="_blank" rel="noreferrer">Check on Stellar Expert ↗</a> : null}
          {txHash ? <Row k="Tx" v={truncateAddress(txHash, 8, 8)} /> : null}
          {error ? <p role="alert" className="break-words text-sm text-red-300">{error}</p> : null}
        </div>

        <DialogFooter className="mt-5 mx-0 mb-0 rounded-none border-0 bg-transparent p-0 sm:justify-start">
          {phase === "idle" ? (
            <>
              <Button type="button" onClick={() => confirmTxSign()}>
                Sign with wallet
              </Button>
              <Button type="button" variant="outline" onClick={() => cancelTxSign()}>
                Cancel
              </Button>
            </>
          ) : null}
          {busy ? (
            <Button type="button" disabled>
              {phase === "signing" ? "Signing…" : "Pending…"}
            </Button>
          ) : null}
          {phase === "success" ? (
            <>
              {expertUrl ? (
                <Button type="button" variant="outline" asChild>
                  <a href={expertUrl} target="_blank" rel="noreferrer">
                    View on Stellar Expert ↗
                  </a>
                </Button>
              ) : null}
              <Button type="button" onClick={close}>
                Done
              </Button>
            </>
          ) : null}
          {phase === "error" ? (
            <Button type="button" onClick={close}>
              Close
            </Button>
          ) : null}
        </DialogFooter>
        <p className="mt-4 text-[11px] text-white/35">
          {phase === "idle" ? "Review the amount, then sign with your wallet." : phase === "signing" ? "Open your wallet to approve or reject the request." : phase === "pending" ? "Your transaction was submitted. Waiting for the network to confirm it." : phase === "success" ? "Your balances will update shortly." : txHash ? "Check the transaction status before trying again." : "Review the message above before trying again."}
        </p>
      </DialogContent>
    </Dialog>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="text-white/40">{k}</span>
      <span className={cn("tabular-nums text-white/85")}>{v}</span>
    </div>
  );
}
