import { AstUtils, type ValidationAcceptor } from "langium";
import { isStruct, type Struct, type ThisExpression } from "../generated/ast.js";

// `this` is the struct whose member holds it; outside a struct it has none.
export function structOfThis(node: ThisExpression): Struct | undefined {
  return AstUtils.getContainerOfType(node, isStruct);
}

export function checkThisPlacement(node: ThisExpression, accept: ValidationAcceptor): void {
  if (!structOfThis(node)) {
    accept("error", "'this' can only be used inside a struct.", { node });
  }
}
