import type { IndexManager } from "langium";
import { Class, isClass } from "../generated/ast.js";
import type { BuiltinClassName } from "../type-system/infer.js";
import { BUILTIN_LIBRARY_URI } from "./workspaceManager.js";

export class BuiltinClasses {
  private readonly found = new Map<BuiltinClassName, Class>();

  constructor(private readonly indexManager: IndexManager) {}

  // Only the built-in library counts, so a workspace class with the same name cannot replace it.
  classNamed(name: BuiltinClassName): Class | undefined {
    const cached = this.found.get(name);
    if (cached) {
      return cached;
    }
    const node = this.indexManager
      .allElements(Class.$type, new Set([BUILTIN_LIBRARY_URI.toString()]))
      .find((description) => description.name === name)?.node;
    if (!isClass(node)) {
      return undefined;
    }
    this.found.set(name, node);
    return node;
  }
}
