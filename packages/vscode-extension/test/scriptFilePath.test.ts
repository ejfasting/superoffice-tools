import { describe, expect, it } from "vite-plus/test";
import {
  isSafeIndexEntry,
  scriptFilePath,
  UnsafeScriptPathError,
} from "../src/shared/explorer/scriptFilePath";

describe("scriptFilePath", () => {
  it("joins the folder and file name, dropping empty segments", () => {
    expect(scriptFilePath("/Customer//Hooks/", "onSave", ".crmscript")).toBe(
      "Customer/Hooks/onSave.crmscript",
    );
    expect(scriptFilePath("", "onSave", ".tsfso")).toBe("onSave.tsfso");
  });

  it("rejects folder segments that leave the folder", () => {
    for (const folder of ["../outside", "Customer/../../x", "./Hooks", "a\\..\\b"]) {
      expect(() => scriptFilePath(folder, "onSave", ".crmscript")).toThrow(UnsafeScriptPathError);
    }
  });

  it("rejects an include ID that is not a plain file name", () => {
    for (const includeId of ["..", "../onSave", "a/b", "a\\b", ""]) {
      expect(() => scriptFilePath("Customer", includeId, ".crmscript")).toThrow(
        UnsafeScriptPathError,
      );
    }
  });
});

describe("isSafeIndexEntry", () => {
  const sha1 = "0123456789abcdef0123456789abcdef01234567";

  it("accepts a workspace-relative path with a SHA1", () => {
    expect(isSafeIndexEntry("/Customer/Hooks/onSave.crmscript", sha1)).toBe(true);
    expect(isSafeIndexEntry("/onSave.crmscript", sha1)).toBe(true);
    // A workspace at a filesystem or drive root stores its keys without the leading slash.
    expect(isSafeIndexEntry("Customer/onSave.crmscript", sha1)).toBe(true);
  });

  it("rejects a path that could leave the workspace", () => {
    for (const path of [
      "/../outside.crmscript",
      "/Customer/../../x",
      "/./x",
      "/Customer//x",
      "/a\\..\\b",
      "//x",
      "/",
      "",
    ]) {
      expect(isSafeIndexEntry(path, sha1)).toBe(false);
    }
  });

  it("rejects a hash that is not a SHA1", () => {
    for (const hash of ["../../secret", sha1.toUpperCase(), sha1.slice(1), `${sha1}0`, ""]) {
      expect(isSafeIndexEntry("/x.crmscript", hash)).toBe(false);
    }
  });
});
