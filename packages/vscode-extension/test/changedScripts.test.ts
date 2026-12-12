import { describe, expect, it } from "vite-plus/test";
import { filterChangedScripts, toChangedScriptItem } from "../src/shared/explorer/changedScripts";

describe("toChangedScriptItem", () => {
  it("splits the path into file name and folder", () => {
    expect(toChangedScriptItem("Customer/Hooks/onSave.crmscript", true)).toEqual({
      path: "Customer/Hooks/onSave.crmscript",
      name: "onSave.crmscript",
      folder: "Customer/Hooks",
      linked: true,
    });
  });

  it("accepts an index key, dropping its leading slash", () => {
    expect(toChangedScriptItem("/Customer/onSave.crmscript", true).path).toBe(
      "Customer/onSave.crmscript",
    );
  });

  it("gives an empty folder for a file at the workspace root", () => {
    expect(toChangedScriptItem("onSave.crmscript", false)).toEqual({
      path: "onSave.crmscript",
      name: "onSave.crmscript",
      folder: "",
      linked: false,
    });
  });
});

describe("filterChangedScripts", () => {
  const items = [
    toChangedScriptItem("Customer/Hooks/onSave.crmscript", true),
    toChangedScriptItem("Sale/report.tsfso", false),
  ];

  it("keeps the scripts whose path contains the filter, ignoring case and spaces around it", () => {
    expect(filterChangedScripts(items, "  HOOKS ")).toEqual([items[0]]);
  });

  it("keeps every script when the filter is blank", () => {
    expect(filterChangedScripts(items, "  ")).toBe(items);
  });
});
