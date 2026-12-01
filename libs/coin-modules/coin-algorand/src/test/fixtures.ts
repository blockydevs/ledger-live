import type { TokenCurrency } from "@ledgerhq/ledger-wallet-framework/types";

export const SENDER = "ZC3HFULMJF53BF5ER4E2TTGPBRGH2Y4RVS32JZ6NH4RW7LN67HCE6UBS3Q";

export const ASSET_ID = "312769";

export const ASA_TOKEN = {
  type: "TokenCurrency",
  id: `algorand/asa/${ASSET_ID}`,
  contractAddress: ASSET_ID,
  parentCurrencyId: "algorand",
  tokenType: "asa",
  name: "Test ASA",
  ticker: "TASA",
  units: [{ name: "TASA", code: "TASA", magnitude: 6 }],
} as unknown as TokenCurrency;
