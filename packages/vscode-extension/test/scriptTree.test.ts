import { describe, expect, it } from "vite-plus/test";
import {
  buildScriptTree,
  countScripts,
  filterExtraTables,
  filterScriptTree,
  scriptsInFolder,
  splitScriptPath,
} from "../src/shared/scriptTree";
import type { ExtraTable, ScriptInfo, ScriptTreeEntry } from "../src/shared/explorerData";

function script(primaryKey: number, name: string, path: string): ScriptInfo {
  return { primaryKey, name, path, includeId: name, ejscriptId: String(primaryKey), columns: {} };
}

/** Renders a tree as indented lines, so expectations stay readable. */
function outline(entries: readonly ScriptTreeEntry[], depth = 0): string[] {
  return entries.flatMap((entry) =>
    entry.kind === "script"
      ? [`${"  ".repeat(depth)}${entry.script.name}`]
      : [
          `${"  ".repeat(depth)}${entry.name}/ (${entry.path})`,
          ...outline(entry.children, depth + 1),
        ],
  );
}

describe("splitScriptPath", () => {
  it("drops empty segments", () => {
    expect(splitScriptPath("/Customer//Hooks/")).toEqual(["Customer", "Hooks"]);
    expect(splitScriptPath("")).toEqual([]);
  });
});

describe("buildScriptTree", () => {
  it("nests scripts in folders, folders first, sorted by name", () => {
    const tree = buildScriptTree([
      script(1, "root-script", ""),
      script(2, "c", "/Customer/Hooks/"),
      script(3, "b", "Customer"),
      script(4, "d", "Other"),
      script(5, "a", "Customer/Hooks"),
    ]);
    expect(outline(tree)).toEqual([
      "Customer/ (Customer)",
      "  Hooks/ (Customer/Hooks)",
      "    a",
      "    c",
      "  b",
      "Other/ (Other)",
      "  d",
      "root-script",
    ]);
  });

  it("returns an empty tree for no scripts", () => {
    expect(buildScriptTree([])).toEqual([]);
  });

  it("counts scripts in all folders", () => {
    const tree = buildScriptTree([script(1, "a", "x/y"), script(2, "b", "x"), script(3, "c", "")]);
    expect(countScripts(tree)).toBe(3);
  });
});

describe("scriptsInFolder", () => {
  const scripts = [
    script(1, "a", "Customer"),
    script(2, "b", "Customer/Hooks"),
    script(3, "c", "CustomerOld"),
    script(4, "d", ""),
  ];

  it("includes subfolders but not folders that only share a prefix", () => {
    expect(scriptsInFolder(scripts, "Customer").map((s) => s.name)).toEqual(["a", "b"]);
  });

  it("matches nested folder paths", () => {
    expect(scriptsInFolder(scripts, "/Customer/Hooks").map((s) => s.name)).toEqual(["b"]);
  });
});

describe("filterScriptTree", () => {
  const tree = buildScriptTree([
    script(1, "SendMail", "Customer/Hooks"),
    script(2, "Cleanup", "Customer/Hooks"),
    script(3, "Report", "Reports"),
  ]);

  it("keeps everything for a blank query", () => {
    expect(filterScriptTree(tree, "  ")).toEqual(tree);
  });

  it("keeps matching scripts and the folders that lead to them", () => {
    expect(outline(filterScriptTree(tree, "mail"))).toEqual([
      "Customer/ (Customer)",
      "  Hooks/ (Customer/Hooks)",
      "    SendMail",
    ]);
  });

  it("keeps all content of a folder whose name matches", () => {
    expect(outline(filterScriptTree(tree, "hooks"))).toEqual([
      "Customer/ (Customer)",
      "  Hooks/ (Customer/Hooks)",
      "    Cleanup",
      "    SendMail",
    ]);
  });
});

describe("filterExtraTables", () => {
  const tables: ExtraTable[] = [
    {
      name: "y_car",
      fields: [{ name: "x_brand", type: { code: 10, name: "Text (short)" }, description: "" }],
    },
    {
      name: "y_boat",
      fields: [{ name: "x_length", type: { code: 1, name: "Integer" }, description: "" }],
    },
  ];

  it("matches on table name or field name, case-insensitive", () => {
    expect(filterExtraTables(tables, "BOAT").map((t) => t.name)).toEqual(["y_boat"]);
    expect(filterExtraTables(tables, "brand").map((t) => t.name)).toEqual(["y_car"]);
    expect(filterExtraTables(tables, "")).toEqual(tables);
  });
});
