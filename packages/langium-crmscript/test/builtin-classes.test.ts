import { builtins } from "@ejfasting/crmscript-builtins";
import { AstUtils, URI } from "langium";
import type { LangiumSharedServices } from "langium/lsp";
import { beforeEach, describe, expect, it } from "vite-plus/test";
import { BuiltinClasses } from "../src/builtin/builtin-classes.js";
import { BUILTIN_LIBRARY_URI } from "../src/builtin/workspace-manager.js";
import { createMemoryWorkspace, parseInWorkspace } from "./helpers/memory-workspace.js";

describe("builtin/builtin-classes", () => {
  let shared: LangiumSharedServices;
  let builtinClasses: BuiltinClasses;

  beforeEach(async () => {
    ({ shared } = await createMemoryWorkspace());
    builtinClasses = new BuiltinClasses(shared);
  });

  // The library never changes in a running server; replacing it here exercises the eviction a
  // rebuild of the library document triggers.
  async function replaceLibrary(): Promise<void> {
    const { LangiumDocuments, LangiumDocumentFactory, DocumentBuilder } = shared.workspace;
    await DocumentBuilder.update([], [BUILTIN_LIBRARY_URI]);
    const library = LangiumDocumentFactory.fromString(builtins, BUILTIN_LIBRARY_URI);
    LangiumDocuments.addDocument(library);
    await DocumentBuilder.build([library]);
  }

  it("keeps the class it found while other documents are built", async () => {
    const before = builtinClasses.classNamed("String");
    await parseInWorkspace(shared, "String s;");

    expect(before).toBeDefined();
    expect(builtinClasses.classNamed("String") === before).toBe(true);
  });

  it("finds the class again when the library document is replaced", async () => {
    const before = builtinClasses.classNamed("String");
    await replaceLibrary();

    const after = builtinClasses.classNamed("String");
    const library = shared.workspace.LangiumDocuments.getDocument(BUILTIN_LIBRARY_URI);
    // Identity is compared as a boolean: a failing toBe would diff two whole syntax trees.
    expect(after === before).toBe(false);
    expect(after !== undefined && AstUtils.getDocument(after) === library).toBe(true);
  });

  it("ignores a class of the same name outside the library", async () => {
    const { LangiumDocuments, LangiumDocumentFactory, DocumentBuilder } = shared.workspace;
    const other = LangiumDocumentFactory.fromString(
      "class String {}",
      URI.parse("memory:///workspace/other.crmscript-definition"),
    );
    LangiumDocuments.addDocument(other);
    await DocumentBuilder.build([other]);
    // Indexed again after the other document, so the library's class is no longer listed first.
    await replaceLibrary();

    const found = builtinClasses.classNamed("String");
    const library = LangiumDocuments.getDocument(BUILTIN_LIBRARY_URI);
    expect(found !== undefined && AstUtils.getDocument(found) === library).toBe(true);
  });
});
