import Transport from "@ledgerhq/hw-transport";
import { DmkSignerCasper, LegacySignerCasper } from "@ledgerhq/live-signer-casper";
import { CreateSigner } from "../../bridge/setup";
import { isCasperLdmkEnabled } from "../../hw/casperLdmk";
import { isDmkTransport } from "../../hw/dmkUtils";
import { CasperSigner } from "./types";

export const createDeviceSigner: CreateSigner<CasperSigner> = (transport: Transport) => {
  if (isDmkTransport(transport) && isCasperLdmkEnabled()) {
    return new DmkSignerCasper(transport.dmk, transport.sessionId);
  }
  return new LegacySignerCasper(transport);
};
