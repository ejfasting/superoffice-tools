import { describe, expect, it } from "vite-plus/test";
import {
  buildScriptTree,
  countScripts,
  describeFolderContents,
  filterExtraTables,
  filterScriptTree,
  findFolderById,
  scriptsInFolder,
  splitScriptPath,
} from "../src/shared/explorer/scriptTree";
import type { ExtraTable, ScriptTreeEntry } from "../src/shared/explorer/explorerData";
import { folder, script } from "./helpers/scripts";

/**
 * Renders a tree as indented lines, so expectations stay readable.
 * @param entries - The tree.
 * @param depth - The indent level of `entries`.
 * @returns One line per entry.
 */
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
  it("puts every folder under #Scripts, places scripts by folder ID, folders first, by name", () => {
    const tree = buildScriptTree(
      [folder(10, "Customer"), folder(11, "Hooks", 10), folder(12, "Empty"), folder(13, "Other")],
      [
        script(1, "root-script", "#Scripts", 0),
        script(2, "c", "anything", 11),
        script(3, "b", "#Scripts/Customer", 10),
        script(4, "d", "#Scripts/Other", 13),
        script(5, "a", "#Scripts/Customer/Hooks", 11),
      ],
    );
    expect(outline(tree)).toEqual([
      "#Scripts/ (#Scripts)",
      "  Customer/ (#Scripts/Customer)",
      "    Hooks/ (#Scripts/Customer/Hooks)",
      "      a",
      "      c",
      "    b",
      "  Empty/ (#Scripts/Empty)",
      "  Other/ (#Scripts/Other)",
      "    d",
      "  root-script",
    ]);
  });

  it("gives #Scripts folder ID -1 and keeps the folder ID on other folders", () => {
    const [root] = buildScriptTree([folder(10, "Customer")], []);
    expect(root).toMatchObject({ kind: "folder", name: "#Scripts", hierarchyId: -1 });
    expect(root?.kind === "folder" && root.children[0]).toMatchObject({ hierarchyId: 10 });
  });

  it("puts a folder whose parent is not listed directly under #Scripts", () => {
    expect(outline(buildScriptTree([folder(11, "Hooks", 99)], []))).toEqual([
      "#Scripts/ (#Scripts)",
      "  Hooks/ (#Scripts/Hooks)",
    ]);
  });

  it("places a script by its path when its folder is not listed, reusing folders by name", () => {
    const tree = buildScriptTree(
      [folder(10, "Customer")],
      [script(1, "a", "/#Scripts/Customer//Hooks/", 99), script(2, "b", "#Scripts/Customer")],
    );
    expect(outline(tree)).toEqual([
      "#Scripts/ (#Scripts)",
      "  Customer/ (#Scripts/Customer)",
      "    Hooks/ (#Scripts/Customer/Hooks)",
      "      a",
      "    b",
    ]);
    const customer = tree[0]?.kind === "folder" ? tree[0].children[0] : undefined;
    expect(customer).toMatchObject({ hierarchyId: 10 });
    expect(customer?.kind === "folder" && customer.children[0]).toMatchObject({
      hierarchyId: undefined,
    });
  });

  it("places a script without a folder ID and path #Scripts in #Scripts", () => {
    expect(outline(buildScriptTree([], [script(1, "adsa", "#Scripts")]))).toEqual([
      "#Scripts/ (#Scripts)",
      "  adsa",
    ]);
  });

  it("places a script by path under #Scripts even when its path lacks the #Scripts prefix", () => {
    expect(outline(buildScriptTree([], [script(1, "a", "Customer", 99)]))).toEqual([
      "#Scripts/ (#Scripts)",
      "  Customer/ (#Scripts/Customer)",
      "    a",
    ]);
  });

  it("leaves out folders whose parents form a loop, placing their scripts by path", () => {
    const tree = buildScriptTree(
      [folder(1, "A", 2), folder(2, "B", 1)],
      [script(1, "s", "#Scripts/A", 1)],
    );
    expect(outline(tree)).toEqual(["#Scripts/ (#Scripts)", "  A/ (#Scripts/A)", "    s"]);
  });

  it("counts scripts in all folders", () => {
    const tree = buildScriptTree(
      [folder(10, "x"), folder(11, "y", 10)],
      [script(1, "a", "", 11), script(2, "b", "", 10), script(3, "c", "#Scripts", 0)],
    );
    expect(countScripts(tree)).toBe(3);
  });
});

