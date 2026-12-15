import { beforeAll, describe, expect, it, vi } from "vite-plus/test";
import { UriUtils, type LangiumDocument, type URI } from "langium";
import type { LangiumSharedServices } from "langium/lsp";
import type { CrmscriptServices } from "../src/crmscript-module.js";
import {
  isVariableDeclaration,
  type ImplementationModel,
  type VariableDeclaration,
} from "../src/generated/ast.js";
import { isClassType, typeToString } from "../src/type-system/descriptions.js";
import { createMemoryWorkspace, MEMORY_WORKSPACE_ROOT } from "./helpers/memory-workspace.js";

describe("InferenceCache", () => {
  let shared: LangiumSharedServices;
  let store: Map<string, string>;
  const edited = UriUtils.joinPath(MEMORY_WORKSPACE_ROOT, "edited.crmscript");
  const untouched = UriUtils.joinPath(MEMORY_WORKSPACE_ROOT, "untouched.crmscript");

  beforeAll(async () => {
    ({ shared, store } = await createMemoryWorkspace());
  });

  async function build(uri: URI, source: string): Promise<LangiumDocument<ImplementationModel>> {
    store.set(uri.toString(), source);
    // A `.crmscript` file parses to an `ImplementationModel`.
    const document = (await shared.workspace.LangiumDocuments.getOrCreateDocument(
      uri,
    )) as LangiumDocument<ImplementationModel>;
    await shared.workspace.DocumentBuilder.build([document], { validation: true });
    return document;
  }

  function declaration(document: LangiumDocument<ImplementationModel>): VariableDeclaration {
    const [first] = document.parseResult.value.elements;
    if (!isVariableDeclaration(first)) throw new Error("Expected a variable declaration.");
    return first;
  }

  function services(): CrmscriptServices {
    // Every `.crmscript` document is served by the services `createCrmscriptServices` builds.
    return shared.ServiceRegistry.getServices(edited) as CrmscriptServices;
  }

  function cachedType(node: VariableDeclaration): string | undefined {
    const type = services().types.InferenceCache.get(node);
    return type && typeToString(type);
  }

  it("drops a changed script's types and keeps the other scripts' types", async () => {
    const editedDocument = await build(edited, "Integer a = 1;");
    const untouchedDocument = await build(untouched, "Integer b = 2;");
    const before = declaration(editedDocument);
    const kept = declaration(untouchedDocument);
    expect(cachedType(before)).toBe("Integer");
    expect(cachedType(kept)).toBe("Integer");

    store.set(edited.toString(), 'String a = "x";');
    await shared.workspace.DocumentBuilder.update([edited], []);

    expect(cachedType(before)).toBeUndefined();
    expect(cachedType(declaration(editedDocument))).toBe("String");
    expect(cachedType(kept)).toBe("Integer");
  });

  it("keeps the types of a script that is only relinked, pointing at the declarations it links to", async () => {
    const changed = UriUtils.joinPath(MEMORY_WORKSPACE_ROOT, "changed.crmscript");
    const relinked = UriUtils.joinPath(MEMORY_WORKSPACE_ROOT, "relinked.crmscript");
    await build(changed, "Integer a = 1;");
    // The unresolved name makes Langium relink this script after any change in the workspace.
    const relinkedDocument = await build(relinked, "Integer b = 2; missing;");
    const kept = declaration(relinkedDocument);
    const before = services().types.InferenceCache.get(kept);
    const link = vi.spyOn(services().references.Linker, "link");

    store.set(changed.toString(), "Integer a = 3;");
    await shared.workspace.DocumentBuilder.update([changed], []);

    expect(link).toHaveBeenCalledWith(relinkedDocument, expect.anything());
    const type = services().types.InferenceCache.get(kept);
    expect(type).toBe(before);
    expect(type && isClassType(type) && type.literal).toBe(kept.type.ref);
    link.mockRestore();
  });
});
