import type { ValidationAcceptor, ValidationChecks } from "langium";
import type { BinaryExpression, CrmscriptAstType } from "./generated/ast.js";
import type { CrmscriptServices } from "./crmscript-module.js";
import type { BuiltinClasses } from "./builtin/builtin-classes.js";
import { inferType, type InferenceContext } from "./type-system/infer.js";
import { isAssignable, setErrorMessage } from "./type-system/assignment.js";

export function registerValidationChecks(services: CrmscriptServices): void {
  const registry = services.validation.ValidationRegistry;
  const validator = services.validation.CrmscriptValidator;
  const checks: ValidationChecks<CrmscriptAstType> = {
    BinaryExpression: (expr, accept) => validator.checkBinaryExpression(expr, accept),
  };
  registry.register(checks, validator);
}

export class CrmscriptValidator {
  constructor(private readonly builtinClasses: BuiltinClasses) {}

  checkBinaryExpression(expr: BinaryExpression, accept: ValidationAcceptor): void {
    if (expr.operator !== "=") {
      return;
    }
    const context: InferenceContext = {
      cache: new Map(),
      classNamed: (name) => this.builtinClasses.classNamed(name),
    };
    const left = inferType(expr.left, context);
    const right = inferType(expr.right, context);

    if (!isAssignable(right, left)) {
      setErrorMessage(right, left, expr, accept);
    }
  }
}
