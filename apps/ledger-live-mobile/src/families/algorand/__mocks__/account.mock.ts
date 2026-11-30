import { genAccount } from "@ledgerhq/ledger-wallet-framework/mocks/account";
import type { AlgorandAccount } from "@ledgerhq/live-common/families/algorand/types";
import { algorandCurrency } from "./currency.mock";

export const ALGORAND_ACCOUNT: AlgorandAccount = {
  ...genAccount("algorand-1", { currency: algorandCurrency }),
  algorandResources: { nbAssets: 0 },
};
