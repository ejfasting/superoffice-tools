import { builtins } from "@ejfasting/crmscript-builtins";
import { describe, expect, it } from "vite-plus/test";
import { crmscriptServices, parseDefinition } from "./helpers/test-services.js";

describe("generated built-in library", () => {
  it("parses and links without errors", async () => {
    const document = await parseDefinition(builtins, {
      documentUri: "builtins:///generated.crmscript-definition",
    });
    await crmscriptServices.shared.workspace.DocumentBuilder.build([document]);

    expect(document.parseResult.lexerErrors.map((error) => error.message)).toEqual([]);
    expect(document.parseResult.parserErrors.map((error) => error.message)).toEqual([]);
    expect(document.references.filter((ref) => ref.error).map((ref) => ref.$refText)).toEqual([]);
  });
});
