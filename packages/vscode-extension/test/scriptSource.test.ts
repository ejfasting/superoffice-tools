import type { ScriptType } from "@superoffice/webapi";
import { describe, expect, it } from "vite-plus/test";
import { scriptSourceOf } from "../src/shared/superoffice/scriptSource";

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
