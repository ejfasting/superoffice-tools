import type { AstNode, ValidationAcceptor } from "langium";
import {
  isClass,
  isFunctionDeclaration,
  isGlobals,
  isMethodMember,
  type FunctionDeclaration,
  type MemberCall,
  type Globals,
  type MethodMember,
  type Parameter,
} from "../generated/ast.js";
import { isAssignable, reportNotAssignable } from "./assignment.js";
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

// A call's overloads are the callables among the scope's candidates for its name. The scope offers
// only the innermost level that declares the name, so they are all of one kind, apart from a struct
// that shares its name with functions. The candidates come in declaration order, which decides
// between overloads that fit equally well.
export function overloadsAmong(candidates: readonly AstNode[]): Callable[] {
  return candidates.filter(isCallable);
}

// The parameter lists a call to the target is checked against: a class's constructors or the
// target's overloads among the call's candidates. Undefined when the target cannot be called.
export function callSignatures(
  target: AstNode | undefined,
  candidates: readonly AstNode[],
): Parameter[][] | undefined {
  if (isClass(target)) {
    return target.constructors.map((constructor) => constructor.parameters);
  }
  if (isCallable(target)) {
    return overloadsAmong(candidates).map((overload) => overload.parameters);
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

function argumentTypeName(arg: TypeDescription): string {
  return isJudged(arg) ? typeToString(arg) : "unknown";
}

// The types are listed only when some overload takes that many arguments; otherwise the count is
// the mistake.
export function describeArguments({ signatures, args }: InferredCall): string {
  if (args.length === 0 || !signatures.some((parameters) => parameters.length === args.length)) {
    return argumentCount(args.length);
  }
  return `arguments of type (${args.map(argumentTypeName).join(", ")})`;
}

export function argumentCount(count: number): string {
  if (count === 0) return "no arguments";
  return count === 1 ? "1 argument" : `${count} arguments`;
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

export function reportArguments(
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
