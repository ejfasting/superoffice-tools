import type { AstNode, DiagnosticInfo, ValidationAcceptor } from "langium";
import { isStruct } from "../generated/ast.js";
import {
  isClassType,
  isFunctionType,
  isNilType,
  TypeDescription,
  typeToString,
} from "./descriptions.js";

export function isAssignable(from: TypeDescription, to: TypeDescription): boolean {
  if (isGeneric(to)) {
    // Any value goes into a Generic without a cast; getting it out again needs one.
    return isClassType(from) || isNilType(from);
  }
  if (isClassType(from)) {
    if (!isClassType(to)) {
      return false;
    }
    return from.dimensions === to.dimensions && from.literal === to.literal;
  }
  if (isNilType(from)) {
    // nil fits any class and any array, but not a struct.
    return isClassType(to) && (to.dimensions > 0 || !isStruct(to.literal));
  }
  if (isFunctionType(from)) {
    if (!isFunctionType(to)) {
      return false;
    }
    if (!isAssignable(from.returnType, to.returnType)) {
      return false;
    }
    if (from.parameters.length !== to.parameters.length) {
      return false;
    }
    for (let i = 0; i < from.parameters.length; i++) {
      const fromParam = from.parameters[i];
      const toParam = to.parameters[i];
      if (!isAssignable(fromParam.type, toParam.type)) {
        return false;
      }
    }
    return true;
  }
  return from.$type === to.$type;
}

export function reportNotAssignable<N extends AstNode>(
  from: TypeDescription,
  to: TypeDescription,
  accept: ValidationAcceptor,
  info: DiagnosticInfo<N>,
): void {
  // An unknown or erroneous value has been reported where it came from.
  if (!(isClassType(from) || isFunctionType(from) || isNilType(from)) || !isClassType(to)) {
    return;
  }
  accept(
    "error",
    `A value of type '${typeToString(from)}' cannot be used where a value of type '${typeToString(to)}' is expected.`,
    info,
  );
}

function isGeneric(type: TypeDescription): boolean {
  return isClassType(type) && type.dimensions === 0 && type.literal.name === "Generic";
}
