import {
  ALGORAND_MIN_ACCOUNT_BALANCE,
  computeMinimumBalance,
  decodeNote,
  isAsaAsset,
} from "./common";

function toBase64(bytes: number[] | string): string {
  return Buffer.from(bytes).toString("base64");
}

describe("ALGORAND_MIN_ACCOUNT_BALANCE", () => {
  it("should be 100000 microAlgos (0.1 ALGO)", () => {
    expect(ALGORAND_MIN_ACCOUNT_BALANCE).toBe(100000n);
  });
});

describe("computeMinimumBalance", () => {
  it("should return base balance for account with no assets", () => {
    const result = computeMinimumBalance(0);
    expect(result).toBe(100000n); // 0.1 ALGO
  });

  it("should add 0.1 ALGO per asset", () => {
    expect(computeMinimumBalance(1)).toBe(200000n); // 0.2 ALGO
    expect(computeMinimumBalance(2)).toBe(300000n); // 0.3 ALGO
    expect(computeMinimumBalance(5)).toBe(600000n); // 0.6 ALGO
    expect(computeMinimumBalance(10)).toBe(1100000n); // 1.1 ALGO
  });

  it("should add extra 0.1 ALGO when opting in", () => {
    expect(computeMinimumBalance(0, true)).toBe(200000n);
    expect(computeMinimumBalance(1, true)).toBe(300000n);
    expect(computeMinimumBalance(5, true)).toBe(700000n);
  });

  it("should not add extra when isOptingIn is false", () => {
    expect(computeMinimumBalance(3, false)).toBe(400000n);
  });
});

describe("isAsaAsset", () => {
  it.each([
    [{ type: "asa", assetReference: "1" }, true],
    [{ type: "token", assetReference: "1" }, true],
    [{ type: "token", assetReference: "" }, false],
    [{ type: "asa" }, false],
    [{ type: "native" }, false],
  ])("classifies %j as ASA: %s", (asset, expected) => {
    expect(isAsaAsset(asset)).toBe(expected);
  });
});

describe("decodeNote", () => {
  it.each([
    ["ASCII text", "invoice 42"],
    ["multibyte text", "zażółć 🚀"],
    ["line breaks and tabs", "line 1\n\tline 2\r\n"],
  ])("decodes a note with %s", (_, text) => {
    expect(decodeNote(toBase64(text))).toBe(text);
  });

  it.each([
    ["invalid UTF-8 (msgpack)", [0x81, 0xa1, 0x61, 0xa1, 0x62]],
    ["NUL bytes", [0, 0, 0, 0, 0, 0, 0, 5]],
    ["control characters (protobuf)", [0x08, 0x01]],
    ["the DEL character", [0x61, 0x7f]],
    ["a C1 control character", [0x61, 0xc2, 0x85]],
  ])("keeps a binary note with %s in base64", (_, bytes) => {
    expect(decodeNote(toBase64(bytes))).toBe(toBase64(bytes));
  });

  it.each([undefined, ""])("gives no note for %j", note => {
    expect(decodeNote(note)).toBeUndefined();
  });
});
