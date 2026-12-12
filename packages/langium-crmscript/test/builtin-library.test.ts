import { builtins as generated } from "@ejfasting/crmscript-builtins";
import { describe, expect, it } from "vite-plus/test";
import { builtins } from "../src/builtin/builtins.js";
import { crmscriptServices, parseDefinition } from "./helpers/test-services.js";

describe("built-in library", () => {
  it.each([
    ["hand-kept", builtins],
    ["generated", generated],
  ])("%s library parses and links without errors", async (name, library) => {
    const document = await parseDefinition(library, {
      documentUri: `builtins:///${name}.crmscript-definition`,
    });
    await crmscriptServices.shared.workspace.DocumentBuilder.build([document]);

    expect(document.parseResult.lexerErrors.map((error) => error.message)).toEqual([]);
    expect(document.parseResult.parserErrors.map((error) => error.message)).toEqual([]);
    expect(document.references.filter((ref) => ref.error).map((ref) => ref.$refText)).toEqual([]);
  });
});
