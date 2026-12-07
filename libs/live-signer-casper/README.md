<img src="https://user-images.githubusercontent.com/4631227/191834116-59cf590e-25cc-4956-ae5c-812ea464f324.png" height="100" />

[GitHub](https://github.com/LedgerHQ/ledger-live/),
[Ledger Devs Discord](https://developers.ledger.com/discord-pro),
[Developer Portal](https://developers.ledger.com/)

## @ledgerhq/live-signer-casper

> [!NOTE]
> **Status: EXPERIMENTAL** — The DMK path is behind the `ldmkCasperSigner` feature flag. The legacy path is the fallback.

Ledger Hardware Wallet Casper bindings. Both signers implement the `CasperSigner` interface of `@ledgerhq/coin-casper`:

- `DmkSignerCasper` uses the Device Management Kit ([`@ledgerhq/device-signer-kit-casper`](https://github.com/LedgerHQ/device-sdk-ts/tree/develop/packages/signer/signer-casper)).
- `LegacySignerCasper` uses `@zondax/ledger-casper` on a legacy `Transport`.

`families/casper/deviceSigner.ts` in `@ledgerhq/live-common` selects one signer for each transport.
