import { apiClient } from "../network/api";
import { getMockedConfig } from "../__tests__/fixtures/config.fixture";
import { getMockedAccount } from "../__tests__/fixtures/account.fixture";
import { getPublicBalance, getPublicBalanceWithHeight } from "./getPublicBalance";

jest.mock("../network/api");

const mockGetAccountBalance = jest.mocked(apiClient.getAccountBalance);
const mockGetAccountBalanceWithHeight = jest.mocked(apiClient.getAccountBalanceWithHeight);

describe("getPublicBalance", () => {
  const mockConfig = getMockedConfig("mainnet");
  const mockAccount = getMockedAccount();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should return balance when account has funds", async () => {
    mockGetAccountBalance.mockResolvedValue("1000000u64");

    const result = await getPublicBalance(mockConfig, mockAccount.freshAddress);

    expect(result).toEqual([
      {
        asset: { type: "native" },
        value: BigInt(1000000),
      },
    ]);
    expect(mockGetAccountBalance).toHaveBeenCalledTimes(1);
    expect(mockGetAccountBalance).toHaveBeenCalledWith(mockConfig, mockAccount.freshAddress);
  });

  it("should handle zero balance", async () => {
    mockGetAccountBalance.mockResolvedValue("0u64");

    const result = await getPublicBalance(mockConfig, mockAccount.freshAddress);

    expect(result).toEqual([
      {
        asset: { type: "native" },
        value: BigInt(0),
      },
    ]);
  });

  it("should handle large balance values", async () => {
    mockGetAccountBalance.mockResolvedValue("999999999999999999u64");

    const result = await getPublicBalance(mockConfig, mockAccount.freshAddress);

    expect(result).toEqual([
      {
        asset: { type: "native" },
        value: BigInt("999999999999999999"),
      },
    ]);
  });

  it("should parse balance correctly by removing last 3 characters (u64)", async () => {
    mockGetAccountBalance.mockResolvedValue("123456789u64");

    const result = await getPublicBalance(mockConfig, mockAccount.freshAddress);

    expect(result).toEqual([
      {
        asset: { type: "native" },
        value: BigInt(123456789),
      },
    ]);
  });

  it("should return empty array when API returns null", async () => {
    mockGetAccountBalance.mockResolvedValue(null);

    const result = await getPublicBalance(mockConfig, mockAccount.freshAddress);

    expect(result).toEqual([]);
  });

  it("should throw error when balance format is invalid (missing u64)", async () => {
    mockGetAccountBalance.mockResolvedValue("1000000");

    await expect(getPublicBalance(mockConfig, mockAccount.freshAddress)).rejects.toThrow();
  });

  it("should parse balance with u32 suffix", async () => {
    mockGetAccountBalance.mockResolvedValue("1000000u32");

    const result = await getPublicBalance(mockConfig, mockAccount.freshAddress);

    expect(result).toEqual([
      {
        asset: { type: "native" },
        value: BigInt(1000000),
      },
    ]);
  });

  it("should throw error when balance format has incomplete unit suffix", async () => {
    mockGetAccountBalance.mockResolvedValue("1000000u");

    await expect(getPublicBalance(mockConfig, mockAccount.freshAddress)).rejects.toThrow();
  });

  it("should throw error when balance format is completely invalid", async () => {
    mockGetAccountBalance.mockResolvedValue("invalid");

    await expect(getPublicBalance(mockConfig, mockAccount.freshAddress)).rejects.toThrow();
  });
});

describe("getPublicBalanceWithHeight", () => {
  const mockConfig = getMockedConfig("mainnet");
  const mockAccount = getMockedAccount();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should return the balance and the height", async () => {
    mockGetAccountBalanceWithHeight.mockResolvedValue({ data: "1000000u64", height: 123 });

    const result = await getPublicBalanceWithHeight(mockConfig, mockAccount.freshAddress);

    expect(result).toEqual({
      balances: [{ asset: { type: "native" }, value: BigInt(1000000) }],
      height: 123,
    });
    expect(mockGetAccountBalanceWithHeight).toHaveBeenCalledTimes(1);
    expect(mockGetAccountBalanceWithHeight).toHaveBeenCalledWith(
      mockConfig,
      mockAccount.freshAddress,
    );
  });

  it("should return an empty balance list and the height when data is null", async () => {
    mockGetAccountBalanceWithHeight.mockResolvedValue({ data: null, height: 123 });

    const result = await getPublicBalanceWithHeight(mockConfig, mockAccount.freshAddress);

    expect(result).toEqual({ balances: [], height: 123 });
  });

  it.each([
    ["a bare string", "1000000u64"],
    ["a null", null],
  ])("should throw when the response body is %s", async (_name, body) => {
    mockGetAccountBalanceWithHeight.mockResolvedValue(body as never);

    await expect(getPublicBalanceWithHeight(mockConfig, mockAccount.freshAddress)).rejects.toThrow(
      "aleo: balance response has no height",
    );
  });
});
