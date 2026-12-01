import type { Context, CurrencyConfig } from "@ledgerhq/coin-module-framework/config";

export type AlgorandConfig = {
  node: string;
  indexer: string;
};

export type AlgorandCoinConfig = CurrencyConfig & AlgorandConfig;

/** The {@link Context} threaded through the coin-algorand api layer (ADR-019). */
export type AlgorandContext = Context<AlgorandCoinConfig>;

export const algorandDefaults = {
  algorand: {
    status: {
      type: "active",
      features: [{ id: "blockchain_txs", status: "active" }],
    },
    name: "Algorand",
    unit: { name: "ALGO", code: "ALGO", magnitude: 6 },
    node: "https://algorand.coin.ledger.com/ps2/v2",
    indexer: "https://algorand.coin.ledger.com/idx2/v2",
  },
} satisfies Record<string, CurrencyConfig & Partial<AlgorandCoinConfig>>;
