import { describe, expect, it } from "vite-plus/test";
import {
  filePathOf,
  indexKeyOf,
  parseScriptIndex,
  scriptLinkOf,
  serializeScriptIndex,
  tenantIfUnchanged,
} from "../src/shared/explorer/scriptIndex";
import type { ScriptLink } from "../src/shared/explorer/scriptIndex";

const SHA1 = "a".repeat(40);
const LINK: ScriptLink = { scriptId: 12, tenant: "Cust12345" };

describe("parseScriptIndex", () => {
  it("keeps safe entries and counts the ones left out", () => {
    const text = JSON.stringify({
      "/Customer/onSave.crmscript": SHA1,
      "/../outside.crmscript": SHA1,
      "/Customer/bad-hash.crmscript": "not-a-hash",
      "/Customer/number.crmscript": 42,
    });
    expect(parseScriptIndex(text)).toEqual({
      index: { "/Customer/onSave.crmscript": { sha1: SHA1, link: undefined } },
      dropped: 3,
    });
  });

  it("reads an entry with its link", () => {
    const text = JSON.stringify({ "/Customer/a.tsfso": { sha1: SHA1, ...LINK } });
    expect(parseScriptIndex(text)).toEqual({
      index: { "/Customer/a.tsfso": { sha1: SHA1, link: LINK } },
      dropped: 0,
    });
  });

  it("ignores a scriptType field written by earlier builds, and still links the entry", () => {
    const text = JSON.stringify({ "/a.tsfso": { sha1: SHA1, ...LINK, scriptType: "Unknown" } });
    expect(parseScriptIndex(text)?.index["/a.tsfso"]).toEqual({ sha1: SHA1, link: LINK });
  });

  it("keeps an entry with invalid link fields, as not linked", () => {
    const text = JSON.stringify({
      "/a.tsfso": { sha1: SHA1, scriptId: "12", tenant: "Cust12345" },
      "/b.tsfso": { sha1: SHA1, scriptId: 12, tenant: "" },
      "/c.tsfso": { sha1: SHA1, scriptId: 0, tenant: "Cust12345" },
      "/d.tsfso": { sha1: SHA1, scriptId: 1.5, tenant: "Cust12345" },
    });
    const parsed = parseScriptIndex(text);
    expect(parsed?.dropped).toBe(0);
    expect(Object.values(parsed?.index ?? {}).map((entry) => entry.link)).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
  });

  it("leaves out an object entry whose hash is missing or not safe", () => {
    const text = JSON.stringify({
      "/a.tsfso": { ...LINK },
      "/b.tsfso": { sha1: "../index.json", ...LINK },
    });
    expect(parseScriptIndex(text)).toEqual({ index: {}, dropped: 2 });
  });

  it("returns undefined when the text is not a JSON object", () => {
    expect(parseScriptIndex("[]")).toBeUndefined();
    expect(parseScriptIndex("not json")).toBeUndefined();
  });
});

describe("serializeScriptIndex", () => {
  it("writes linked entries as objects and keeps unlinked ones as a plain hash", () => {
    const index = {
      "/a.tsfso": { sha1: SHA1, link: LINK },
      "/b.crmscript": { sha1: SHA1, link: undefined },
    };
    expect(JSON.parse(serializeScriptIndex(index))).toEqual({
      "/a.tsfso": { sha1: SHA1, ...LINK },
      "/b.crmscript": SHA1,
    });
    expect(parseScriptIndex(serializeScriptIndex(index))).toEqual({ index, dropped: 0 });
  });
});

describe("scriptLinkOf", () => {
  it("links a downloaded script to its ID and tenant", () => {
    expect(scriptLinkOf({ ejscriptId: 7 }, "Cust12345")).toEqual({
      scriptId: 7,
      tenant: "Cust12345",
    });
  });

  it("gives no link without an ID or a tenant", () => {
    expect(scriptLinkOf({}, "Cust12345")).toBeUndefined();
    expect(scriptLinkOf({ ejscriptId: 7 }, undefined)).toBeUndefined();
  });
});

describe("tenantIfUnchanged", () => {
  it("gives the tenant when it stayed the same during the download", () => {
    expect(tenantIfUnchanged("Cust1", "Cust1")).toBe("Cust1");
  });

  it("gives none when the tenant changed or the user was signed out", () => {
    expect(tenantIfUnchanged("Cust1", "Cust2")).toBeUndefined();
    expect(tenantIfUnchanged(undefined, "Cust2")).toBeUndefined();
    expect(tenantIfUnchanged("Cust1", undefined)).toBeUndefined();
  });
});

describe("indexKeyOf and filePathOf", () => {
  it("turn a file inside the workspace into its key and back", () => {
    const key = indexKeyOf("/home/me/scripts", "/home/me/scripts/Customer/onSave.crmscript");
    expect(key).toBe("/Customer/onSave.crmscript");
    expect(filePathOf("/home/me/scripts", key)).toBe("/home/me/scripts/Customer/onSave.crmscript");
  });

  it("handle a workspace at a drive root, whose path ends in a slash", () => {
    const key = indexKeyOf("/c:/", "/c:/Customer/onSave.crmscript");
    expect(key).toBe("Customer/onSave.crmscript");
    expect(filePathOf("/c:/", key)).toBe("/c:/Customer/onSave.crmscript");
  });

  it("never extends the folder's own name with a key that has no leading slash", () => {
    expect(filePathOf("/home/me/scripts", "x.crmscript")).toBe("/home/me/scripts/x.crmscript");
  });
});
