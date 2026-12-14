// Mirror of the host app's `ldmkHederaSigner` feature flag. It lives outside `families/hedera` so
// that generic app code sets it without importing the Hedera family.

let hederaLdmkEnabled = false;

export const setHederaLdmkEnabled = (enabled: boolean): void => {
  hederaLdmkEnabled = enabled;
};

export const isHederaLdmkEnabled = (): boolean => hederaLdmkEnabled;
