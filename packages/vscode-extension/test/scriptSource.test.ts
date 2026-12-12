import type { ScriptType } from "@superoffice/webapi";
import { describe, expect, it } from "vite-plus/test";
import { scriptSourceOf, sourceFieldOf } from "../src/shared/superoffice/scriptSource";

// The library's ESM build does not load in tests, so its enum values are written out. `as` is safe:
// these are the enum's string values.
const CRMSCRIPT = "CRMScript" as ScriptType;
const JAVASCRIPT = "JavaScript" as ScriptType;

describe("scriptSourceOf", () => {
  it("reads a CRMScript script's code from source", () => {
    expect(scriptSourceOf({ scriptType: CRMSCRIPT, source: "print('hi');", sourceCode: "" })).toBe(
      "print('hi');",
    );
  });

  it("reads a TypeScript script's code from sourceCode", () => {
    expect(scriptSourceOf({ scriptType: JAVASCRIPT, source: "", sourceCode: "let a = 1;" })).toBe(
      "let a = 1;",
    );
  });

  it("returns an empty string when the script has no code", () => {
    expect(scriptSourceOf({ scriptType: CRMSCRIPT })).toBe("");
  });
});

describe("sourceFieldOf", () => {
  it("uploads CRMScript code to source and TypeScript code to sourceCode", () => {
    expect(sourceFieldOf("CRMScript")).toBe("source");
    expect(sourceFieldOf("JavaScript")).toBe("sourceCode");
  });
});
