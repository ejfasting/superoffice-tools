import { AstUtils, type ValidationAcceptor, type ValidationChecks } from "langium";
import {
  isFunctionDeclaration,
  isVariableDeclaration,
  type BinaryExpression,
  type CrmscriptAstType,
  type ExpressionBlock,
  type ForStatement,
  type IfStatement,
  type ImplementationModel,
  type IndexExpression,
  type Parameter,
  type PostfixExpression,
  type ReturnStatement,
  type UnaryExpression,
  type VariableDeclaration,
  type WhileStatement,
} from "./generated/ast.js";
import type { CrmscriptServices } from "./crmscript-module.js";
import type { BuiltinClasses } from "./builtin/builtin-classes.js";
import { inferType, type InferenceContext } from "./type-system/infer.js";
import { isAssignable, reportNotAssignable } from "./type-system/assignment.js";
import { isClassType, isFunctionType, typeToString } from "./type-system/descriptions.js";
import {
  canBeIndexed,
  isLegalCondition,
  isLegalIndex,
  isLegalOperation,
} from "./type-system/operator.js";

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
    IfStatement: (statement, accept) => validator.checkCondition(statement, accept),
    WhileStatement: (statement, accept) => validator.checkCondition(statement, accept),
    ForStatement: (statement, accept) => validator.checkCondition(statement, accept),
    ReturnStatement: (statement, accept) => validator.checkReturnStatement(statement, accept),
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
      reportNotAssignable(right, left, accept, { node: expr, property: "right" });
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
      reportNotAssignable(value, declared, accept, { node: declaration, property: "value" });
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

  checkCondition(
    statement: IfStatement | WhileStatement | ForStatement,
    accept: ValidationAcceptor,
  ): void {
    if (!statement.condition) {
      return;
    }
    const condition = inferType(statement.condition, this.inferenceContext());
    if (!isLegalCondition(condition)) {
      accept("error", `A condition must be of type 'Bool', not '${typeToString(condition)}'.`, {
        node: statement,
        property: "condition",
      });
    }
  }

  // A return outside any function ends the script and is not checked.
  checkReturnStatement(statement: ReturnStatement, accept: ValidationAcceptor): void {
    const declaration = AstUtils.getContainerOfType(statement, isFunctionDeclaration);
    if (!declaration) {
      return;
    }
    const context = this.inferenceContext();
    const functionType = inferType(declaration, context);
    // An unknown return type has been reported where it was declared.
    if (!isFunctionType(functionType) || !isClassType(functionType.returnType)) {
      return;
    }
    const declared = functionType.returnType;
    const isVoid = declared.dimensions === 0 && declared.literal.name === "Void";
    if (!statement.value) {
      if (!isVoid) {
        accept("error", `A function of type '${typeToString(declared)}' must return a value.`, {
          node: statement,
        });
      }
      return;
    }
    if (isVoid) {
      accept("error", "A Void function cannot return a value.", {
        node: statement,
        property: "value",
      });
      return;
    }
    const value = inferType(statement.value, context);
    if (!isAssignable(value, declared)) {
      reportNotAssignable(value, declared, accept, { node: statement, property: "value" });
    }
  }

  private inferenceContext(): InferenceContext {
    return {
      cache: new Map(),
      classNamed: (name) => this.builtinClasses.classNamed(name),
    };
  }
}
