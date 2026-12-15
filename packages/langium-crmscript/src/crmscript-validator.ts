import { AstUtils, isLinkingError, type ValidationAcceptor, type ValidationChecks } from "langium";
import type { AstNode, Linker } from "langium";
import {
  isClass,
  isForStatement,
  isForeachStatement,
  isFunctionDeclaration,
  isVariableDeclaration,
  isWhileStatement,
  type BinaryExpression,
  type BreakStatement,
  type ContinueStatement,
  type CrmscriptAstType,
  type Block,
  type ForStatement,
  type ForeachStatement,
  type FunctionDeclaration,
  type IfStatement,
  type ImplementationModel,
  type IndexExpression,
  type MemberCall,
  type Parameter,
  type PostfixExpression,
  type ReturnStatement,
  type UnaryExpression,
  type VariableDeclaration,
  type WhileStatement,
} from "./generated/ast.js";
import type { CrmscriptServices } from "./crmscript-module.js";
import { inferType, type InferenceContext } from "./type-system/infer.js";
import { isAssignable, reportNotAssignable } from "./type-system/assignment.js";
import { forStartDiagnostic } from "./type-system/for-loop.js";
import { checkForeachTypes } from "./type-system/foreach-loop.js";
import {
  isClassType,
  isFunctionType,
  typeToString,
  type TypeDescription,
} from "./type-system/descriptions.js";
import {
  argumentCount,
  argumentFits,
  callSignatures,
  describeArguments,
  fittingSignature,
  inferCall,
} from "./type-system/call-arguments.js";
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
    Block: (block, accept) => validator.checkDuplicateDeclarations(block, accept),
    IfStatement: (statement, accept) => validator.checkCondition(statement, accept),
    WhileStatement: (statement, accept) => validator.checkCondition(statement, accept),
    ForStatement: (statement, accept) => validator.checkForStatement(statement, accept),
    ForeachStatement: (statement, accept) => validator.checkForeachStatement(statement, accept),
    ReturnStatement: (statement, accept) => validator.checkReturnStatement(statement, accept),
    MemberCall: (call, accept) => validator.checkCall(call, accept),
    BreakStatement: (statement, accept) => validator.checkLoopControl(statement, "break", accept),
    ContinueStatement: (statement, accept) =>
      validator.checkLoopControl(statement, "continue", accept),
  };
  registry.register(checks, validator);
}

export class CrmscriptValidator {
  constructor(
    private readonly inferenceContext: InferenceContext,
    private readonly linker: Linker,
  ) {}

  checkBinaryExpression(expr: BinaryExpression, accept: ValidationAcceptor): void {
    const left = inferType(expr.left, this.inferenceContext);
    const right = inferType(expr.right, this.inferenceContext);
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
    const declared = inferType(declaration, this.inferenceContext);
    const value = inferType(declaration.value, this.inferenceContext);
    if (!isAssignable(value, declared)) {
      reportNotAssignable(value, declared, accept, { node: declaration, property: "value" });
    }
  }

