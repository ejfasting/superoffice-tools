import type { ValidationAcceptor, ValidationChecks } from "langium";
import {
  isFunctionDeclaration,
  isVariableDeclaration,
  type BinaryExpression,
  type CrmscriptAstType,
  type ExpressionBlock,
  type ImplementationModel,
  type IndexExpression,
  type Parameter,
  type PostfixExpression,
  type UnaryExpression,
  type VariableDeclaration,
} from "./generated/ast.js";
import type { CrmscriptServices } from "./crmscript-module.js";
import type { BuiltinClasses } from "./builtin/builtin-classes.js";
import { inferType, type InferenceContext } from "./type-system/infer.js";
import { isAssignable, setErrorMessage } from "./type-system/assignment.js";
import { typeToString } from "./type-system/descriptions.js";
import { canBeIndexed, isLegalIndex, isLegalOperation } from "./type-system/operator.js";

export function registerValidationChecks(services: CrmscriptServices): void {
  const registry = services.validation.ValidationRegistry;
  const validator = services.validation.CrmscriptValidator;
  const checks: ValidationChecks<CrmscriptAstType> = {
    BinaryExpression: (expr, accept) => validator.checkBinaryExpression(expr, accept),
    UnaryExpression: (expr, accept) => validator.checkSingleOperand(expr, accept),
    PostfixExpression: (expr, accept) => validator.checkSingleOperand(expr, accept),
    IndexExpression: (expr, accept) => validator.checkIndexExpression(expr, accept),
    VariableDeclaration: (declaration, accept) =>
      validator.checkVariableDeclaration(declaration, accept),
    ImplementationModel: (model, accept) => validator.checkDuplicateDeclarations(model, accept),
    ExpressionBlock: (block, accept) => validator.checkDuplicateDeclarations(block, accept),
  };
  registry.register(checks, validator);
}

export class CrmscriptValidator {
  constructor(private readonly builtinClasses: BuiltinClasses) {}

  checkBinaryExpression(expr: BinaryExpression, accept: ValidationAcceptor): void {
    const context = this.inferenceContext();
    const left = inferType(expr.left, context);
    const right = inferType(expr.right, context);
    if (!isLegalOperation(expr.operator, left, right)) {
      accept(
        "error",
        `Cannot perform operation '${expr.operator}' on values of type '${typeToString(left)}' and '${typeToString(right)}'.`,
        { node: expr },
      );
      return;
    }
    if (expr.operator === "=" && !isAssignable(right, left)) {
      setErrorMessage(right, left, accept, { node: expr, property: "right" });
    }
  }

  checkVariableDeclaration(declaration: VariableDeclaration, accept: ValidationAcceptor): void {
    if (!declaration.value) {
      return;
    }
    const context = this.inferenceContext();
    const declared = inferType(declaration, context);
    const value = inferType(declaration.value, context);
    if (!isAssignable(value, declared)) {
      setErrorMessage(value, declared, accept, { node: declaration, property: "value" });
    }
  }

  // A function's parameters share its body's scope. A name declared again in a nested block or a
  // for loop's counter is not reported, since it is a scope of its own.
  checkDuplicateDeclarations(
    scope: ImplementationModel | ExpressionBlock,
    accept: ValidationAcceptor,
  ): void {
    const parameters = isFunctionDeclaration(scope.$container) ? scope.$container.parameters : [];
    const declarations: ReadonlyArray<VariableDeclaration | Parameter> = [
      ...parameters,
      ...scope.types.filter(isVariableDeclaration),
    ];
    const seen = new Set<string>();
    for (const declaration of declarations) {
      if (seen.has(declaration.name)) {
        accept("error", `The name '${declaration.name}' is already declared in this scope.`, {
          node: declaration,
          property: "name",
        });
      }
      seen.add(declaration.name);
    }
  }

  checkSingleOperand(expr: UnaryExpression | PostfixExpression, accept: ValidationAcceptor): void {
    const operand = inferType(expr.value, this.inferenceContext());
    if (!isLegalOperation(expr.operator, operand)) {
      accept(
        "error",
        `Cannot perform operation '${expr.operator}' on value of type '${typeToString(operand)}'.`,
        { node: expr },
      );
    }
  }

  checkIndexExpression(expr: IndexExpression, accept: ValidationAcceptor): void {
    const context = this.inferenceContext();
    const receiver = inferType(expr.receiver, context);
    if (!canBeIndexed(receiver)) {
      accept("error", `Cannot index a value of type '${typeToString(receiver)}'.`, {
        node: expr,
        property: "receiver",
      });
    }
    const index = inferType(expr.index, context);
    if (!isLegalIndex(index)) {
      accept("error", `An array index must be of type 'Integer', not '${typeToString(index)}'.`, {
        node: expr,
        property: "index",
      });
    }
  }

  private inferenceContext(): InferenceContext {
    return {
      cache: new Map(),
      classNamed: (name) => this.builtinClasses.classNamed(name),
    };
  }
}
