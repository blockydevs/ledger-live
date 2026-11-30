import { Balance, TransactionIntent } from "@ledgerhq/coin-module-framework/api/types";
import BigNumber from "bignumber.js";
import * as network from "../network";
import type { AlgorandMemo } from "../types";
import { computeMinimumBalance } from "./common";
import { validateIntent } from "./validateIntent";
import { mockAlgorandContext } from "../test/context";

jest.mock("../network");
jest.mock("algosdk", () => ({
  isValidAddress: jest.fn().mockReturnValue(true),
}));

const mockGetAccount = network.getAccount as jest.MockedFunction<typeof network.getAccount>;

describe("validateIntent", () => {
  const validSender = "SENDER_ADDRESS_AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
  const validRecipient = "RECIPIENT_ADDRESS_BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB";

  const defaultBalances: Balance[] = [
    {
      value: 10000000n, // 10 ALGO
      asset: { type: "native" },
      locked: 100000n, // 0.1 ALGO minimum
    },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    mockGetAccount.mockResolvedValue({
      balance: new BigNumber("1000000"),
      assets: [],
    });
  });

  describe("recipient validation", () => {
    it("should error when recipient is empty", async () => {
      const intent: TransactionIntent<AlgorandMemo> = {
        sender: validSender,
        recipient: "",
        amount: 1000000n,
        asset: { type: "native" },
        useAllAmount: false,
      };

      const result = await validateIntent(mockAlgorandContext, intent, defaultBalances);

      expect(result.errors.recipient).not.toBeUndefined();
      expect(result.errors.recipient?.message).toBe("RecipientRequired");
    });

    it("should error when sender equals recipient", async () => {
      const intent: TransactionIntent<AlgorandMemo> = {
        sender: validSender,
        recipient: validSender,
        amount: 1000000n,
        asset: { type: "native" },
        useAllAmount: false,
      };

      const result = await validateIntent(mockAlgorandContext, intent, defaultBalances);

      expect(result.errors.recipient).not.toBeUndefined();
      expect(result.errors.recipient?.message).toBe("InvalidAddressBecauseDestinationIsAlsoSource");
    });
  });

  describe("amount validation", () => {
    it("should error when amount is 0 and not useAllAmount", async () => {
      const intent: TransactionIntent<AlgorandMemo> = {
        sender: validSender,
        recipient: validRecipient,
        amount: 0n,
        asset: { type: "native" },
        useAllAmount: false,
      };

      const result = await validateIntent(mockAlgorandContext, intent, defaultBalances);

      expect(result.errors.amount).not.toBeUndefined();
      expect(result.errors.amount?.message).toBe("AmountRequired");
    });

    it("should error when amount exceeds spendable balance", async () => {
      const intent: TransactionIntent<AlgorandMemo> = {
        sender: validSender,
        recipient: validRecipient,
        amount: 100000000n, // 100 ALGO
        asset: { type: "native" },
        useAllAmount: false,
      };

      const result = await validateIntent(mockAlgorandContext, intent, defaultBalances, {
        value: 1000n,
      });

      expect(result.errors.amount).not.toBeUndefined();
      expect(result.errors.amount?.message).toBe("NotEnoughBalance");
    });

    it("should calculate max spendable when useAllAmount is true", async () => {
      const intent: TransactionIntent<AlgorandMemo> = {
        sender: validSender,
        recipient: validRecipient,
        amount: 0n,
        asset: { type: "native" },
        useAllAmount: true,
      };

      const result = await validateIntent(mockAlgorandContext, intent, defaultBalances, {
        value: 1000n,
      });

      // 10 ALGO - 0.1 ALGO locked - 0.001 ALGO fees = 9.899 ALGO
      expect(result.amount).toBe(9899000n);
    });

    it("should reject a zero-amount max send when the balance is exactly locked + fees", async () => {
      const fees = 1000n;
      const locked = 100000n;
      const intent: TransactionIntent<AlgorandMemo> = {
        intentType: "transaction",
        type: "send",
        sender: validSender,
        recipient: validRecipient,
        amount: 0n,
        asset: { type: "native" },
        useAllAmount: true,
      };

      const result = await validateIntent(
        mockAlgorandContext,
        intent,
        [{ locked, value: locked + fees, asset: { type: "native" } }],
        { value: fees },
      );

      expect(result.amount).toBe(0n);
      expect(result.errors.amount?.message).toBe("NotEnoughBalance");
    });

    it("should accept a max send of one microalgo above locked + fees", async () => {
      const fees = 1000n;
      const locked = 100000n;
      const intent: TransactionIntent<AlgorandMemo> = {
        intentType: "transaction",
        type: "send",
        sender: validSender,
        recipient: validRecipient,
        amount: 0n,
        asset: { type: "native" },
        useAllAmount: true,
      };

      const result = await validateIntent(
        mockAlgorandContext,
        intent,
        [
          {
            locked,
            value: locked + fees + 1n,
            asset: { type: "native" },
          },
        ],
        { value: fees },
      );

      expect(result.amount).toBe(1n);
      expect(result.errors).toEqual({});
    });

    it("should reject a max send of a token with no balance", async () => {
      mockGetAccount.mockResolvedValue({
        balance: new BigNumber("1000000"),
        assets: [{ assetId: "123", balance: new BigNumber("0") }],
      });
      const intent: TransactionIntent<AlgorandMemo> = {
        intentType: "transaction",
        type: "send",
        sender: validSender,
        recipient: validRecipient,
        amount: 0n,
        asset: { type: "asa", assetReference: "123" },
        useAllAmount: true,
      };

      const result = await validateIntent(
        mockAlgorandContext,
        intent,
        [...defaultBalances, { value: 0n, asset: { type: "asa", assetReference: "123" } }],
        { value: 1000n },
      );

      expect(result.errors.amount?.message).toBe("NotEnoughBalance");
    });
  });

  describe("fee warning", () => {
    it("should warn without an error when the fees exceed a tenth of a native amount", async () => {
      const intent: TransactionIntent<AlgorandMemo> = {
        intentType: "transaction",
        type: "send",
        sender: validSender,
        recipient: validRecipient,
        amount: 9999n,
        asset: { type: "native" },
        useAllAmount: false,
      };

      const result = await validateIntent(mockAlgorandContext, intent, defaultBalances, {
        value: 1000n,
      });

      expect(result.warnings.feeTooHigh?.message).toBe("FeeTooHigh");
      expect(result.errors).toEqual({});
    });

    it("should not warn when the fees are a tenth of a native amount", async () => {
      const intent: TransactionIntent<AlgorandMemo> = {
        intentType: "transaction",
        type: "send",
        sender: validSender,
        recipient: validRecipient,
        amount: 10000n,
        asset: { type: "native" },
        useAllAmount: false,
      };

      const result = await validateIntent(mockAlgorandContext, intent, defaultBalances, {
        value: 1000n,
      });

      expect(result.warnings).toEqual({});
    });

    it("should not warn for a token amount with the same fee ratio", async () => {
      mockGetAccount.mockResolvedValue({
        balance: new BigNumber("1000000"),
        assets: [{ assetId: "123", balance: new BigNumber("0") }],
      });
      const intent: TransactionIntent<AlgorandMemo> = {
        intentType: "transaction",
        type: "send",
        sender: validSender,
        recipient: validRecipient,
        amount: 9999n,
        asset: { type: "asa", assetReference: "123" },
        useAllAmount: false,
      };

      const result = await validateIntent(
        mockAlgorandContext,
        intent,
        [...defaultBalances, { value: 9999n, asset: { type: "asa", assetReference: "123" } }],
        { value: 1000n },
      );

      expect(result.warnings).toEqual({});
      expect(result.errors).toEqual({});
    });
  });

  describe("token transfer validation", () => {
    it("should error when token not found in account", async () => {
      const intent: TransactionIntent<AlgorandMemo> = {
        sender: validSender,
        recipient: validRecipient,
        amount: 100n,
        asset: { type: "asa", assetReference: "unknown_token" },
        useAllAmount: false,
      };

      const result = await validateIntent(mockAlgorandContext, intent, defaultBalances);

      expect(result.errors.amount).not.toBeUndefined();
      expect(result.errors.amount?.message).toBe("NotEnoughBalance");
    });

    it("should validate token transfer with sufficient balance", async () => {
      mockGetAccount.mockResolvedValue({
        balance: new BigNumber("1000000"),
        assets: [{ assetId: "123", amount: new BigNumber("1000") }],
      });

      const balancesWithToken: Balance[] = [
        ...defaultBalances,
        {
          value: 1000n,
          asset: { type: "asa", assetReference: "123" },
        },
      ];

      const intent: TransactionIntent<AlgorandMemo> = {
        sender: validSender,
        recipient: validRecipient,
        amount: 500n,
        asset: { type: "asa", assetReference: "123" },
        useAllAmount: false,
      };

      const result = await validateIntent(mockAlgorandContext, intent, balancesWithToken, {
        value: 1000n,
      });

      expect(result.errors.amount).toBeUndefined();
      expect(result.errors.recipient).toBeUndefined();
    });

    it("should error when token balance is insufficient", async () => {
      mockGetAccount.mockResolvedValue({
        balance: new BigNumber("1000000"),
        assets: [{ assetId: "123", amount: new BigNumber("100") }],
      });

      const balancesWithToken: Balance[] = [
        ...defaultBalances,
        {
          value: 100n,
          asset: { type: "asa", assetReference: "123" },
        },
      ];

      const intent: TransactionIntent<AlgorandMemo> = {
        sender: validSender,
        recipient: validRecipient,
        amount: 500n,
        asset: { type: "asa", assetReference: "123" },
        useAllAmount: false,
      };

      const result = await validateIntent(mockAlgorandContext, intent, balancesWithToken, {
        value: 1000n,
      });

      expect(result.errors.amount).not.toBeUndefined();
      expect(result.errors.amount?.message).toBe("NotEnoughBalance");
    });

    it("should error when recipient has not opted in to ASA token", async () => {
      mockGetAccount.mockResolvedValue({
        balance: new BigNumber("1000000"),
        assets: [], // Recipient has no assets - not opted in
      });

      const balancesWithToken: Balance[] = [
        ...defaultBalances,
        {
          value: 1000n,
          asset: { type: "asa", assetReference: "123" },
        },
      ];

      const intent: TransactionIntent<AlgorandMemo> = {
        sender: validSender,
        recipient: validRecipient,
        amount: 500n,
        asset: { type: "asa", assetReference: "123" },
        useAllAmount: false,
      };

      const result = await validateIntent(mockAlgorandContext, intent, balancesWithToken, {
        value: 1000n,
      });

      expect(result.errors.recipient).not.toBeUndefined();
      expect(result.errors.recipient?.message).toBe("AlgorandASANotOptInInRecipient");
    });

    it("should error when recipient has opted in to different ASA token", async () => {
      mockGetAccount.mockResolvedValue({
        balance: new BigNumber("1000000"),
        assets: [{ assetId: "456", amount: new BigNumber("1000") }], // Different token
      });

      const balancesWithToken: Balance[] = [
        ...defaultBalances,
        {
          value: 1000n,
          asset: { type: "asa", assetReference: "123" },
        },
      ];

      const intent: TransactionIntent<AlgorandMemo> = {
        sender: validSender,
        recipient: validRecipient,
        amount: 500n,
        asset: { type: "asa", assetReference: "123" },
        useAllAmount: false,
      };

      const result = await validateIntent(mockAlgorandContext, intent, balancesWithToken, {
        value: 1000n,
      });

      expect(result.errors.recipient).not.toBeUndefined();
      expect(result.errors.recipient?.message).toBe("AlgorandASANotOptInInRecipient");
    });

    it("should error when recipient account does not exist for ASA transfer", async () => {
      mockGetAccount.mockRejectedValue(new Error("Account not found"));

      const balancesWithToken: Balance[] = [
        ...defaultBalances,
        {
          value: 1000n,
          asset: { type: "asa", assetReference: "123" },
        },
      ];

      const intent: TransactionIntent<AlgorandMemo> = {
        sender: validSender,
        recipient: validRecipient,
        amount: 500n,
        asset: { type: "asa", assetReference: "123" },
        useAllAmount: false,
      };

      const result = await validateIntent(mockAlgorandContext, intent, balancesWithToken, {
        value: 1000n,
      });

      expect(result.errors.recipient).not.toBeUndefined();
      expect(result.errors.recipient?.message).toBe("AlgorandASANotOptInInRecipient");
    });
  });

  describe("intent type", () => {
    it("should validate an intent without a type as a send", async () => {
      const intent = {
        sender: validSender,
        recipient: validSender,
        amount: 0n,
        asset: { type: "native" },
        useAllAmount: true,
      } as TransactionIntent<AlgorandMemo>;
      const fees = { value: 1000n };

      const untyped = await validateIntent(mockAlgorandContext, intent, defaultBalances, fees);
      const send = await validateIntent(
        mockAlgorandContext,
        { ...intent, type: "send" },
        defaultBalances,
        fees,
      );

      expect(untyped).toEqual(send);
      expect(send.errors.recipient?.message).toBe("InvalidAddressBecauseDestinationIsAlsoSource");
    });

    it("should reject an unsupported intent type", async () => {
      const intent: TransactionIntent<AlgorandMemo> = {
        intentType: "transaction",
        type: "claimReward",
        sender: validSender,
        recipient: validRecipient,
        amount: 0n,
        asset: { type: "native" },
      };

      await expect(validateIntent(mockAlgorandContext, intent, defaultBalances)).rejects.toThrow(
        "Unsupported Algorand intent type: claimReward",
      );
    });
  });

  describe("opt-in validation", () => {
    const fees = 1000n;
    const nbAssets = 2;
    const optIn: TransactionIntent<AlgorandMemo> = {
      intentType: "transaction",
      type: "optIn",
      sender: validSender,
      recipient: "",
      amount: 0n,
      asset: {
        type: "token",
        assetReference: "123",
        assetOwner: validSender,
      },
    };

    it("should validate an opt-in without a recipient or an amount", async () => {
      const result = await validateIntent(mockAlgorandContext, optIn, defaultBalances, {
        value: fees,
      });

      expect(result).toEqual({
        errors: {},
        warnings: {},
        estimatedFees: fees,
        amount: 0n,
        totalSpent: fees,
      });
      expect(mockGetAccount).toHaveBeenCalledTimes(0);
    });

    it("should accept the sender as the recipient of an opt-in", async () => {
      const result = await validateIntent(
        mockAlgorandContext,
        { ...optIn, recipient: validSender },
        defaultBalances,
        { value: fees },
      );

      expect(result.errors).toEqual({});
    });

    it("should error when the opt-in has no asset id", async () => {
      const result = await validateIntent(
        mockAlgorandContext,
        { ...optIn, asset: { type: "native" } },
        defaultBalances,
        { value: fees },
      );

      expect(result.errors.assetId?.message).toBe("Asset Id is not set");
    });

    it("should error when the balance does not cover the reserve of the new asset", async () => {
      const locked = computeMinimumBalance(nbAssets);

      const result = await validateIntent(
        mockAlgorandContext,
        optIn,
        [{ locked, value: locked + fees, asset: { type: "native" } }],
        { value: fees },
      );

      expect(result.errors.amount?.message).toBe("NotEnoughBalance");
    });

    it("should validate when the balance covers the reserve of the new asset and the fees", async () => {
      const result = await validateIntent(
        mockAlgorandContext,
        optIn,
        [
          {
            locked: computeMinimumBalance(nbAssets),
            value: computeMinimumBalance(nbAssets, true) + fees,
            asset: { type: "native" },
          },
        ],
        { value: fees },
      );

      expect(result.errors).toEqual({});
    });

    it("should error when the note of an opt-in exceeds max size", async () => {
      const result = await validateIntent(
        mockAlgorandContext,
        { ...optIn, memo: { type: "string", kind: "note", value: "a".repeat(2000) } },
        defaultBalances,
        { value: fees },
      );

      expect(result.errors.transaction?.message).toBe("AlgorandMemoExceededSizeError");
    });
  });

  describe("token fees", () => {
    it("should error when the native balance does not cover the fees of a token transfer", async () => {
      mockGetAccount.mockResolvedValue({
        balance: new BigNumber("1000000"),
        assets: [{ assetId: "123", balance: new BigNumber("0") }],
      });
      const locked = 100000n;
      const intent: TransactionIntent<AlgorandMemo> = {
        intentType: "transaction",
        type: "send",
        sender: validSender,
        recipient: validRecipient,
        amount: 500n,
        asset: { type: "token", assetReference: "123" },
        useAllAmount: false,
      };

      const result = await validateIntent(
        mockAlgorandContext,
        intent,
        [
          { locked, value: locked + 999n, asset: { type: "native" } },
          { value: 1000n, asset: { type: "asa", assetReference: "123" } },
        ],
        { value: 1000n },
      );

      expect(result.errors.amount?.message).toBe("NotEnoughBalanceInParentAccount");
    });
  });

  describe("new account validation", () => {
    it("should error when sending less than minimum to new account", async () => {
      mockGetAccount.mockResolvedValue({
        balance: new BigNumber("0"),
        assets: [],
      });

      const intent: TransactionIntent<AlgorandMemo> = {
        sender: validSender,
        recipient: validRecipient,
        amount: 50000n, // Less than 0.1 ALGO
        asset: { type: "native" },
        useAllAmount: false,
      };

      const result = await validateIntent(mockAlgorandContext, intent, defaultBalances, {
        value: 1000n,
      });

      expect(result.errors.amount).not.toBeUndefined();
      expect(result.errors.amount?.message).toBe("NotEnoughBalanceBecauseDestinationNotCreated");
    });
  });

  describe("memo validation", () => {
    it("should error when memo exceeds max size", async () => {
      const intent: TransactionIntent<AlgorandMemo> = {
        sender: validSender,
        recipient: validRecipient,
        amount: 1000000n,
        asset: { type: "native" },
        useAllAmount: false,
        memo: { type: "string", kind: "note", value: "a".repeat(2000) },
      };

      const result = await validateIntent(mockAlgorandContext, intent, defaultBalances);

      expect(result.errors.transaction).not.toBeUndefined();
      expect(result.errors.transaction?.message).toBe("AlgorandMemoExceededSizeError");
    });
  });

  describe("result structure", () => {
    it("should return correct totalSpent for native transfer", async () => {
      const intent: TransactionIntent<AlgorandMemo> = {
        sender: validSender,
        recipient: validRecipient,
        amount: 1000000n,
        asset: { type: "native" },
        useAllAmount: false,
      };

      const result = await validateIntent(mockAlgorandContext, intent, defaultBalances, {
        value: 1000n,
      });

      expect(result.totalSpent).toBe(1001000n); // amount + fees
      expect(result.amount).toBe(1000000n);
      expect(result.estimatedFees).toBe(1000n);
    });

    it("should return correct totalSpent for token transfer", async () => {
      const balancesWithToken: Balance[] = [
        ...defaultBalances,
        {
          value: 1000n,
          asset: { type: "asa", assetReference: "123" },
        },
      ];

      const intent: TransactionIntent<AlgorandMemo> = {
        sender: validSender,
        recipient: validRecipient,
        amount: 500n,
        asset: { type: "asa", assetReference: "123" },
        useAllAmount: false,
      };

      const result = await validateIntent(mockAlgorandContext, intent, balancesWithToken, {
        value: 1000n,
      });

      expect(result.totalSpent).toBe(500n); // Only token amount, fees are in ALGO
    });
  });
});