  // A function's parameters share its body's scope. A name declared again in a nested block or a
  // for loop's counter is not reported, since it is a scope of its own.
  checkDuplicateDeclarations(scope: ImplementationModel | Block, accept: ValidationAcceptor): void {
    const parameters = isFunctionDeclaration(scope.$container) ? scope.$container.parameters : [];
    const declarations: ReadonlyArray<VariableDeclaration | Parameter> = [
      ...parameters,
      ...scope.elements.filter(isVariableDeclaration),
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
    const operand = inferType(expr.value, this.inferenceContext);
    if (!isLegalOperation(expr.operator, operand)) {
      accept(
        "error",
        `Cannot perform operation '${expr.operator}' on value of type '${typeToString(operand)}'.`,
        { node: expr },
      );
    }
  }

  checkIndexExpression(expr: IndexExpression, accept: ValidationAcceptor): void {
    const receiver = inferType(expr.receiver, this.inferenceContext);
    if (!canBeIndexed(receiver)) {
      accept("error", `Cannot index a value of type '${typeToString(receiver)}'.`, {
        node: expr,
        property: "receiver",
      });
    }
    const index = inferType(expr.index, this.inferenceContext);
    if (!isLegalIndex(index)) {
      accept("error", `An array index must be of type 'Integer', not '${typeToString(index)}'.`, {
        node: expr,
        property: "index",
      });
    }
  }

  checkForStatement(statement: ForStatement, accept: ValidationAcceptor): void {
    const diagnostic = forStartDiagnostic(statement, this.inferenceContext);
    if (diagnostic) accept("error", diagnostic.message, diagnostic.info);
    this.checkCondition(statement, accept);
  }

  checkForeachStatement(statement: ForeachStatement, accept: ValidationAcceptor): void {
    checkForeachTypes(statement, this.inferenceContext, accept);
  }

  checkCondition(
    statement: IfStatement | WhileStatement | ForStatement,
    accept: ValidationAcceptor,
  ): void {
    if (!statement.condition) {
      return;
    }
    const condition = inferType(statement.condition, this.inferenceContext);
    if (!isLegalCondition(condition)) {
      accept("error", `A condition must be of type 'Bool', not '${typeToString(condition)}'.`, {
        node: statement,
        property: "condition",
      });
    }
  }

  // CRMScript accepts a break or continue outside a loop and ignores it, so this is a warning. A
  // function body is not inside the loop that calls the function.
  checkLoopControl(
    statement: BreakStatement | ContinueStatement,
    keyword: "break" | "continue",
    accept: ValidationAcceptor,
  ): void {
    const enclosing = AstUtils.getContainerOfType(
      statement,
      (node): node is WhileStatement | ForStatement | ForeachStatement | FunctionDeclaration =>
        isWhileStatement(node) ||
        isForStatement(node) ||
        isForeachStatement(node) ||
        isFunctionDeclaration(node),
    );
    if (enclosing && !isFunctionDeclaration(enclosing)) {
      return;
    }
    accept("warning", `A '${keyword}' outside a loop does nothing.`, { node: statement });
  }

  // A return outside any function ends the script and is not checked.
  checkReturnStatement(statement: ReturnStatement, accept: ValidationAcceptor): void {
    const declaration = AstUtils.getContainerOfType(statement, isFunctionDeclaration);
    if (!declaration) {
      return;
    }
    const functionType = inferType(declaration, this.inferenceContext);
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
    const value = inferType(statement.value, this.inferenceContext);
    if (!isAssignable(value, declared)) {
      reportNotAssignable(value, declared, accept, { node: statement, property: "value" });
    }
  }

  // A class without constructors in the library is one the reference does not describe, so a call
  // to it is not checked.
  checkCall(call: MemberCall, accept: ValidationAcceptor): void {
    const target = call.element?.ref;
    const signatures = call.explicitOperationCall
      ? callSignatures(target, this.candidates(call))
      : undefined;
    if (!target || !signatures || signatures.length === 0) {
      return;
    }
    const inferred = inferCall(signatures, call.arguments, this.inferenceContext);
    if (fittingSignature(inferred.signatures, inferred.args) !== undefined) {
      return;
    }
    const name = `'${target.name}'`;
    if (inferred.signatures.length > 1) {
      const kind = isClass(target) ? "constructor" : "overload";
      const message = `No ${kind} of ${name} takes ${describeArguments(inferred)}.`;
      accept("error", message, { node: call, property: "element" });
      return;
    }
    const label = isClass(target) ? `The constructor of ${name}` : name;
    reportArguments(call, label, inferred.signatures[0], inferred.args, accept);
  }

  // The declarations the call's name could link to, among which its overloads are.
  private candidates(call: MemberCall): AstNode[] {
    const found = this.linker.getCandidates({
      reference: call.element,
      container: call,
      property: "element",
    });
    return isLinkingError(found) ? [] : found.flatMap((description) => description.node ?? []);
  }
}

function reportArguments(
  call: MemberCall,
  label: string,
  parameters: readonly TypeDescription[],
  args: readonly TypeDescription[],
  accept: ValidationAcceptor,
): void {
  if (parameters.length !== args.length) {
    const message = `${label} takes ${argumentCount(parameters.length)}, not ${args.length}.`;
    accept("error", message, { node: call, property: "element" });
    return;
  }
  args.forEach((arg, index) => {
    if (!argumentFits(arg, parameters[index])) {
      reportNotAssignable(arg, parameters[index], accept, {
        node: call,
        property: "arguments",
        index,
      });
    }
  });
}
