import { describe, expect, it } from "vite-plus/test";
import { scriptFilePath, UnsafeScriptPathError } from "../src/shared/explorer/scriptFilePath";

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
