import { describe, expect, it } from "vite-plus/test";
import type { ScriptInfo, ScriptTreeEntry } from "../src/shared/explorerData";
import { buildScriptTree } from "../src/shared/scriptTree";
import {
  isTreeNavigationKey,
  treeNavigationAction,
  visibleRows,
} from "../src/shared/treeNavigation";

function script(primaryKey: number, name: string, path: string): ScriptInfo {
  return { primaryKey, name, path, includeId: "", ejscriptId: "", columns: {} };
}

// Customer/            folder:Customer
//   Hooks/             folder:Customer/Hooks
//     OnSave           script:2
//   SendMail           script:1
// Top                  script:3
const TREE: readonly ScriptTreeEntry[] = buildScriptTree([
  script(1, "SendMail", "Customer"),
  script(2, "OnSave", "Customer/Hooks"),
  script(3, "Top", ""),
]);

function rows(open: readonly string[]): ReturnType<typeof visibleRows> {
  return visibleRows(TREE, (path) => open.includes(path));
}

describe("visibleRows", () => {
  it("lists top-level rows and the children of open folders, with levels and parents", () => {
    expect(rows([]).map((row) => row.key)).toEqual(["folder:Customer", "script:3"]);
    expect(
      rows(["Customer"]).map(({ key, level, parentKey, expanded }) => ({
        key,
        level,
        parentKey,
        expanded,
      })),
    ).toEqual([
      { key: "folder:Customer", level: 1, parentKey: undefined, expanded: true },
      { key: "folder:Customer/Hooks", level: 2, parentKey: "folder:Customer", expanded: false },
      { key: "script:1", level: 2, parentKey: "folder:Customer", expanded: false },
      { key: "script:3", level: 1, parentKey: undefined, expanded: false },
    ]);
  });
});

describe("treeNavigationAction", () => {
  const open = rows(["Customer", "Customer/Hooks"]);

  it("moves up, down, home and end, stopping at the edges", () => {
    expect(treeNavigationAction(open, "script:1", "ArrowUp", true)).toEqual({
      kind: "focus",
      key: "script:2",
    });
    expect(treeNavigationAction(open, "script:2", "ArrowDown", true)).toEqual({
      kind: "focus",
      key: "script:1",
    });
    expect(treeNavigationAction(open, "folder:Customer", "ArrowUp", true)).toEqual({
      kind: "none",
    });
    expect(treeNavigationAction(open, "script:3", "ArrowDown", true)).toEqual({ kind: "none" });
    expect(treeNavigationAction(open, "script:2", "Home", true)).toEqual({
      kind: "focus",
      key: "folder:Customer",
    });
    expect(treeNavigationAction(open, "script:2", "End", true)).toEqual({
      kind: "focus",
      key: "script:3",
    });
  });

  it("opens a closed folder with Right, then moves into it", () => {
    const closed = rows([]);
    expect(treeNavigationAction(closed, "folder:Customer", "ArrowRight", true)).toEqual({
      kind: "toggle",
      key: "folder:Customer",
    });
    expect(treeNavigationAction(open, "folder:Customer", "ArrowRight", true)).toEqual({
      kind: "focus",
      key: "folder:Customer/Hooks",
    });
    expect(treeNavigationAction(open, "script:1", "ArrowRight", true)).toEqual({ kind: "none" });
  });

  it("closes an open folder with Left, otherwise moves to the parent", () => {
    expect(treeNavigationAction(open, "folder:Customer/Hooks", "ArrowLeft", true)).toEqual({
      kind: "toggle",
      key: "folder:Customer/Hooks",
    });
    expect(treeNavigationAction(open, "script:2", "ArrowLeft", true)).toEqual({
      kind: "focus",
      key: "folder:Customer/Hooks",
    });
    expect(treeNavigationAction(open, "script:3", "ArrowLeft", true)).toEqual({ kind: "none" });
  });

  it("only moves focus while folders cannot be toggled", () => {
    expect(treeNavigationAction(open, "folder:Customer/Hooks", "ArrowLeft", false)).toEqual({
      kind: "focus",
      key: "folder:Customer",
    });
    expect(treeNavigationAction(rows([]), "folder:Customer", "ArrowRight", false)).toEqual({
      kind: "none",
    });
  });

  it("focuses the first row when the current row is gone", () => {
    expect(treeNavigationAction(open, "script:99", "ArrowDown", true)).toEqual({
      kind: "focus",
      key: "folder:Customer",
    });
  });
});

describe("isTreeNavigationKey", () => {
  it("accepts arrow keys, Home and End only", () => {
    expect(isTreeNavigationKey("ArrowUp")).toBe(true);
    expect(isTreeNavigationKey("End")).toBe(true);
    expect(isTreeNavigationKey("Enter")).toBe(false);
    expect(isTreeNavigationKey("a")).toBe(false);
  });
});
