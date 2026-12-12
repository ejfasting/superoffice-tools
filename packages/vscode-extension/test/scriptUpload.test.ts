import { describe, expect, it } from "vite-plus/test";
import type { ScriptLink } from "../src/shared/explorer/scriptIndex";
import { uploadTargetOf } from "../src/shared/explorer/scriptUpload";

const LINK: ScriptLink = { scriptId: 5, tenant: "Cust1" };

describe("uploadTargetOf", () => {
  it("is ready when the script came from the signed-in tenant", () => {
    expect(uploadTargetOf(LINK, "Cust1")).toEqual({ kind: "ready", link: LINK });
  });

  it("stops a script whose index entry does not say where it came from", () => {
    expect(uploadTargetOf(undefined, "Cust1")).toEqual({ kind: "notLinked" });
  });

  it("stops when nobody is signed in", () => {
    expect(uploadTargetOf(LINK, undefined)).toEqual({ kind: "signedOut" });
  });

  it("stops a script from another tenant, naming both", () => {
    expect(uploadTargetOf(LINK, "Cust2")).toEqual({
      kind: "wrongTenant",
      linkedTenant: "Cust1",
      currentTenant: "Cust2",
    });
  });
});
