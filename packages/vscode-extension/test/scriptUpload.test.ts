import { describe, expect, it } from "vite-plus/test";
import type { ScriptLink } from "../src/shared/explorer/scriptIndex";
import {
  uploadAllPrompt,
  uploadAllSummary,
  uploadTargetOf,
} from "../src/shared/explorer/scriptUpload";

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

describe("uploadAllPrompt", () => {
  const notLinked = "was downloaded before upload was supported (download it again to upload it)";

  it("names a single script, in the singular", () => {
    expect(uploadAllPrompt(["foo.tsfso"], [], "Cust1")).toEqual({
      title: "Upload foo.tsfso to Cust1?",
      detail: "Your local version replaces the script's code in SuperOffice.",
    });
  });

  it("lists several scripts, and each skipped one with its reason", () => {
    const skipped = [
      { name: "jsRest.tsfso", reason: notLinked },
      { name: "b.crmscript", reason: "was downloaded from Cust2" },
    ];
    expect(uploadAllPrompt(["a.tsfso", "c.crmscript", "d.tsfso"], skipped, "Cust1")).toEqual({
      title: "Upload 3 scripts to Cust1?",
      detail: [
        "Your local versions replace the scripts' code in SuperOffice.",
        "",
        "To upload: a.tsfso, c.crmscript and d.tsfso.",
        "",
        "Skipped:",
        `jsRest.tsfso ${notLinked}.`,
        "b.crmscript was downloaded from Cust2.",
      ].join("\n"),
    });
  });

  it("lists the first five of a long list, then how many more", () => {
    const names = ["1", "2", "3", "4", "5", "6", "7", "8"].map((n) => `s${n}.tsfso`);
    const skipped = names.map((name) => ({ name, reason: "changed in SuperOffice" }));
    const { detail } = uploadAllPrompt(names, skipped, "Cust1");
    expect(detail).toContain(
      "To upload: s1.tsfso, s2.tsfso, s3.tsfso, s4.tsfso, s5.tsfso and 3 more.",
    );
    expect(detail).toContain("s5.tsfso changed in SuperOffice.\nAnd 3 more.");
    expect(detail).not.toContain("s6.tsfso changed");
  });
});

describe("uploadAllSummary", () => {
  const done = { skipped: [], stopped: undefined, notTriedCount: 0 } as const;

  it("counts the uploaded scripts", () => {
    expect(uploadAllSummary({ ...done, uploadedCount: 3 })).toBe("3 scripts uploaded.");
    expect(uploadAllSummary({ ...done, uploadedCount: 1 })).toBe("1 script uploaded.");
  });

  it("names each skipped script with its reason, without doubled periods", () => {
    const skipped = [
      { name: "a.crmscript", reason: "changed in SuperOffice" },
      { name: "b.tsfso", reason: "failed: Network Error." },
    ];
    expect(uploadAllSummary({ ...done, uploadedCount: 0, skipped })).toBe(
      "No scripts uploaded. 2 skipped: a.crmscript changed in SuperOffice; b.tsfso failed: Network Error.",
    );
  });

  it("says why the run stopped and how many scripts were not tried", () => {
    expect(
      uploadAllSummary({ ...done, uploadedCount: 1, stopped: "signedOut", notTriedCount: 2 }),
    ).toBe("Upload stopped because you are signed out. 1 script uploaded. 2 scripts not tried.");
    expect(uploadAllSummary({ ...done, uploadedCount: 0, stopped: "cancelled" })).toBe(
      "Upload cancelled. No scripts uploaded.",
    );
    expect(
      uploadAllSummary({ ...done, uploadedCount: 2, stopped: "tenantChanged", notTriedCount: 1 }),
    ).toBe(
      "Upload stopped because you switched to another tenant. 2 scripts uploaded. 1 script not tried.",
    );
  });
});
