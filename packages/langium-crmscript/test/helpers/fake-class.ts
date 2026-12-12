import type { Class } from "../../src/generated/ast.js";

// The casts are safe because the type system only reads a class's identity and name, not its
// container or the rest of the AST node.
export function createFakeClass(name: string): Class {
  return {
    $type: "Class",
    name,
    constructors: [],
    members: [],
    $container: {} as Class["$container"],
  } as Class;
}