describe("describeFolderContents", () => {
  it("counts the folders and scripts directly in a folder", () => {
    const [root] = buildScriptTree(
      [folder(10, "Customer"), folder(11, "Hooks", 10)],
      [script(1, "a", "", 10), script(2, "b", "#Scripts", 0), script(3, "c", "#Scripts", 0)],
    );
    expect(root?.kind === "folder" && describeFolderContents(root.children)).toBe(
      "3 items (1 folder, 2 scripts)",
    );
    expect(describeFolderContents([])).toBe("0 items");
  });
});

describe("scriptsInFolder", () => {
  const tree = buildScriptTree(
    [folder(10, "Customer"), folder(11, "Hooks", 10), folder(12, "CustomerOld")],
    [
      script(1, "a", "#Scripts/Customer", 10),
      script(2, "b", "#Scripts/Customer/Hooks", 11),
      script(3, "c", "#Scripts/CustomerOld", 12),
      script(4, "d", "#Scripts", 0),
    ],
  );

  it("includes subfolders but not folders that only share a prefix", () => {
    expect(scriptsInFolder(tree, "#Scripts/Customer").map((s) => s.name)).toEqual(["b", "a"]);
  });

  it("matches nested folder paths", () => {
    expect(scriptsInFolder(tree, "/#Scripts/Customer/Hooks").map((s) => s.name)).toEqual(["b"]);
  });

  it("lists every script for #Scripts", () => {
    expect(scriptsInFolder(tree, "#Scripts")).toHaveLength(4);
  });

  it("finds nothing for a folder that is not in the tree", () => {
    expect(scriptsInFolder(tree, "#Scripts/Missing")).toEqual([]);
  });
});

describe("filterScriptTree", () => {
  const tree = buildScriptTree(
    [folder(10, "Customer"), folder(11, "Hooks", 10), folder(12, "Reports")],
    [
      script(1, "SendMail", "#Scripts/Customer/Hooks", 11),
      script(2, "Cleanup", "#Scripts/Customer/Hooks", 11),
      script(3, "Report", "#Scripts/Reports", 12),
    ],
  );

  it("keeps everything for a blank query", () => {
    expect(filterScriptTree(tree, "  ")).toEqual(tree);
  });

  it("keeps matching scripts and the folders that lead to them", () => {
    expect(outline(filterScriptTree(tree, "mail"))).toEqual([
      "#Scripts/ (#Scripts)",
      "  Customer/ (#Scripts/Customer)",
      "    Hooks/ (#Scripts/Customer/Hooks)",
      "      SendMail",
    ]);
  });

  it("keeps all content of a folder whose name matches", () => {
    expect(outline(filterScriptTree(tree, "hooks"))).toEqual([
      "#Scripts/ (#Scripts)",
      "  Customer/ (#Scripts/Customer)",
      "    Hooks/ (#Scripts/Customer/Hooks)",
      "      Cleanup",
      "      SendMail",
    ]);
  });

  it("does not match the name #Scripts", () => {
    expect(filterScriptTree(tree, "#scr")).toEqual([]);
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

describe("findFolderById", () => {
  const tree = buildScriptTree(
    [folder(10, "Customer"), folder(11, "Hooks", 10)],
    [script(1, "a", "#Scripts/Lost", 99)],
  );

  it("finds the #Scripts root by ID -1", () => {
    expect(findFolderById(tree, -1)?.path).toBe("#Scripts");
  });

  it("finds a nested folder", () => {
    expect(findFolderById(tree, 11)?.path).toBe("#Scripts/Customer/Hooks");
  });

  it("finds nothing for an ID that is not in the tree", () => {
    expect(findFolderById(tree, 99)).toBeUndefined();
  });
});
