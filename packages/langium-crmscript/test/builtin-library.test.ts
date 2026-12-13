import { builtins } from "@ejfasting/crmscript-builtins";
import { EmptyFileSystem } from "langium";
import { parseHelper } from "langium/test";
import { describe, expect, it } from "vite-plus/test";
import { createCrmscriptServices } from "../src/crmscript-module.js";
import type { DefinitionModel } from "../src/generated/ast.js";

describe("built-in library", () => {
  it("parses and links on its own", async () => {
    // Fresh services, so classes from another document cannot resolve the library's references.
    const services = await createCrmscriptServices(EmptyFileSystem);
    const document = await parseHelper<DefinitionModel>(services.Definition)(builtins, {
      documentUri: "builtins:///library.crmscript-definition",
    });
    await services.shared.workspace.DocumentBuilder.build([document]);

    expect(document.parseResult.lexerErrors.map((error) => error.message)).toEqual([]);
    expect(document.parseResult.parserErrors.map((error) => error.message)).toEqual([]);
    expect(document.references.filter((ref) => ref.error).map((ref) => ref.$refText)).toEqual([]);
  });
});
