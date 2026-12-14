import React from "react";
import { render } from "@testing-library/react-native";
import BigNumber from "bignumber.js";
import type { MemoTagInputProps } from "LLM/features/MemoTag/types";
import type { Transaction as AlgorandTransaction } from "@ledgerhq/live-common/families/algorand/types";

jest.mock("LLM/features/MemoTag/components/GenericMemoTagInput", () => ({
  GenericMemoTagInput: jest.fn(() => null),
}));

import MemoTagInput from "./MemoTagInput";
import { GenericMemoTagInput } from "LLM/features/MemoTag/components/GenericMemoTagInput";

const mockGenericMemoTagInput = jest.mocked(GenericMemoTagInput);

const baseTx = {
  family: "algorand",
  amount: new BigNumber(0),
  recipient: "",
  useAllAmount: false,
} as AlgorandTransaction;

const baseProps: MemoTagInputProps<AlgorandTransaction> = {
  onChange: jest.fn(),
};

function getValueToTxPatch() {
  render(<MemoTagInput {...baseProps} />);
  const props = mockGenericMemoTagInput.mock.calls[0][0] as {
    valueToTxPatch: (v: string) => (tx: AlgorandTransaction) => AlgorandTransaction;
  };
  return props.valueToTxPatch;
}

beforeEach(() => {
  mockGenericMemoTagInput.mockClear();
});

describe("MemoTagInput valueToTxPatch", () => {
  it("writes the note to memo for the legacy bridge and to memoType/memoValue for the generic one", () => {
    expect(getValueToTxPatch()("hello")(baseTx)).toMatchObject({
      memo: "hello",
      memoType: "note",
      memoValue: "hello",
    });
  });

  it("clears every memo field when the value is empty", () => {
    expect(getValueToTxPatch()("")(baseTx)).toMatchObject({
      memo: undefined,
      memoType: null,
      memoValue: undefined,
    });
  });
});
