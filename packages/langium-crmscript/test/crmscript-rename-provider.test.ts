import { beforeAll, describe, expect, it } from "vite-plus/test";
import type { LangiumDocument } from "langium";
import type { LangiumServices, LangiumSharedServices, RenameProvider } from "langium/lsp";
import { createMemoryWorkspace, parseInWorkspace } from "./helpers/memory-workspace.js";

const SOURCE = "struct Car { Car self() { return this; } Car other() { return This; } }; Car c;";

describe("CrmscriptRenameProvider", () => {
  let shared: LangiumSharedServices;
  let document: LangiumDocument;
  let provider: RenameProvider;

  beforeAll(async () => {
    ({ shared } = await createMemoryWorkspace());
    document = await parseInWorkspace(shared, SOURCE);
    // The cast is safe because every registered language comes from `createCrmscriptServices`,
    // which builds full LSP services.
    const services = shared.ServiceRegistry.getServices(document.uri) as LangiumServices;
    if (!services.lsp.RenameProvider) throw new Error("Expected a rename provider.");
    provider = services.lsp.RenameProvider;
  });

  function position(text: string): { line: number; character: number } {
    return document.textDocument.positionAt(SOURCE.indexOf(text) + 1);
  }

  function params(text: string, newName = "Vehicle") {
    return { textDocument: { uri: document.uri.toString() }, position: position(text), newName };
  }

  it("renames a struct's name and its uses as a type, but not this", async () => {
    const edit = await provider.rename(document, params("Car {"));
    const replaced = (edit?.changes?.[document.uri.toString()] ?? []).map((change) =>
      document.textDocument.getText(change.range),
    );
    expect(replaced).toEqual(["Car", "Car", "Car", "Car"]);
  });

  it("does not start a rename on this", async () => {
    expect(await provider.prepareRename(document, params("this"))).toBeUndefined();
    expect(await provider.rename(document, params("This"))).toBeUndefined();
  });

  it("still starts a rename on the struct's name", async () => {
    expect(await provider.prepareRename(document, params("Car {"))).toBeDefined();
  });
});
