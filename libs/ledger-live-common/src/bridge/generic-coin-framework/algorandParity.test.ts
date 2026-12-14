import { getCryptoCurrencyById } from "@domain/entity-currency-crypto";
import { createApi } from "@ledgerhq/coin-algorand/api";
import type { AlgorandContext } from "@ledgerhq/coin-algorand/config";
import {
  AlgoTransactionType,
  getAccount,
  getAccountTransactions,
} from "@ledgerhq/coin-algorand/network";
import { setCryptoAssetsStore } from "@ledgerhq/ledger-wallet-framework/cryptoAssetsStore";
import { LiveConfig } from "@ledgerhq/live-config/LiveConfig";
import network from "@ledgerhq/live-network";
import type { Account, TokenAccount } from "@ledgerhq/types-live";
import BigNumber from "bignumber.js";
import { ASA_ID, asaToken } from "../../families/algorand/__mocks__/asa.mock";
import { algorandConfig } from "../../families/algorand/config";
import { applyMemoToTransaction } from "../descriptor/send/memo";
import { getCoinModuleApi } from "./api";
import { buildSubAccounts } from "./buildSubAccounts";
import { genericGetAccountShape } from "./getAccountShape";
import { genericPrepareTransaction } from "./prepareTransaction";
import type { GenericTransaction, OperationCommon } from "./types";
import { adaptCoreOperationToLiveOperation } from "./utils";

jest.mock("@ledgerhq/live-network", () => ({ __esModule: true, default: jest.fn() }));
jest.mock("@ledgerhq/coin-algorand/network", () => ({
  ...jest.requireActual("@ledgerhq/coin-algorand/network"),
  getAccount: jest.fn(),
  getAccountTransactions: jest.fn(),
}));
jest.mock("./api", () => ({ getCoinModuleApi: jest.fn() }));

const SENDER = "SENDER_ADDRESS";
const RECIPIENT = "RECIPIENT_ADDRESS";
const ZERO_ADDRESS = "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAY5HFKQ";
const currency = getCryptoCurrencyById("algorand");
const context = {
  config: async () => ({ node: "https://node.test", indexer: "https://indexer.test" }),
  logger: jest.fn(),
} as unknown as AlgorandContext;
const algorandApi = createApi();

const asaSubAccount = {
  type: "TokenAccount",
  id: "algorand-parity+asa",
  token: asaToken,
  spendableBalance: new BigNumber(500),
} as TokenAccount;

const account = {
  id: "algorand-parity",
  currency,
  freshAddress: SENDER,
  xpub: "",
  subAccounts: [asaSubAccount],
  pendingOperations: [],
} as unknown as Account;

const optInOfSender = {
  id: "TX_OPT_IN",
  rootId: "TX_OPT_IN",
  type: AlgoTransactionType.ASSET_TRANSFER,
  senderAddress: SENDER,
  feesPayer: SENDER,
  fee: new BigNumber(1000),
  round: 1000,
  timestamp: "1700000000",
  note: "",
  senderRewards: new BigNumber(0),
  recipientRewards: new BigNumber(0),
  closeRewards: undefined,
  closeAmount: undefined,
  details: {
    assetAmount: new BigNumber(0),
    assetSenderAddress: undefined,
    assetRecipientAddress: SENDER,
    assetId: ASA_ID,
    assetCloseToAddress: undefined,
    assetCloseAmount: undefined,
  },
};

async function syncSender(
  heldAssets: { assetId: string; balance: BigNumber }[],
  initialAccount?: Account,
) {
  LiveConfig.setConfig(algorandConfig);
  const { getCoinModuleApi: resolveApi } = jest.requireActual<typeof import("./api")>("./api");
  const localApi = await resolveApi("algorand", "local");
  jest.mocked(getCoinModuleApi).mockResolvedValue({
    ...localApi,
    lastBlock: async () => ({ height: 1000, hash: "", time: new Date(0) }),
  });
  jest.mocked(getAccount).mockResolvedValue({
    address: SENDER,
    round: 1000,
    balance: new BigNumber(1_000_000),
    assets: heldAssets,
  });

  return genericGetAccountShape("algorand", "local")(
    {
      currency,
      initialAccount,
      address: SENDER,
      derivationMode: "",
      derivationPath: "44'/283'/0'/0'/0'",
      index: 0,
    },
    { paginationConfig: {}, blacklistedTokenIds: [] },
  );
}

async function prepareAndCaptureIntent(transaction: GenericTransaction) {
  const estimateFees = jest.fn().mockResolvedValue({ value: 1000n });
  jest.mocked(getCoinModuleApi).mockResolvedValue({
    estimateFees,
    craftTransactionData: jest.fn(),
  } as unknown as Awaited<ReturnType<typeof getCoinModuleApi>>);

  await genericPrepareTransaction("algorand", "local")(account, transaction);

  expect(estimateFees).toHaveBeenCalledTimes(1);
  return estimateFees.mock.calls[0][1];
}

