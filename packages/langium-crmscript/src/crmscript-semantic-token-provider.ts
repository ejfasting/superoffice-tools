import type { AstNode } from "langium";
import { AbstractSemanticTokenProvider, type SemanticTokenAcceptor } from "langium/lsp";
import { SemanticTokenTypes } from "vscode-languageserver";
import {
  isBinaryExpression,
  isClass,
  isEnum,
  isEnumMember,
  isFieldMember,
  isFunctionDeclaration,
  isGlobals,
  isMemberCall,
  isMethodMember,
  isNumberExpression,
  isParameter,
  isPostfixExpression,
  isStruct,
  isUnaryExpression,
  isVariableDeclaration,
  type FunctionDeclaration,
  type MemberCall,
  type NamedElement,
  type TypeDeclaration,
  type VariableDeclaration,
} from "./generated/ast.js";
import { getIncludeOrigin } from "./includes/remap.js";
import { isThisReference } from "./type-system/struct-use.js";

/**
 * Colours what the TextMate grammar cannot know: type names, the kind of thing a name refers to,
 * numbers and operators. A declared type is coloured as `class`, or as `struct` when the script
 * declares it.
 */
export class CrmscriptSemanticTokenProvider extends AbstractSemanticTokenProvider {
  protected override highlightElement(node: AstNode, acceptor: SemanticTokenAcceptor): void {
    // Included code is mapped onto its `#include` directive, so its tokens would cover the
    // directive. The root is not pruned: its first token may come from an include.
    if (node.$cstNode && getIncludeOrigin(node.$cstNode)) {
      return;
    }
    if (isVariableDeclaration(node)) {
      acceptor({ node, property: "type", type: declaredTypeToken(node.type.ref) });
      acceptor({
        node,
        property: "name",
        type: variableToken(node),
        modifier: "declaration",
      });
      acceptor({ node, property: "assignment", type: SemanticTokenTypes.operator });
    } else if (isParameter(node)) {
      acceptor({ node, property: "type", type: declaredTypeToken(node.type.ref) });
      acceptor({
        node,
        property: "name",
        type: SemanticTokenTypes.parameter,
        modifier: "declaration",
      });
    } else if (isFunctionDeclaration(node)) {
      acceptor({ node, property: "returnType", type: declaredTypeToken(node.returnType.ref) });
      acceptor({
        node,
        property: "name",
        type: functionToken(node),
        modifier: "declaration",
      });
    } else if (isStruct(node)) {
      acceptor({
        node,
        property: "name",
        type: SemanticTokenTypes.struct,
        modifier: "declaration",
      });
    } else if (isMemberCall(node)) {
      this.highlightCall(node, acceptor);
    } else if (isNumberExpression(node)) {
      acceptor({ node, property: "value", type: SemanticTokenTypes.number });
    } else if (isBinaryExpression(node) || isUnaryExpression(node) || isPostfixExpression(node)) {
      acceptor({ node, property: "operator", type: SemanticTokenTypes.operator });
    }
  }

  private highlightCall(node: MemberCall, acceptor: SemanticTokenAcceptor): void {
    // `this` is a keyword in the grammar and keeps the keyword colour.
    if (isThisReference(node)) {
      return;
    }
    // Linking has finished before the editor asks for tokens; an unresolved name stays uncoloured.
    const type = tokenTypeOf(node.element?.ref);
    if (type) {
      acceptor({ node, property: "element", type });
    }
  }
}

function declaredTypeToken(type: TypeDeclaration | undefined): SemanticTokenTypes {
  return isStruct(type) ? SemanticTokenTypes.struct : SemanticTokenTypes.class;
}

function tokenTypeOf(element: NamedElement | undefined): SemanticTokenTypes | undefined {
  if (isMethodMember(element)) return SemanticTokenTypes.method;
  if (isFunctionDeclaration(element)) return functionToken(element);
  if (isGlobals(element)) return SemanticTokenTypes.function;
  if (isFieldMember(element)) return SemanticTokenTypes.property;
  if (isVariableDeclaration(element)) return variableToken(element);
  if (isParameter(element)) return SemanticTokenTypes.parameter;
  if (isEnum(element)) return SemanticTokenTypes.enum;
  if (isEnumMember(element)) return SemanticTokenTypes.enumMember;
  if (isClass(element)) return SemanticTokenTypes.class;
  if (isStruct(element)) return SemanticTokenTypes.struct;
  return undefined;
}

// A struct's fields and methods are coloured like a class's members.
function variableToken(node: VariableDeclaration): SemanticTokenTypes {
  return isStruct(node.$container) ? SemanticTokenTypes.property : SemanticTokenTypes.variable;
}

function functionToken(node: FunctionDeclaration): SemanticTokenTypes {
  return isStruct(node.$container) ? SemanticTokenTypes.method : SemanticTokenTypes.function;
}
