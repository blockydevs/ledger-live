import invariant from "invariant";
import type { Balance } from "@ledgerhq/coin-module-framework/api/types";
import type { AleoCoinConfig } from "../types";
import { apiClient } from "../network/api";
import { parseMicrocredits } from "./utils";

function toBalances(microcreditsU64: string | null): Balance[] {
  if (!microcreditsU64) {
    return [];
  }

  const microcredits = parseMicrocredits(microcreditsU64);

  return [
    {
      asset: { type: "native" },
      value: BigInt(microcredits),
    },
  ];
}

export async function getPublicBalance(
  config: AleoCoinConfig,
  address: string,
): Promise<Balance[]> {
  const microcreditsU64 = await apiClient.getAccountBalance(config, address);

  return toBalances(microcreditsU64);
}

export async function getPublicBalanceWithHeight(
  config: AleoCoinConfig,
  address: string,
): Promise<{ balances: Balance[]; height: number }> {
  const response = await apiClient.getAccountBalanceWithHeight(config, address);
  invariant(typeof response?.height === "number", "aleo: balance response has no height");

  return { balances: toBalances(response.data), height: response.height };
}
