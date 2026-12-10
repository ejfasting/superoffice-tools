import { describe, expect, it } from "vite-plus/test";
import { toScriptFolders } from "../src/shared/superoffice/scriptFolders";
import { folder } from "./helpers/scripts";

describe("toScriptFolders", () => {
  it("reads a flat list, where a parent ID of -1 means a top-level folder", () => {
    expect(
      toScriptFolders([
        { hierarchyId: 102, name: "javascripts", parentId: -1 },
        { hierarchyId: 103, name: "Contact", parentId: 102 },
      ]),
    ).toEqual([folder(102, "javascripts"), folder(103, "Contact", 102)]);
  });

  it("reads nested children, taking the parent from the nesting when parentId is missing", () => {
    expect(
      toScriptFolders([
        { hierarchyId: 1, name: "Customer", children: [{ hierarchyId: 2, name: "Hooks" }] },
      ]),
    ).toEqual([folder(1, "Customer"), folder(2, "Hooks", 1)]);
  });

  it("keeps a folder that is listed both nested and flat once", () => {
    expect(
      toScriptFolders([
        { hierarchyId: 1, name: "Customer", children: [{ hierarchyId: 2, name: "Hooks" }] },
        { hierarchyId: 2, name: "Hooks", parentId: 1 },
      ]),
    ).toEqual([folder(1, "Customer"), folder(2, "Hooks", 1)]);
  });

  it("skips entries without an ID or a name", () => {
    expect(
      toScriptFolders([
        { hierarchyId: 0, name: "Nothing" },
        { hierarchyId: 3, name: "" },
      ]),
    ).toEqual([]);
  });
});
