"use client";

import { appConfig } from "@/lib/config";
import { createHttpClient } from "./http/adapter";
import { createMockClient } from "./mock/adapter";
import { adoptConnectedUser } from "./mock/store";
import type { CollateralPurchaseQuote } from "./types";

function demoClient() {
  const mock = createMockClient();
  return { ...mock,
    marketplace: {
      async quote(user: string): Promise<CollateralPurchaseQuote | null> {
        if (!(await mock.engine.isLiquidatable(user))) return null;
        const payment = await mock.engine.calculatePartialRepayment(user);
        if (payment <= 0) return null;
        return {
          maxRepayRaw: String(payment),
          payment,
          bonus: await mock.engine.calculateBonus(payment),
        };
      },
      buy: (buyer: string, user: string, quote: CollateralPurchaseQuote) =>
        mock.engine.liquidate(buyer, user, Number(quote.maxRepayRaw)),
    },
    setAccount(user: string | null) { if (user) adoptConnectedUser(user); },
    vault: {
      isWithdrawalSafe: (u: string, s: string, a: string) => mock.vault.isWithdrawalSafe(u, s, Number(a)),
      deposit: (u: string, s: string, a: string) => mock.vault.deposit(u, s, Number(a)),
      withdraw: (u: string, s: string, a: string) => mock.vault.withdraw(u, s, Number(a)),
    },
    pool: {
      supply: (u: string, a: string) => mock.pool.supply(u, Number(a)),
      withdrawLiquidity: (u: string, a: string) => mock.pool.withdrawLiquidity(u, Number(a)),
      borrow: (u: string, s: string, a: string) => mock.pool.borrow(u, s, Number(a)),
      repay: (u: string, a: string) => mock.pool.repay(u, Number(a)),
    },
  };
}

export const protocol = appConfig.dataSource === "mock" ? demoClient() : createHttpClient();
export const { vault, pool } = protocol;
