import { getCryptoAssetsStore } from "@ledgerhq/ledger-wallet-framework/cryptoAssetsStore";
import type { Account, Operation } from "@ledgerhq/types-live";
import BigNumber from "bignumber.js";
import { ASA_ID, asaToken } from "../__mocks__/asa.mock";
import {
  adaptOperations,
  computeIntentType,
  describeOptimisticOperation,
  getAssetFromToken,
  getTokenFromAsset,
} from "./api";

jest.mock("@ledgerhq/ledger-wallet-framework/cryptoAssetsStore", () => ({
  getCryptoAssetsStore: jest.fn(),
}));

const OWNER = "OWNER_ADDRESS";
const OTHER_ASA_ID = "312769";
const account = { freshAddress: OWNER } as Account;

function makeOperation(fields: Partial<Operation>): Operation {
  return {
    hash: "TX",
    type: "OUT",
    extra: { assetReference: "" },
    ...fields,
  } as Operation;
}

describe("Algorand bridge api", () => {
  const findTokenById = jest.fn();

  beforeEach(() => {
    findTokenById
      .mockReset()
      .mockImplementation(async (id: string) => (id === asaToken.id ? asaToken : undefined));
    jest.mocked(getCryptoAssetsStore).mockReturnValue({
      findTokenById,
    } as unknown as ReturnType<typeof getCryptoAssetsStore>);
  });

  it("maps an ASA token to its asset id, owned by the holder, and back", async () => {
    const asset = getAssetFromToken(asaToken, OWNER);

    expect(asset).toEqual({ type: "asa", assetReference: ASA_ID, assetOwner: OWNER });
    await expect(getTokenFromAsset(asset)).resolves.toBe(asaToken);
  });

  it("finds the token of an asset typed with the generic token type", async () => {
    const asset = { type: "token", assetReference: ASA_ID, assetOwner: OWNER };

    await expect(getTokenFromAsset(asset)).resolves.toBe(asaToken);
  });

  it("does not look for a token for the native asset", async () => {
    await expect(getTokenFromAsset({ type: "native" })).resolves.toBeUndefined();
    expect(findTokenById).toHaveBeenCalledTimes(0);
  });

  it.each([
    ["send", "send"],
    [undefined, "send"],
    ["optIn", "optIn"],
  ])("maps the %s mode to the %s intent type", (mode, intentType) => {
    expect(computeIntentType({ mode })).toBe(intentType);
  });

  it("rejects an unsupported mode", () => {
    expect(() => computeIntentType({ mode: "unsupported" })).toThrow(
      "Unsupported Algorand transaction mode: unsupported",
    );
  });

  it("types the pending operation of an opt-in as OPT_IN, with its asset id and no value", () => {
    const optIn = { assetReference: ASA_ID, fees: new BigNumber(1000) };

    expect(describeOptimisticOperation("optIn", account, optIn)).toEqual({
      type: "OPT_IN",
      extra: { assetId: ASA_ID },
    });
    expect(describeOptimisticOperation("send", account, {})).toBeUndefined();
  });

  it("gives the fee row of an ASA transfer the asset id of the transfer", () => {
    const transfer = makeOperation({ extra: { assetReference: ASA_ID } });
    const fees = makeOperation({ type: "FEES" });
    const payment = makeOperation({ hash: "TX_PAYMENT" });

    expect(adaptOperations(OWNER, [transfer, fees, payment])).toEqual([
      { ...transfer, extra: { assetReference: ASA_ID, assetId: ASA_ID } },
      { ...fees, extra: { assetReference: "", assetId: ASA_ID } },
      payment,
    ]);
  });

  it("gives the native row of a transaction of several assets no asset id", () => {
    const firstTransfer = makeOperation({ extra: { assetReference: ASA_ID } });
    const secondTransfer = makeOperation({ extra: { assetReference: OTHER_ASA_ID } });
    const fees = makeOperation({ type: "FEES" });

    expect(adaptOperations(OWNER, [firstTransfer, secondTransfer, fees])).toEqual([
      { ...firstTransfer, extra: { assetReference: ASA_ID, assetId: ASA_ID } },
      { ...secondTransfer, extra: { assetReference: OTHER_ASA_ID, assetId: OTHER_ASA_ID } },
      fees,
    ]);
  });

  describe("a transaction whose only native row is the REWARD of its fee payer", () => {
    const fee = new BigNumber(1000);
    const reward = makeOperation({
      id: "ACCOUNT-TX-REWARD",
      accountId: "ACCOUNT",
      fee,
      type: "REWARD",
      value: new BigNumber(903),
      extra: { feePayer: OWNER },
    });

    it.each(["OPT_IN", "OPT_OUT"] as const)("makes its %s the native row worth the fee", type => {
      const opt = makeOperation({
        type,
        fee,
        value: new BigNumber(500),
        extra: { assetReference: ASA_ID, assetOwner: OWNER, feePayer: OWNER },
      });

      expect(adaptOperations(OWNER, [opt, reward])).toEqual([
        { ...opt, value: fee, extra: { feePayer: OWNER, assetId: ASA_ID } },
        { ...reward, extra: { feePayer: OWNER, assetId: ASA_ID } },
      ]);
    });

    it("charges the fee only once for two opt-ins", () => {
      const firstOptIn = makeOperation({
        fee,
        type: "OPT_IN",
        extra: { assetReference: ASA_ID },
      });
      const secondOptIn = makeOperation({
        fee,
        type: "OPT_IN",
        extra: { assetReference: OTHER_ASA_ID },
      });

      expect(adaptOperations(OWNER, [firstOptIn, secondOptIn, reward])).toEqual([
        { ...firstOptIn, value: fee, extra: { assetId: ASA_ID } },
        { ...secondOptIn, extra: { assetReference: OTHER_ASA_ID, assetId: OTHER_ASA_ID } },
        reward,
      ]);
    });

    it("gets a FEES row before the REWARD when it has no opt-in", () => {
      const transfer = makeOperation({ fee, extra: { assetReference: ASA_ID } });

      expect(adaptOperations(OWNER, [transfer, reward])).toEqual([
        { ...transfer, extra: { assetReference: ASA_ID, assetId: ASA_ID } },
        {
          ...reward,
          id: "ACCOUNT-TX-FEES",
          type: "FEES",
          value: fee,
          senders: [OWNER],
          recipients: [],
          extra: { feePayer: OWNER, assetId: ASA_ID },
        },
        { ...reward, extra: { feePayer: OWNER, assetId: ASA_ID } },
      ]);
    });

    it("gets no FEES row when another account paid the fee", () => {
      const rewardOfReceiver = { ...reward, extra: { feePayer: "OTHER_ADDRESS" } };

      expect(adaptOperations(OWNER, [rewardOfReceiver])).toEqual([rewardOfReceiver]);
    });

    it("gets no FEES row when a payment already holds the fee", () => {
      const payment = makeOperation({ fee, extra: { feePayer: OWNER } });

      expect(adaptOperations(OWNER, [payment, reward])).toEqual([payment, reward]);
    });

    describe("of fee 0", () => {
      const noFee = new BigNumber(0);
      const rewardOfNoFee = { ...reward, fee: noFee };

      it("keeps its OPT_IN as the native row, worth 0", () => {
        const optIn = makeOperation({
          type: "OPT_IN",
          fee: noFee,
          value: new BigNumber(500),
          extra: { assetReference: ASA_ID, assetOwner: OWNER, feePayer: OWNER },
        });

        expect(adaptOperations(OWNER, [optIn, rewardOfNoFee])).toEqual([
          { ...optIn, value: noFee, extra: { feePayer: OWNER, assetId: ASA_ID } },
          { ...rewardOfNoFee, extra: { feePayer: OWNER, assetId: ASA_ID } },
        ]);
      });

      it("gets no FEES row when it has no opt-in", () => {
        const transfer = makeOperation({ fee: noFee, extra: { assetReference: ASA_ID } });

        expect(adaptOperations(OWNER, [transfer, rewardOfNoFee])).toEqual([
          { ...transfer, extra: { assetReference: ASA_ID, assetId: ASA_ID } },
          { ...rewardOfNoFee, extra: { feePayer: OWNER, assetId: ASA_ID } },
        ]);
      });
    });
  });

  it("leaves an opt-in with no native row as an ASA row", () => {
    const optIn = makeOperation({
      type: "OPT_IN",
      fee: new BigNumber(1000),
      extra: { assetReference: ASA_ID, assetOwner: OWNER },
    });

    expect(adaptOperations(OWNER, [optIn])).toEqual([
      { ...optIn, extra: { assetReference: ASA_ID, assetOwner: OWNER, assetId: ASA_ID } },
    ]);
  });

  it.each(["OPT_IN", "OPT_OUT"] as const)("leaves the fee of an %s to its own row", type => {
    const opt = makeOperation({ type, extra: { assetReference: ASA_ID } });
    const fees = makeOperation({ type: "FEES" });

    expect(adaptOperations(OWNER, [opt, fees])).toEqual([
      { ...opt, extra: { assetReference: ASA_ID, assetId: ASA_ID } },
    ]);
  });
});
