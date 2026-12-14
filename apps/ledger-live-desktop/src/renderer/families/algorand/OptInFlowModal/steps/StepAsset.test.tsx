import React from "react";
import { render, waitFor } from "tests/testSetup";
import type { Transaction } from "@ledgerhq/live-common/families/algorand/types";
import BigNumber from "bignumber.js";
import AsaSelector from "../fields/AsaSelector";
import { ALGORAND_ACCOUNT } from "../../__mocks__/account.mock";
import { asaToken } from "../../__mocks__/currency.mock";
import type { StepProps } from "../types";
import StepAsset from "./StepAsset";

jest.mock("@ledgerhq/live-common/bridge/useAccountBridge", () => ({
  useAccountBridge: () => ({
    updateTransaction: (transaction: object, patch: object) => ({ ...transaction, ...patch }),
  }),
}));

jest.mock("../fields/AsaSelector", () => ({
  __esModule: true,
  default: jest.fn(() => null),
}));

const mockAsaSelector = jest.mocked(AsaSelector);

describe("StepAsset", () => {
  it("writes the selected ASA for the legacy and the generic bridges", async () => {
    const onUpdateTransaction = jest.fn();
    const transaction: Transaction = {
      family: "algorand",
      mode: "optIn",
      amount: new BigNumber(0),
      recipient: "",
      fees: null,
      memo: null,
      assetId: null,
    };
    render(
      <StepAsset
        {...({
          account: ALGORAND_ACCOUNT,
          transaction,
          onUpdateTransaction,
        } as unknown as StepProps)}
      />,
    );

    await waitFor(() => expect(mockAsaSelector).toHaveBeenCalled());
    mockAsaSelector.mock.lastCall?.[0].onChange(asaToken);

    const [updater] = onUpdateTransaction.mock.lastCall;
    expect(updater(transaction)).toMatchObject({
      mode: "optIn",
      assetId: "algorand/asa/31566704",
      assetReference: "31566704",
      assetOwner: ALGORAND_ACCOUNT.freshAddress,
    });
  });
});
