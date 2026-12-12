import { describe, expect, it } from "vite-plus/test";
import type { DocfxItem } from "../src/docfx-yaml.js";
import { convertLibrary, type SourceFile } from "../src/library-convert.js";
import { method } from "./helpers/docfx-items.js";

function source(name: string, items: DocfxItem[]): SourceFile {
  return { name, file: { items } };
}

function classItem(uid: string, summary?: string): DocfxItem {
  return { uid, name: uid.split(".").pop() ?? "", type: "Class", summary };
}

const globals = source("CRMScript.Global.Void.yml", [
  classItem("CRMScript.Global.Void", "Global functions"),
  method("CRMScript.Global.Void.print(String)", "Void print(String text)"),
]);
const string = source("CRMScript.Global.String.yml", [classItem("CRMScript.Global.String")]);

describe("convertLibrary", () => {
  it("moves the methods of Global.Void out to the global functions", () => {
    const library = convertLibrary([globals, string]);
    expect(library.globals.map((global) => global.name)).toEqual(["print"]);
    expect(library.namespaces[0]?.classes.find((c) => c.name === "Void")?.methods).toEqual([]);
  });

  it("skips namespace index files and the DataStructure namespace", () => {
    const library = convertLibrary([
      source("CRMScript.Native.yml", [
        { uid: "CRMScript.Native", name: "CRMScript.Native", type: "Namespace" },
      ]),
      source("CRMScript.DataStructure.Array.yml", [classItem("CRMScript.DataStructure.Array")]),
    ]);
    expect(library.namespaces).toEqual([]);
    expect(library.skippedFiles).toEqual([
      "CRMScript.DataStructure.Array.yml",
      "CRMScript.Native.yml",
    ]);
  });

  it("prefixes enums, reads values from summaries and warns about missing ones", () => {
    const library = convertLibrary([
      source("CRMScript.NetServer.ActivityStatus.yml", [
        { uid: "CRMScript.NetServer.ActivityStatus", name: "ActivityStatus", type: "Enum" },
        {
          uid: "CRMScript.NetServer.ActivityStatus.Started",
          name: "Started",
          type: "Field",
          summary: "2: Started",
        },
        {
          uid: "CRMScript.NetServer.ActivityStatus.Other",
          name: "Other",
          type: "Field",
          summary: "Other",
        },
      ]),
    ]);
    expect(library.namespaces[0]?.enums[0]).toMatchObject({
      name: "NSActivityStatus",
      members: [
        { name: "Started", value: 2 },
        { name: "Other", value: 0 },
      ],
    });
    expect(library.warnings).toEqual([
      "CRMScript.NetServer.ActivityStatus: 1 of 2 members have no value; using 0.",
    ]);
  });

  it("skips a class whose name is not an identifier", () => {
    const library = convertLibrary([
      source("CRMScript.Native.Evil.yml", [
        { uid: "CRMScript.Native.Evil", name: "../../src/index", type: "Class" },
      ]),
    ]);
    expect(library.namespaces).toEqual([]);
    expect(library.skippedFiles).toEqual(["CRMScript.Native.Evil.yml"]);
  });

  it("lists types that no class defines", () => {
    const library = convertLibrary([
      globals,
      string,
      source("CRMScript.Native.Timer.yml", [
        classItem("CRMScript.Native.Timer"),
        method("CRMScript.Native.Timer.data()", "NSBinary data()"),
      ]),
    ]);
    expect(library.unresolved).toEqual(["NSBinary"]);
  });
});
