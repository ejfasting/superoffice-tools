import { describe, expect, it } from "vite-plus/test";
import { renderClass, renderEnum, renderModules } from "../src/definition-render.js";
import type { BuiltinLibrary } from "../src/library-convert.js";

describe("renderClass", () => {
  it("writes constructors, then methods, with doc comments", () => {
    const text = renderClass({
      name: "Timer",
      summary: "Timer class",
      constructors: [{ parameters: [], summary: undefined }],
      methods: [
        {
          name: "add",
          returnType: "Integer",
          parameters: [{ type: "Integer[]", name: "values" }],
          summary: "Adds.\nEnds with */ inside.",
        },
      ],
    });
    expect(text).toBe(
      [
        "/**",
        " * Timer class",
        " */",
        "class Timer {",
        "    constructor();",
        "    /**",
        "     * Adds.",
        "     * Ends with *\\/ inside.",
        "     */",
        "    Integer add(Integer[] values);",
        "}",
        "",
      ].join("\n"),
    );
  });

  it("writes a class without members on one line", () => {
    expect(renderClass({ name: "Void", summary: undefined, constructors: [], methods: [] })).toBe(
      "class Void {}\n",
    );
  });
});

describe("renderEnum", () => {
  it("separates members with commas", () => {
    const text = renderEnum({
      name: "NSStatus",
      summary: undefined,
      members: [
        { name: "A", value: 0, summary: undefined },
        { name: "B", value: 1, summary: undefined },
      ],
    });
    expect(text).toBe("enum NSStatus {\n    A = 0,\n    B = 1\n}\n");
  });
});

describe("renderModules", () => {
  const library: BuiltinLibrary = {
    namespaces: [
      {
        name: "Global",
        classes: [{ name: "Void", summary: undefined, constructors: [], methods: [] }],
        enums: [],
      },
    ],
    globals: [
      { name: "print", returnType: "Void", parameters: [], summary: "Prints `x` with ${y}." },
    ],
    unresolved: ["NSBinary"],
    skippedFiles: [],
    warnings: [],
  };
  const modules = renderModules(library);

  it("puts the global functions in the Void module and escapes template text", () => {
    expect(modules.get("CRMScript.Global/Void.ts")).toContain("Prints \\`x\\` with \\${y}.");
    expect(modules.get("CRMScript.Global/Void.ts")).toContain("Void print();\nclass Void {}");
  });

  it("joins namespaces and unresolved types in builtins.ts", () => {
    expect(modules.get("CRMScriptGlobal.ts")).toContain(
      'import { definition as Void } from "./CRMScript.Global/Void.js";',
    );
    expect(modules.get("builtins.ts")).toContain("[CRMScriptGlobal, unresolved].join");
    expect(modules.get("unresolved.ts")).toContain("class NSBinary {}");
  });
});
