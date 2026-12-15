import { DocumentCache, type IndexManager, type LangiumSharedCoreServices } from "langium";
import { Class, isClass } from "../generated/ast.js";
import type { BuiltinClassName } from "../type-system/infer.js";
import { BUILTIN_LIBRARY_URI } from "./workspace-manager.js";

const LIBRARY_ONLY = new Set([BUILTIN_LIBRARY_URI.toString()]);

// A found class is kept with the built-in library and dropped when the library changes, which in
// practice is never. Missing names are not cached.
export class BuiltinClasses {
  private readonly found: DocumentCache<BuiltinClassName, Class>;
  private readonly indexManager: IndexManager;

  constructor(shared: LangiumSharedCoreServices) {
    this.found = new DocumentCache(shared);
    this.indexManager = shared.workspace.IndexManager;
  }

  classNamed(name: BuiltinClassName): Class | undefined {
    const cached = this.found.get(BUILTIN_LIBRARY_URI, name);
    if (cached) {
      return cached;
    }
    const node = this.indexManager
      .allElements(Class.$type, LIBRARY_ONLY)
      .find((element) => element.name === name)?.node;
    if (!isClass(node)) {
      return undefined;
    }
    this.found.set(BUILTIN_LIBRARY_URI, name, node);
    return node;
  }
}
