import { describe, expect, it } from "vite-plus/test";
import {
  findScriptByFilePath,
  isSafeIndexEntry,
  pathsBelowFolder,
  scriptFilePath,
  scriptTypeOfFile,
  UnsafeScriptPathError,
} from "../src/shared/explorer/scriptFilePath";
import { script } from "./helpers/scripts";

describe("scriptTypeOfFile", () => {
  it("reads CRMScript from .crmscript and TypeScript from .tsfso", () => {
    expect(scriptTypeOfFile("#Scripts/Customer/onSave.crmscript")).toBe("CRMScript");
    expect(scriptTypeOfFile("#Scripts/Customer/onLoad.tsfso")).toBe("JavaScript");
  });

  it("gives no type for any other extension", () => {
    expect(scriptTypeOfFile("#Scripts/notes.txt")).toBeUndefined();
    expect(scriptTypeOfFile("#Scripts/onSave.crmscript.bak")).toBeUndefined();
  });
});

describe("findScriptByFilePath", () => {
  const scripts = [
    script(1, "onSave", "#Scripts/Customer"),
    script(2, "onLoad", "#Scripts/Customer"),
  ];

  it("finds the script whose folder and include ID give the file's path", () => {
    expect(findScriptByFilePath(scripts, "#Scripts/Customer/onLoad.tsfso")?.primaryKey).toBe(2);
    expect(findScriptByFilePath(scripts, "#Scripts/Customer/onSave.crmscript")?.primaryKey).toBe(1);
  });

  it("finds nothing for another folder or a file that is not a script", () => {
    expect(findScriptByFilePath(scripts, "#Scripts/onSave.crmscript")).toBeUndefined();
    expect(findScriptByFilePath(scripts, "#Scripts/Customer/onSave.txt")).toBeUndefined();
  });
});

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

describe("pathsBelowFolder", () => {
  it("lists each path from below the folder down to the file", () => {
    expect(pathsBelowFolder("/home/me/scripts", "/home/me/scripts/Hooks/onSave.crmscript")).toEqual(
      ["/home/me/scripts/Hooks", "/home/me/scripts/Hooks/onSave.crmscript"],
    );
  });

  it("handles a folder path with a trailing slash, as at a filesystem or drive root", () => {
    expect(pathsBelowFolder("/", "/Hooks/onSave.crmscript")).toEqual([
      "/Hooks",
      "/Hooks/onSave.crmscript",
    ]);
    expect(pathsBelowFolder("/c:/", "/c:/Hooks")).toEqual(["/c:/Hooks"]);
  });

  it("matches a Windows drive letter in either case, and only the drive letter", () => {
    expect(pathsBelowFolder("/C:/repo", "/c:/repo/Linked/onSave.crmscript")).toEqual([
      "/c:/repo/Linked",
      "/c:/repo/Linked/onSave.crmscript",
    ]);
    expect(pathsBelowFolder("/c:/repo", "/C:/repo/Linked")).toEqual(["/c:/repo/Linked"]);
    expect(pathsBelowFolder("/c:/repo", "/c:/Repo/Linked")).toBeUndefined();
  });

  it("lists nothing for the folder itself", () => {
    expect(pathsBelowFolder("/home/me/scripts", "/home/me/scripts")).toEqual([]);
  });

  it("gives undefined for a file outside the folder, including a sibling with the same prefix", () => {
    expect(pathsBelowFolder("/home/me/scripts", "/home/me/other/a.crmscript")).toBeUndefined();
    expect(pathsBelowFolder("/home/me/scripts", "/home/me/scripts2/a.crmscript")).toBeUndefined();
  });
});
