import type { IndexManager } from "langium";
import { Class, isClass } from "../generated/ast.js";
import type { BuiltinClassName } from "../type-system/infer.js";

export class BuiltinClasses {
  private readonly found = new Map<BuiltinClassName, Class>();

  constructor(private readonly indexManager: IndexManager) {}

  classNamed(name: BuiltinClassName): Class | undefined {
    const cached = this.found.get(name);
    if (cached) {
      return cached;
    }
    const node = this.indexManager
      .allElements(Class.$type)
      .find((description) => description.name === name)?.node;
    if (!isClass(node)) {
      return undefined;
    }
    this.found.set(name, node);
    return node;
  }
}
