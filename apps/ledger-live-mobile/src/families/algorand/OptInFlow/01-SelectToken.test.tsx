import React, { type ComponentProps } from "react";
import BigNumber from "bignumber.js";
import { genTokenAccount } from "@ledgerhq/ledger-wallet-framework/mocks/account";
import { render, screen } from "@tests/test-renderer";
import { useTokensData } from "@features/platform-currencies";
import { ScreenName } from "~/const";
import type { State } from "~/reducers/types";
import SelectToken from "./01-SelectToken";
import { ALGORAND_ACCOUNT } from "../__mocks__/account.mock";
import { asaToken, usdtAsaToken } from "../__mocks__/currency.mock";

type Props = ComponentProps<typeof SelectToken>;

jest.mock("@features/platform-currencies");

jest.mock("@ledgerhq/live-common/bridge/useAccountBridge", () => ({
  useAccountBridge: () => ({
    createTransaction: () => ({
      family: "algorand",
      mode: "send",
      amount: new BigNumber(0),
      recipient: "",
      fees: null,
      memo: null,
      assetId: null,
    }),
    updateTransaction: (transaction: object, patch: object) => ({ ...transaction, ...patch }),
  }),
}));

jest.mock("@ledgerhq/live-common/bridge/useBridgeTransaction", () => ({
  __esModule: true,
  default: (_bridge: unknown, init: () => object) => init(),
}));

const mockNavigate = jest.fn();

const navigation = { navigate: mockNavigate } as unknown as Props["navigation"];

const route = {
  key: "test",
  name: ScreenName.AlgorandOptInSelectToken,
  params: { accountId: ALGORAND_ACCOUNT.id },
} as unknown as Props["route"];

describe("AlgorandOptInFlow - select token", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(useTokensData).mockReturnValue({
      data: { tokens: [asaToken, usdtAsaToken], pagination: { nextCursor: "" } },
      loadNext: jest.fn(),
    } as unknown as ReturnType<typeof useTokensData>);
  });

  it("writes the selected ASA for the legacy and the generic bridges", async () => {
    const { user } = render(<SelectToken navigation={navigation} route={route} />, {
      overrideInitialState: (state: State): State => ({
        ...state,
        accounts: { ...state.accounts, active: [ALGORAND_ACCOUNT] },
      }),
    });

    await user.press(screen.getByText(asaToken.name));

    expect(mockNavigate).toHaveBeenCalledWith(ScreenName.AlgorandOptInSelectDevice, {
      accountId: ALGORAND_ACCOUNT.id,
      transaction: expect.objectContaining({
        mode: "optIn",
        assetId: "algorand/asa/31566704",
        assetReference: "31566704",
        assetOwner: ALGORAND_ACCOUNT.freshAddress,
      }),
    });
  });

  it("disables only the ASA that an account with no resources field holds", async () => {
    const account = {
      ...ALGORAND_ACCOUNT,
      subAccounts: [genTokenAccount(0, ALGORAND_ACCOUNT, asaToken)],
    };

    const { user } = render(<SelectToken navigation={navigation} route={route} />, {
      overrideInitialState: (state: State): State => {
        return { ...state, accounts: { ...state.accounts, active: [account] } };
      },
    });

    await user.press(screen.getByText(asaToken.name));
    const warning = await screen.findByText("Asset already added");

    expect(warning).toBeVisible();
    expect(mockNavigate).not.toHaveBeenCalled();

    await user.press(screen.getByText(usdtAsaToken.name));

    expect(mockNavigate).toHaveBeenCalledTimes(1);
    expect(mockNavigate).toHaveBeenCalledWith(
      ScreenName.AlgorandOptInSelectDevice,
      expect.objectContaining({
        transaction: expect.objectContaining({ assetId: usdtAsaToken.id }),
      }),
    );
  });
});
