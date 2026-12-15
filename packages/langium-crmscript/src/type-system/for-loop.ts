import type { AstNode, DiagnosticInfo } from "langium";
import {
  isBinaryExpression,
  isMemberCall,
  isParameter,
  isVariableDeclaration,
  type Expression,
  type ForStatement,
} from "../generated/ast.js";
import { typeToString } from "./descriptions.js";
import { inferType, type InferenceContext } from "./infer.js";
import { isLegalIndex } from "./operator.js";

export interface ForStartDiagnostic {
  readonly message: string;
  readonly info: DiagnosticInfo<AstNode>;
}

export function forStartDiagnostic(
  statement: ForStatement,
  context: InferenceContext,
): ForStartDiagnostic | undefined {
  const { counter, start } = statement;
  if (start && !(isBinaryExpression(start) && start.operator === "=")) {
    return {
      message: "The start of a for loop must be a declaration or an '=' assignment.",
      info: { node: statement, property: "start" },
    };
  }
  if (isBinaryExpression(start) && isNotVariable(start.left)) {
    return {
      message: "The counter of a for loop must be a variable.",
      info: { node: start.left },
    };
  }
  const target = counter ?? (isBinaryExpression(start) ? start.left : undefined);
  if (!target) {
    return undefined;
  }
  const type = inferType(target, context);
  if (isLegalIndex(type)) {
    return undefined;
  }
  return {
    message: `A for loop counter must be of type 'Integer', not '${typeToString(type)}'.`,
    info: counter ? { node: counter, property: "type" } : { node: target },
  };
}

// A name that did not link is reported by the linker, so it is not judged here.
function isNotVariable(expression: Expression): boolean {
  if (!isMemberCall(expression) || expression.previous || expression.explicitOperationCall) {
    return true;
  }
  const target = expression.element?.ref;
  return target !== undefined && !isVariableDeclaration(target) && !isParameter(target);
}
