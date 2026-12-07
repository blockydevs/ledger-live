import Transport from "@ledgerhq/hw-transport";
import { DmkSignerCasper, LegacySignerCasper } from "@ledgerhq/live-signer-casper";
import { setCasperLdmkEnabled } from "../../hw/casperLdmk";
import { createDeviceSigner } from "./deviceSigner";

jest.mock("@ledgerhq/live-signer-casper", () => ({
  DmkSignerCasper: jest.fn(),
  LegacySignerCasper: jest.fn(),
}));

const legacyTransport = {} as Transport;
const dmkTransport = { dmk: { id: "dmk" }, sessionId: "session-1" } as unknown as Transport;

describe("createDeviceSigner (Casper)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setCasperLdmkEnabled(false);
  });

  afterAll(() => setCasperLdmkEnabled(false));

  it("uses the legacy signer on a legacy transport, flag off", () => {
    createDeviceSigner(legacyTransport);

    expect(LegacySignerCasper).toHaveBeenCalledTimes(1);
    expect(LegacySignerCasper).toHaveBeenCalledWith(legacyTransport);
    expect(DmkSignerCasper).not.toHaveBeenCalled();
  });

  it("uses the legacy signer on a legacy transport, flag on", () => {
    setCasperLdmkEnabled(true);

    createDeviceSigner(legacyTransport);

    expect(LegacySignerCasper).toHaveBeenCalledTimes(1);
    expect(LegacySignerCasper).toHaveBeenCalledWith(legacyTransport);
    expect(DmkSignerCasper).not.toHaveBeenCalled();
  });

  it("keeps a DMK transport on the legacy signer while the flag is off", () => {
    createDeviceSigner(dmkTransport);

    expect(LegacySignerCasper).toHaveBeenCalledTimes(1);
    expect(LegacySignerCasper).toHaveBeenCalledWith(dmkTransport);
    expect(DmkSignerCasper).not.toHaveBeenCalled();
  });

  it("uses the DMK signer on a DMK transport once the flag is on", () => {
    setCasperLdmkEnabled(true);

    createDeviceSigner(dmkTransport);

    expect(DmkSignerCasper).toHaveBeenCalledTimes(1);
    expect(DmkSignerCasper).toHaveBeenCalledWith({ id: "dmk" }, "session-1");
    expect(LegacySignerCasper).not.toHaveBeenCalled();
  });
});
