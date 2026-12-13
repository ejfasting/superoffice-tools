import { AstNode } from "langium";
import { Class, Enum, EnumMember, Include } from "../generated/ast.js";

export type TypeDescription =
  | NilTypeDescription
  | FunctionTypeDescription
  | ClassTypeDescription
  | EnumTypeDescription
  | EnumMemberTypeDescription
  | ErrorType
  | IncludeTypeDescription;

export interface NilTypeDescription {
  readonly $type: "nil";
}

export function createNilType(): NilTypeDescription {
  return {
    $type: "nil",
  };
}

export function isNilType(item: TypeDescription): item is NilTypeDescription {
  return item.$type === "nil";
}

export interface FunctionTypeDescription {
  readonly $type: "function";
  readonly returnType: TypeDescription;
  readonly parameters: FunctionParameter[];
}

export interface FunctionParameter {
  name: string;
  type: TypeDescription;
}

export function createFunctionType(
  returnType: TypeDescription,
  parameters: FunctionParameter[],
): FunctionTypeDescription {
  return {
    $type: "function",
    parameters,
    returnType,
  };
}

export function isFunctionType(item: TypeDescription): item is FunctionTypeDescription {
  return item.$type === "function";
}

// CRMScript has arrays of one and two dimensions (`String[]`, `String[][]`); 0 is not an array.
export type ArrayDimensions = 0 | 1 | 2;

// String, Integer, Float, Bool and Void are classes from the built-in library too, so a literal
// and a declaration of the same type share one description.
export interface ClassTypeDescription {
  readonly $type: "class";
  readonly literal: Class;
  readonly dimensions: ArrayDimensions;
}

export function createClassType(
  literal: Class,
  dimensions: ArrayDimensions = 0,
): ClassTypeDescription {
  return {
    $type: "class",
    literal,
    dimensions,
  };
}

export function isClassType(item: TypeDescription): item is ClassTypeDescription {
  return item.$type === "class";
}

export interface EnumTypeDescription {
  readonly $type: "enum";
  readonly literal: Enum;
}

export function createEnumType(literal: Enum): EnumTypeDescription {
  return {
    $type: "enum",
    literal,
  };
}

export function isEnumType(item: TypeDescription): item is EnumTypeDescription {
  return item.$type === "enum";
}

export interface EnumMemberTypeDescription {
  readonly $type: "enumMember";
  readonly literal: EnumMember;
}

export function createEnumMemberType(literal: EnumMember): EnumMemberTypeDescription {
  return {
    $type: "enumMember",
    literal,
  };
}

export function isEnumMemberType(item: TypeDescription): item is EnumMemberTypeDescription {
  return item.$type === "enumMember";
}

export interface IncludeTypeDescription {
  readonly $type: "include";
  readonly literal: Include;
}

export function createIncludeType(literal: Include): IncludeTypeDescription {
  return {
    $type: "include",
    literal,
  };
}

export function isIncludeType(item: TypeDescription): item is IncludeTypeDescription {
  return item.$type === "include";
}

export interface ErrorType {
  readonly $type: "error";
  readonly source?: AstNode;
  readonly message: string;
}

export function createErrorType(message: string, source?: AstNode): ErrorType {
  return {
    $type: "error",
    message,
    source,
  };
}

export function isErrorType(item: TypeDescription): item is ErrorType {
  return item.$type === "error";
}

export function typeToString(item: TypeDescription): string {
  if (isClassType(item)) {
    return item.literal.name + "[]".repeat(item.dimensions);
  } else if (isFunctionType(item)) {
    const params = item.parameters.map((e) => `${e.name}: ${typeToString(e.type)}`).join(", ");
    return `(${params}) => ${typeToString(item.returnType)}`;
  } else {
    return item.$type;
  }
}
