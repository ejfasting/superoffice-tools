import { builtins as generated } from "@ejfasting/crmscript-builtins";
import { EmptyFileSystem } from "langium";
import { parseHelper } from "langium/test";
import { describe, expect, it } from "vite-plus/test";
import { builtins } from "../src/builtin/builtins.js";
import { createCrmscriptServices } from "../src/crmscript-module.js";
import type { DefinitionModel } from "../src/generated/ast.js";

describe("built-in library", () => {
  it.each([
    ["hand-kept", builtins],
    ["generated", generated],
  ])("%s library parses and links on its own", async (name, library) => {
    // Fresh services per library, so one library's classes cannot resolve the other's references.
    const services = await createCrmscriptServices(EmptyFileSystem);
    const document = await parseHelper<DefinitionModel>(services.Definition)(library, {
      documentUri: `builtins:///${name}.crmscript-definition`,
    });
    await services.shared.workspace.DocumentBuilder.build([document]);

    expect(document.parseResult.lexerErrors.map((error) => error.message)).toEqual([]);
    expect(document.parseResult.parserErrors.map((error) => error.message)).toEqual([]);
    expect(document.references.filter((ref) => ref.error).map((ref) => ref.$refText)).toEqual([]);
  });
});