function makeSendTransaction(fields: Partial<GenericTransaction>): GenericTransaction {
  return {
    family: "algorand",
    mode: "send",
    amount: new BigNumber(100),
    recipient: RECIPIENT,
    fees: null,
    ...fields,
  } as GenericTransaction;
}

describe("Algorand on the generic adapter", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("carries the note written by the send flow as a note-kind memo", async () => {
    const intent = await prepareAndCaptureIntent(
      makeSendTransaction(applyMemoToTransaction("algorand", "hello")),
    );

    expect(intent.memo).toEqual({ type: "string", kind: "note", value: "hello" });
  });

  it("crafts the note written by the send flow into the payload", async () => {
    jest.mocked(network).mockResolvedValue({
      status: 200,
      data: {
        fee: 0,
        "min-fee": 1000,
        "last-round": 1000,
        "genesis-id": "testnet-v1.0",
        "genesis-hash": "SGO1GKSzyE7IEPItTxCByw9x8FmnrCDexi9/cOUJOiI=",
      },
    });

    const intent = await prepareAndCaptureIntent(
      makeSendTransaction(applyMemoToTransaction("algorand", "hello")),
    );

    // algosdk rejects the placeholder addresses of this file
    const crafted = await algorandApi.craftTransaction(context, {
      ...intent,
      sender: ZERO_ADDRESS,
      recipient: ZERO_ADDRESS,
    });

    expect(crafted.details).toHaveProperty("txPayload.note", new TextEncoder().encode("hello"));
  });

  it("rejects a note over 1024 bytes before signing", async () => {
    jest.mocked(getAccount).mockResolvedValue({
      address: RECIPIENT,
      round: 1000,
      balance: new BigNumber(1_000_000),
      assets: [],
    });

    const intent = await prepareAndCaptureIntent(
      makeSendTransaction(applyMemoToTransaction("algorand", "a".repeat(1025))),
    );

    const validation = await algorandApi.validateIntent(context, intent, [
      { value: 10_000_000n, asset: { type: "native" } },
    ]);

    expect(validation.errors.transaction?.name).toBe("AlgorandMemoExceededSizeError");
  });

  it("sends an ASA as an ASA owned by the sender", async () => {
    const intent = await prepareAndCaptureIntent(
      makeSendTransaction({ subAccountId: asaSubAccount.id }),
    );

    expect(intent.asset).toEqual({ type: "asa", assetReference: ASA_ID, assetOwner: SENDER });
  });

  it("resolves the local API to the node of the configuration", async () => {
    const { getCoinModuleApi: resolveApi } = jest.requireActual<typeof import("./api")>("./api");
    jest.mocked(network).mockRejectedValue(new Error("offline"));

    const api = await resolveApi("algorand", "local");

    await expect(api.lastBlock(context)).rejects.toThrow("offline");

    const url = expect.stringMatching(/^https:\/\/node\.test\//);
    expect(network).toHaveBeenCalledTimes(1);
    expect(network).toHaveBeenCalledWith(expect.objectContaining({ url }));
  });

  it("hands the synced note to the operation as text", async () => {
    jest.mocked(getAccountTransactions).mockResolvedValue({
      transactions: [
        {
          id: "TX_NOTE",
          rootId: "TX_NOTE",
          type: AlgoTransactionType.PAYMENT,
          senderAddress: RECIPIENT,
          feesPayer: RECIPIENT,
          fee: new BigNumber(1000),
          round: 1000,
          timestamp: "1700000000",
          note: "aGVsbG8=",
          senderRewards: new BigNumber(0),
          recipientRewards: new BigNumber(0),
          closeRewards: undefined,
          closeAmount: undefined,
          details: {
            amount: new BigNumber(100),
            recipientAddress: SENDER,
            closeToAddress: undefined,
            closeAmount: undefined,
          },
        },
      ],
      nextToken: undefined,
    });

    const page = await algorandApi.listOperations(context, SENDER, {
      minHeight: 0,
      order: "desc",
    });

    const [operation] = page.items.map(op => adaptCoreOperationToLiveOperation(account.id, op));

    expect(operation).toMatchObject({ extra: { memo: "hello" } });
  });

  it("builds the ASA sub-account from its balance and its history", async () => {
    jest.mocked(getAccount).mockResolvedValue({
      address: SENDER,
      round: 1000,
      balance: new BigNumber(1_000_000),
      assets: [{ assetId: ASA_ID, balance: new BigNumber(500) }],
    });
    jest.mocked(getAccountTransactions).mockResolvedValue({
      transactions: [
        {
          id: "TX_ASA",
          rootId: "TX_ASA",
          type: AlgoTransactionType.ASSET_TRANSFER,
          senderAddress: RECIPIENT,
          feesPayer: RECIPIENT,
          fee: new BigNumber(1000),
          round: 1000,
          timestamp: "1700000000",
          note: "",
          senderRewards: new BigNumber(0),
          recipientRewards: new BigNumber(0),
          closeRewards: undefined,
          closeAmount: undefined,
          details: {
            assetAmount: new BigNumber(500),
            assetSenderAddress: undefined,
            assetRecipientAddress: SENDER,
            assetId: ASA_ID,
            assetCloseToAddress: undefined,
            assetCloseAmount: undefined,
          },
        },
      ],
      nextToken: undefined,
    });
    const api = createApi();
    const balances = await api.getBalance(context, SENDER);
    const page = await api.listOperations(context, SENDER, { minHeight: 0, order: "desc" });

    const subAccounts = await buildSubAccounts({
      accountId: account.id,
      allTokenAssetsBalances: balances.filter(balance => balance.asset.type !== "native"),
      syncConfig: { paginationConfig: {} },
      operations: page.items.map(op =>
        adaptCoreOperationToLiveOperation(account.id, op),
      ) as OperationCommon[],
      getTokenFromAsset: async () => asaToken,
    });

    expect(subAccounts).toEqual([
      expect.objectContaining({ balance: new BigNumber(500), operationsCount: 1 }),
    ]);
  });

  it("shows an opt-in on the main account as an OPT_IN with its asset id", async () => {
    jest.mocked(getAccountTransactions).mockResolvedValue({
      transactions: [optInOfSender],
      nextToken: undefined,
    });

    const shape = await syncSender([{ assetId: ASA_ID, balance: new BigNumber(0) }]);

    expect(shape.operations).toEqual([
      expect.objectContaining({
        type: "OPT_IN",
        value: new BigNumber(1000),
        extra: expect.objectContaining({ assetId: ASA_ID }),
      }),
    ]);
  });

  it("shows an opt-in that earned rewards as an OPT_IN worth its fee and a REWARD", async () => {
    jest.mocked(getAccountTransactions).mockResolvedValue({
      transactions: [{ ...optInOfSender, senderRewards: new BigNumber(903) }],
      nextToken: undefined,
    });

    const shape = await syncSender([{ assetId: ASA_ID, balance: new BigNumber(0) }]);

    expect(shape.operations).toEqual([
      expect.objectContaining({
        type: "OPT_IN",
        value: new BigNumber(1000),
        extra: expect.objectContaining({ assetId: ASA_ID }),
      }),
      expect.objectContaining({ type: "REWARD", value: new BigNumber(903) }),
    ]);
  });

  it("shows an opt-in of fee 0 that earned rewards as an OPT_IN worth 0 and a REWARD", async () => {
    jest.mocked(getAccountTransactions).mockResolvedValue({
      transactions: [
        { ...optInOfSender, fee: new BigNumber(0), senderRewards: new BigNumber(903) },
      ],
      nextToken: undefined,
    });

    const shape = await syncSender([{ assetId: ASA_ID, balance: new BigNumber(0) }]);

    expect(shape.operations).toEqual([
      expect.objectContaining({
        type: "OPT_IN",
        value: new BigNumber(0),
        extra: expect.objectContaining({ assetId: ASA_ID }),
      }),
      expect.objectContaining({ type: "REWARD", value: new BigNumber(903) }),
    ]);
  });

  it("charges the fee of an ASA send that earned rewards to a FEES row beside the REWARD", async () => {
    jest.mocked(getAccountTransactions).mockResolvedValue({
      transactions: [
        {
          ...optInOfSender,
          id: "TX_ASA_SEND",
          rootId: "TX_ASA_SEND",
          senderRewards: new BigNumber(903),
          details: {
            ...optInOfSender.details,
            assetAmount: new BigNumber(500),
            assetRecipientAddress: RECIPIENT,
          },
        },
      ],
      nextToken: undefined,
    });

    const shape = await syncSender([{ assetId: ASA_ID, balance: new BigNumber(500) }]);

    expect(shape.operations).toEqual([
      expect.objectContaining({ type: "FEES", value: new BigNumber(1000) }),
      expect.objectContaining({ type: "REWARD", value: new BigNumber(903) }),
    ]);
  });

  it("gives an incoming ASA whose fee another account paid only its REWARD row", async () => {
    jest.mocked(getAccountTransactions).mockResolvedValue({
      transactions: [
        {
          ...optInOfSender,
          id: "TX_ASA_IN",
          rootId: "TX_ASA_IN",
          senderAddress: RECIPIENT,
          feesPayer: RECIPIENT,
          recipientRewards: new BigNumber(903),
          details: { ...optInOfSender.details, assetAmount: new BigNumber(500) },
        },
      ],
      nextToken: undefined,
    });

    const shape = await syncSender([{ assetId: ASA_ID, balance: new BigNumber(500) }]);

    expect(shape.operations).toEqual([
      expect.objectContaining({ type: "REWARD", value: new BigNumber(903) }),
    ]);
  });

  it("removes the sub-account of an ASA the account opted out of", async () => {
    jest.mocked(getAccountTransactions).mockResolvedValue({
      transactions: [],
      nextToken: undefined,
    });

    setCryptoAssetsStore({
      findTokenById: async id => (id === asaToken.id ? asaToken : undefined),
      findTokenByAddressInCurrency: async () => undefined,
      getTokensSyncHash: async () => "",
    });

    const shape = await syncSender([], { ...account, operations: [], blockHeight: 900 } as Account);

    expect(shape.subAccounts).toEqual([]);
  });
});
