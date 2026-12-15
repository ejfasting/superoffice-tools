import type { AstNode } from "langium";
import {
  isBlock,
  isForeachStatement,
  isFunctionDeclaration,
  isIfStatement,
  isImplementationModel,
  isStruct,
} from "./generated/ast.js";

// A name is visible only after its declaration: not in its own value, and in a script, block or
// struct only from later elements. A function is visible in its own body, and a struct in its own
// members. A declaration that is an unbraced if or else branch is visible nowhere, since its scope
// is that branch. A foreach loop variable is visible only in the loop's body. Order is the index in
// a script's or block's `elements` or a struct's `members`, since code from an #include shares one
// text position.
export function isDeclaredBefore(declaration: AstNode, reference: AstNode): boolean {
  if (isInside(reference, declaration)) {
    return isFunctionDeclaration(declaration) || isStruct(declaration);
  }
  const container = declaration.$container;
  if (isIfStatement(container)) {
    return false;
  }
  if (isForeachStatement(container)) {
    return isInside(reference, container.body);
  }
  if (!isImplementationModel(container) && !isBlock(container) && !isStruct(container)) {
    return true;
  }
  const declared = declaration.$containerIndex;
  const used = elementContaining(reference, container)?.$containerIndex;
  return declared === undefined || used === undefined || declared < used;
}

function isInside(node: AstNode, ancestor: AstNode): boolean {
  return elementContaining(node, ancestor.$container) === ancestor;
}

function elementContaining(node: AstNode, container: AstNode | undefined): AstNode | undefined {
  let current: AstNode | undefined = node;
  while (current && current.$container !== container) {
    current = current.$container;
  }
  return current;
}
