import type { AstNode } from "langium";
import { isBlock, isFunctionDeclaration, isImplementationModel } from "../generated/ast.js";

// In a script or block a name is visible only after its declaration, and a function also in its
// own body. Order is the index in `elements`, since code from an #include shares one text position.
export function isDeclaredBefore(declaration: AstNode, reference: AstNode): boolean {
  const container = declaration.$container;
  if (!isImplementationModel(container) && !isBlock(container)) {
    return true;
  }
  const user = elementContaining(reference, container);
  const declared = declaration.$containerIndex;
  const used = user?.$containerIndex;
  if (declared === undefined || used === undefined) {
    return true;
  }
  return declared < used || (declared === used && isFunctionDeclaration(declaration));
}

function elementContaining(node: AstNode, container: AstNode): AstNode | undefined {
  let current: AstNode | undefined = node;
  while (current && current.$container !== container) {
    current = current.$container;
  }
  return current;
}
