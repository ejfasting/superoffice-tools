import type { AstNode } from "langium";
import {
  isClass,
  isDefinitionModel,
  isForStatement,
  isIfStatement,
  isFunctionDeclaration,
  isGlobals,
  isMethodMember,
  type FunctionDeclaration,
  type Globals,
  type MethodMember,
  type Parameter,
} from "../generated/ast.js";
import { isAssignable } from "./assignment.js";
import { inferType, type InferenceContext } from "./infer.js";
import {
  isClassType,
  isFunctionType,
  isNilType,
  typeToString,
  type TypeDescription,
} from "./descriptions.js";

export type Callable = FunctionDeclaration | MethodMember | Globals;

export function isCallable(node: AstNode | undefined): node is Callable {
  return isFunctionDeclaration(node) || isMethodMember(node) || isGlobals(node);
}

// Overloads are the declarations of the same kind and name next to each other: in one class, in
// the built-in library's global functions, or in one script or block. The order is the
// declaration order, which decides between overloads that fit equally well.
export function overloadsOf(callable: Callable): Callable[] {
  return siblingsOf(callable).filter(
    (node): node is Callable =>
      isCallable(node) && node.$type === callable.$type && node.name === callable.name,
  );
}

function siblingsOf(callable: Callable): readonly AstNode[] {
  const container = callable.$container;
  if (isClass(container)) return container.members;
  if (isDefinitionModel(container)) return container.definitionelements;
  // A for loop's counter and an if statement's unbraced declaration are variables, never functions.
  if (isForStatement(container) || isIfStatement(container)) return [callable];
  return container.declarations;
}

// The parameter lists a call to the target is checked against: a class's constructors or a
// function's overloads. Undefined when the target cannot be called.
export function callSignatures(target: AstNode | undefined): Parameter[][] | undefined {
  if (isClass(target)) {
    return target.constructors.map((constructor) => constructor.parameters);
  }
  if (isCallable(target)) {
    return overloadsOf(target).map((overload) => overload.parameters);
  }
  return undefined;
}

export function fittingSignature(
  signatures: readonly (readonly TypeDescription[])[],
  args: readonly TypeDescription[],
): number | undefined {
  const index = signatures.findIndex((parameters) => argumentsFit(parameters, args));
  return index === -1 ? undefined : index;
}

export function argumentsFit(
  parameters: readonly TypeDescription[],
  args: readonly TypeDescription[],
): boolean {
  return (
    parameters.length === args.length &&
    args.every((arg, index) => argumentFits(arg, parameters[index]))
  );
}

// An argument or parameter of unknown type (an error, an enum) has been reported where it came
// from, or is not judged yet, so it fits. A Generic argument is judged: it needs a cast.
export function argumentFits(arg: TypeDescription, parameter: TypeDescription): boolean {
  if (!isJudged(arg) || !isJudged(parameter)) {
    return true;
  }
  return isAssignable(arg, parameter);
}

function isJudged(type: TypeDescription): boolean {
  return isClassType(type) || isNilType(type) || isFunctionType(type);
}

export function argumentTypeName(arg: TypeDescription): string {
  return isJudged(arg) ? typeToString(arg) : "unknown";
}

export interface InferredCall {
  readonly signatures: TypeDescription[][];
  readonly args: TypeDescription[];
}

export function inferCall(
  signatures: readonly (readonly Parameter[])[],
  args: readonly AstNode[],
  context: InferenceContext,
): InferredCall {
  return {
    signatures: signatures.map((parameters) => parameters.map((p) => inferType(p, context))),
    args: args.map((arg) => inferType(arg, context)),
  };
}
