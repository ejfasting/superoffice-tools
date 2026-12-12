import { describe, expect, it } from "vite-plus/test";
import { filePathOf, indexKeyOf, parseScriptIndex } from "../src/shared/explorer/scriptIndex";

const SHA1 = "a".repeat(40);

describe("parseScriptIndex", () => {
  it("keeps safe entries and counts the ones left out", () => {
    const text = JSON.stringify({
      "/Customer/onSave.crmscript": SHA1,
      "/../outside.crmscript": SHA1,
      "/Customer/bad-hash.crmscript": "not-a-hash",
      "/Customer/number.crmscript": 42,
    });
    expect(parseScriptIndex(text)).toEqual({
      index: { "/Customer/onSave.crmscript": SHA1 },
      dropped: 3,
    });
  });

  it("returns undefined when the text is not a JSON object", () => {
    expect(parseScriptIndex("[]")).toBeUndefined();
    expect(parseScriptIndex("not json")).toBeUndefined();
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
