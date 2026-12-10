// Outside families/casper so the apps can set the flag without loading the Casper bridge eagerly.
let casperLdmkEnabled = false;

export const setCasperLdmkEnabled = (enabled: boolean): void => {
  casperLdmkEnabled = enabled;
};

export const isCasperLdmkEnabled = (): boolean => casperLdmkEnabled;
