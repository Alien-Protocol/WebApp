"use client";

import { appConfig } from "@/lib/config";
import { createHttpClient } from "./http/adapter";
import { createMockClient } from "./mock/adapter";
import { adoptConnectedUser } from "./mock/store";

function demoClient() {
  const mock = createMockClient();
  return { ...mock, setAccount(user: string | null) { if (user) adoptConnectedUser(user); },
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
