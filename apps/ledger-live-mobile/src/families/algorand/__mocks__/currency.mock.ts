import { getCryptoCurrencyById } from "@domain/entity-currency-crypto";
import { TokenCurrencyIdSchema, type TokenCurrency } from "@domain/entity-currency-token";

export const algorandCurrency = getCryptoCurrencyById("algorand");

export const asaToken: TokenCurrency = {
  type: "TokenCurrency",
  id: TokenCurrencyIdSchema.parse("algorand/asa/31566704"),
  name: "USDC",
  ticker: "USDC",
  units: [{ name: "USDC", code: "USDC", magnitude: 6 }],
  contractAddress: "2UEQTE5QDNXPI7M3TU44G6SYKLFWLPQO7EBZM7K7MHMQQMFI4QJPLHQFHM",
  parentCurrencyId: algorandCurrency.id,
  tokenType: "asa",
};

export const usdtAsaToken: TokenCurrency = {
  ...asaToken,
  id: TokenCurrencyIdSchema.parse("algorand/asa/312769"),
  name: "Tether USDt",
  ticker: "USDT",
  units: [{ name: "USDT", code: "USDT", magnitude: 6 }],
  contractAddress: "XIU7HGGAJ3QOTATPDSIIHPFVKMICXKHMOR2FJKHTVLII4FAOA3CYZQDLG4",
};
