import BigNumber from "bignumber.js";
import {
  ALGORAND_MIN_ACCOUNT_BALANCE,
  computeAlgoMaxSpendable,
  isAmountValid,
  recipientHasAsset,
} from "./bridgeLogic";
import { setCoinConfig } from "./config";
import { computeMaxSpendable } from "./logic/common";
import { getBalance } from "./logic/getBalance";
import { getAccount } from "./network";
import { mockAlgorandConfig, mockAlgorandContext } from "./test/context";
import { buildNetworkAccount, FUNDED_RECIPIENT, SENDER, UNFUNDED_RECIPIENT } from "./test/fixtures";

jest.mock("./network", () => ({ getAccount: jest.fn() }));

const mockGetAccount = getAccount as jest.Mock;

const getLegacyMaxSpendable = (balance: number, nbAssets: number) => {
  const maxSpendable = computeAlgoMaxSpendable({
    accountBalance: new BigNumber(balance),
    nbAccountAssets: nbAssets,
    mode: "send",
  });

  return BigInt(maxSpendable.toFixed());
};

describe("bridgeLogic", () => {
  beforeEach(() => {
    setCoinConfig(() => mockAlgorandConfig);
    mockGetAccount.mockReset();
  });

  describe("recipientHasAsset", () => {
    it("returns true when the recipient holds the asset", async () => {
      mockGetAccount.mockResolvedValue(
        buildNetworkAccount(FUNDED_RECIPIENT, { assets: ["312769"] }),
      );

      expect(await recipientHasAsset(FUNDED_RECIPIENT, "312769")).toBe(true);
    });

    it("returns false when the recipient did not opt in the asset", async () => {
      mockGetAccount.mockResolvedValue(buildNetworkAccount(FUNDED_RECIPIENT, { assets: ["1"] }));

      expect(await recipientHasAsset(FUNDED_RECIPIENT, "312769")).toBe(false);
    });

    it("reads the recipient from the configured node", async () => {
      mockGetAccount.mockResolvedValue(buildNetworkAccount(FUNDED_RECIPIENT));

      await recipientHasAsset(FUNDED_RECIPIENT, "312769");

      expect(mockGetAccount).toHaveBeenCalledWith(mockAlgorandConfig, FUNDED_RECIPIENT);
    });
  });

  describe("isAmountValid", () => {
    it("accepts any amount for a recipient that already holds funds", async () => {
      mockGetAccount.mockResolvedValue(buildNetworkAccount(FUNDED_RECIPIENT));

      expect(await isAmountValid(FUNDED_RECIPIENT, new BigNumber(1))).toBe(true);
    });

    it("rejects an amount below the minimum account balance for an unfunded recipient", async () => {
      mockGetAccount.mockResolvedValue(buildNetworkAccount(UNFUNDED_RECIPIENT, { balance: "0" }));

      expect(
        await isAmountValid(UNFUNDED_RECIPIENT, new BigNumber(ALGORAND_MIN_ACCOUNT_BALANCE - 1)),
      ).toBe(false);
    });

    it("accepts the minimum account balance for an unfunded recipient", async () => {
      mockGetAccount.mockResolvedValue(buildNetworkAccount(UNFUNDED_RECIPIENT, { balance: "0" }));

      expect(
        await isAmountValid(UNFUNDED_RECIPIENT, new BigNumber(ALGORAND_MIN_ACCOUNT_BALANCE)),
      ).toBe(true);
    });
  });

  describe("computeAlgoMaxSpendable", () => {
    it.each([
      ["send", 0, "900000"],
      ["send", 2, "700000"],
      ["optIn", 2, "600000"],
    ] as const)(
      "keeps the base reserve for a %s with %i assets",
      (mode, nbAccountAssets, expected) => {
        const spendable = computeAlgoMaxSpendable({
          accountBalance: new BigNumber(1000000),
          nbAccountAssets,
          mode,
        });

        expect(spendable.toString()).toBe(expected);
      },
    );

    it("never goes below zero", () => {
      const spendable = computeAlgoMaxSpendable({
        accountBalance: new BigNumber(50000),
        nbAccountAssets: 3,
        mode: "send",
      });

      expect(spendable.toString()).toBe("0");
    });
  });

  describe("native send-max parity between the legacy bridge and the api logic", () => {
    const accounts = [
      [1000000, 0],
      [1000000, 2],
      [100000, 0],
      [200000, 1],
      [50000, 0],
      [100000, 1],
      [0, 0],
    ] as const;

    it.each(accounts)(
      "computeMaxSpendable equals the legacy figure for a balance of %i with %i assets",
      (balance, nbAssets) => {
        expect(computeMaxSpendable(BigInt(balance), nbAssets)).toBe(
          getLegacyMaxSpendable(balance, nbAssets),
        );
      },
    );

    it.each(accounts)(
      "getBalance leaves the legacy figure unlocked for a balance of %i with %i assets",
      async (balance, nbAssets) => {
        mockGetAccount.mockResolvedValue(
          buildNetworkAccount(SENDER, {
            balance: String(balance),
            assets: Array.from({ length: nbAssets }, (_, index) => String(index + 1)),
          }),
        );

        const balances = await getBalance(mockAlgorandContext, SENDER);
        const native = balances[0];

        expect(native.value - (native.locked ?? 0n)).toBe(getLegacyMaxSpendable(balance, nbAssets));
      },
    );
  });
});
