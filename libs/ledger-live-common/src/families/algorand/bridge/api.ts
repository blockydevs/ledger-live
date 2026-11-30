import { addPrefixToken, extractTokenId } from "@ledgerhq/coin-algorand/tokens";
import type { AssetInfo } from "@ledgerhq/coin-module-framework/api/types";
import type {
  BridgeApi,
  OptimisticOperationDescriptor,
} from "@ledgerhq/ledger-wallet-framework/api/types";
import { getCryptoAssetsStore } from "@ledgerhq/ledger-wallet-framework/cryptoAssetsStore";
import type { TokenCurrency } from "@domain/entity-currency-token";
import type { Account, Operation } from "@ledgerhq/types-live";

// The ASA id is the suffix of the token id: an ASA's `contractAddress` is its creator's address.
export async function getTokenFromAsset(asset: AssetInfo): Promise<TokenCurrency | undefined> {
  const assetReference = "assetReference" in asset ? asset.assetReference : undefined;
  if (asset.type === "native" || !assetReference) return undefined;

  return getCryptoAssetsStore().findTokenById(addPrefixToken(assetReference));
}

export function getAssetFromToken(token: TokenCurrency, owner: string): AssetInfo {
  return {
    type: "asa",
    assetOwner: owner,
    assetReference: extractTokenId(token.id),
  };
}

export function computeIntentType(transaction: Record<string, unknown>): string {
  const { mode } = transaction;

  switch (mode) {
    case "send":
    case undefined:
      return "send";
    case "optIn":
      return "optIn";
    default:
      throw new Error(`Unsupported Algorand transaction mode: ${String(mode)}`);
  }
}

// The pending row keeps its 0 value: pending rows lock `fee + value`, so a row worth the fee would
// lock the fee twice until the next sync.
export function describeOptimisticOperation(
  mode: string,
  _account: Account,
  transaction: Record<string, unknown>,
): OptimisticOperationDescriptor | undefined {
  if (mode !== "optIn") return undefined;

  return { type: "OPT_IN", extra: { assetId: transaction.assetReference } };
}

function getOperationExtra(operation: Operation): Record<string, unknown> {
  const { extra } = operation;
  return extra && typeof extra === "object" ? { ...extra } : {};
}

function getAssetReference(operation: Operation): string | undefined {
  const { assetReference } = getOperationExtra(operation);
  return typeof assetReference === "string" && assetReference ? assetReference : undefined;
}

// coin-algorand gives an opt-in a FEES row beside its OPT row: the legacy bridge shows one OPT row.
// Inner transactions share their root's hash, so a native row of several assets gets no Asset ID.
export function adaptOperations(_address: string, operations: Operation[]): Operation[] {
  const assetIdsByHash = new Map<string, Set<string>>();
  const optHashes = new Set<string>();
  for (const operation of operations) {
    const { hash, type } = operation;
    const assetReference = getAssetReference(operation);
    const assetIds = assetIdsByHash.get(hash) ?? new Set<string>();
    if (assetReference) assetIdsByHash.set(hash, assetIds.add(assetReference));
    if (type === "OPT_IN" || type === "OPT_OUT") optHashes.add(hash);
  }

  return operations
    .filter(operation => operation.type !== "FEES" || !optHashes.has(operation.hash))
    .map(operation => {
      const [assetIdOfHash, ...otherAssetIds] = assetIdsByHash.get(operation.hash) ?? [];
      const assetIdOfNativeRow = otherAssetIds.length === 0 ? assetIdOfHash : undefined;
      const assetId = getAssetReference(operation) ?? assetIdOfNativeRow;
      if (!assetId) return operation;

      return { ...operation, extra: { ...getOperationExtra(operation), assetId } };
    });
}

export default {
  getTokenFromAsset,
  getAssetFromToken,
  computeIntentType,
  describeOptimisticOperation,
  adaptOperations,
  dropsMissingTokens: true,
  tokenOptParentRow: true,
} satisfies BridgeApi;
