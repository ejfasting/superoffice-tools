import type { ScriptType } from "@superoffice/webapi";
import { describe, expect, it } from "vite-plus/test";
import {
  filePathOf,
  indexKeyOf,
  parseScriptIndex,
  scriptLinkOf,
  serializeScriptIndex,
} from "../src/shared/explorer/scriptIndex";
import type { ScriptLink } from "../src/shared/explorer/scriptIndex";

const SHA1 = "a".repeat(40);
const LINK: ScriptLink = { scriptId: 12, scriptType: "JavaScript", tenant: "Cust12345" };

// The library's ESM build does not load in tests, so its enum values are written out. `as` is safe:
// these are the enum's string values.
const CRMSCRIPT = "CRMScript" as ScriptType;
const UNKNOWN = "Unknown" as ScriptType;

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

  it("keeps an entry with invalid link fields, as not linked", () => {
    const text = JSON.stringify({
      "/a.tsfso": { sha1: SHA1, scriptId: "12", scriptType: "JavaScript", tenant: "Cust12345" },
      "/b.tsfso": { sha1: SHA1, scriptId: 12, scriptType: "Unknown", tenant: "Cust12345" },
      "/c.tsfso": { sha1: SHA1, scriptId: 12, scriptType: "JavaScript", tenant: "" },
      "/d.tsfso": { sha1: SHA1, scriptId: 0, scriptType: "JavaScript", tenant: "Cust12345" },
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
  it("links a downloaded script to its ID, type and tenant", () => {
    expect(scriptLinkOf({ ejscriptId: 7, scriptType: CRMSCRIPT }, "Cust12345")).toEqual({
      scriptId: 7,
      scriptType: "CRMScript",
      tenant: "Cust12345",
    });
  });

  it("gives no link without an ID, a known script type or a tenant", () => {
    expect(scriptLinkOf({ scriptType: CRMSCRIPT }, "Cust12345")).toBeUndefined();
    expect(scriptLinkOf({ ejscriptId: 7, scriptType: UNKNOWN }, "Cust12345")).toBeUndefined();
    expect(scriptLinkOf({ ejscriptId: 7, scriptType: CRMSCRIPT }, undefined)).toBeUndefined();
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
