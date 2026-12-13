import { AstNode } from "langium";
import {
  BinaryExpression,
  Class,
  Expression,
  FunctionDeclaration,
  Globals,
  IndexExpression,
  isBinaryExpression,
  isBooleanExpression,
  isClass,
  isConstructorCall,
  isEnum,
  isEnumMember,
  isFieldMember,
  isFunctionDeclaration,
  isGlobals,
  isIndexExpression,
  isMemberCall,
  isMethodMember,
  isNilExpression,
  isNumberExpression,
  isParameter,
  isPostfixExpression,
  isPrintStatement,
  isReturnStatement,
  isStringExpression,
  isUnaryExpression,
  isVariableDeclaration,
  MemberCall,
  MethodMember,
  Parameter,
  UnaryExpression,
  VariableDeclaration,
} from "../generated/ast.js";
import {
  ArrayDimensions,
  createClassType,
  createEnumMemberType,
  createEnumType,
  createErrorType,
  createFunctionType,
  createNilType,
  isClassType,
  isFunctionType,
  TypeDescription,
} from "./descriptions.js";

export type BuiltinClassName = "String" | "Integer" | "Long" | "Float" | "Bool" | "Void";

export interface InferenceContext {
  readonly cache: Map<AstNode, TypeDescription>;
  readonly classNamed: (name: BuiltinClassName) => Class | undefined;
}

const BOOLEAN_OPERATORS = ["&&", "||", "<", "<=", ">", ">=", "==", "!="];
const ARITHMETIC_OPERATORS = ["+", "-", "*", "/", "%"];
const COMPOUND_ASSIGNMENT_OPERATORS = ["+=", "-="];

export function inferType(node: AstNode | undefined, context: InferenceContext): TypeDescription {
  if (!node) {
    return createErrorType("Could not infer type for undefined", node);
  }
  const existing = context.cache.get(node);
  if (existing) {
    return existing;
  }
  // A reference back to the node while it is being inferred gets this error instead of looping.
  context.cache.set(node, createErrorType("Recursive definition", node));
  const type =
    inferNodeType(node, context) ?? createErrorType("Could not infer type for " + node.$type, node);
  context.cache.set(node, type);
  return type;
}

function inferNodeType(node: AstNode, context: InferenceContext): TypeDescription | undefined {
  if (isStringExpression(node)) return builtinType("String", context);
  if (isNumberExpression(node)) return builtinType(numberClassName(node.value), context);
  if (isBooleanExpression(node)) return builtinType("Bool", context);
  if (isNilExpression(node)) return createNilType();
  if (isFunctionDeclaration(node) || isMethodMember(node) || isGlobals(node)) {
    return inferFunctionType(node, context);
  }
  if (isMemberCall(node)) return inferMemberCallResult(node, context);
  if (isIndexExpression(node)) return inferIndexExpression(node, context);
  if (isVariableDeclaration(node) || isParameter(node)) return inferDeclaredType(node, context);
  if (isFieldMember(node)) return inferType(node.type.ref, context);
  if (isClass(node)) return createClassType(node);
  if (isBinaryExpression(node)) return inferBinaryExpression(node, context);
  if (isUnaryExpression(node)) return inferUnaryExpression(node, context);
  if (isPostfixExpression(node)) return inferNumericType(node.value, context);
  if (isPrintStatement(node)) return builtinType("Void", context);
  if (isReturnStatement(node)) {
    return node.value ? inferType(node.value, context) : builtinType("Void", context);
  }
  if (isConstructorCall(node) && node.type.ref) return createClassType(node.type.ref);
  if (isEnum(node)) return createEnumType(node);
  if (isEnumMember(node)) return createEnumMemberType(node);
  return undefined;
}

// The spelling decides, so `2.0` is a Float even though its value is whole.
function numberClassName(spelling: string): BuiltinClassName {
  if (spelling.endsWith("L")) return "Long";
  return spelling.includes(".") ? "Float" : "Integer";
}

function builtinType(name: BuiltinClassName, context: InferenceContext): TypeDescription {
  const classItem = context.classNamed(name);
  return classItem
    ? createClassType(classItem)
    : createErrorType(`Built-in class ${name} not found`);
}

function isBuiltinType(
  type: TypeDescription,
  name: BuiltinClassName,
  context: InferenceContext,
): boolean {
  return isClassType(type) && type.dimensions === 0 && type.literal === context.classNamed(name);
}

function inferFunctionType(
  node: FunctionDeclaration | MethodMember | Globals,
  context: InferenceContext,
): TypeDescription {
  const returnType = inferMarkedClassType(node.returnType.ref, node, context);
  const parameters = node.parameters.map((e) => ({
    name: e.name,
    type: inferDeclaredType(e, context),
  }));
  return createFunctionType(returnType, parameters);
}

function inferDeclaredType(
  declaration: VariableDeclaration | Parameter,
  context: InferenceContext,
): TypeDescription {
  return inferMarkedClassType(declaration.type.ref, declaration, context);
}

interface ArrayMarkers {
  readonly array: boolean;
  readonly arrayOfArray: boolean;
}

function inferMarkedClassType(
  classItem: Class | undefined,
  markers: ArrayMarkers,
  context: InferenceContext,
): TypeDescription {
  if (!classItem) {
    return inferType(classItem, context);
  }
  return createClassType(classItem, arrayDimensions(markers));
}

function arrayDimensions(markers: ArrayMarkers): ArrayDimensions {
  if (markers.arrayOfArray) return 2;
  if (markers.array) return 1;
  return 0;
}

function inferIndexExpression(node: IndexExpression, context: InferenceContext): TypeDescription {
  const receiver = inferType(node.receiver, context);
  if (!isClassType(receiver) || receiver.dimensions === 0) {
    return createErrorType("Only an array can be indexed", node);
  }
  return createClassType(receiver.literal, receiver.dimensions === 2 ? 1 : 0);
}

function inferMemberCallResult(node: MemberCall, context: InferenceContext): TypeDescription {
  const type = inferMemberCall(node, context);
  return node.explicitOperationCall && isFunctionType(type) ? type.returnType : type;
}

function inferMemberCall(node: MemberCall, context: InferenceContext): TypeDescription {
  const element = node.element?.ref;
  if (element) {
    if (isVariableDeclaration(element)) {
      return inferDeclaredType(element, context);
    }
    return inferType(element, context);
  } else if (node.explicitOperationCall && node.previous) {
    const previousType = inferType(node.previous, context);
    if (isFunctionType(previousType)) {
      return previousType.returnType;
    }
    return createErrorType("Cannot call operation on non-function type", node);
  }
  return createErrorType("Could not infer type for element " + node.element?.$refText, node);
}

function inferBinaryExpression(expr: BinaryExpression, context: InferenceContext): TypeDescription {
  if (BOOLEAN_OPERATORS.includes(expr.operator)) {
    return builtinType("Bool", context);
  }
  const left = inferType(expr.left, context);
  const right = inferType(expr.right, context);
  if (expr.operator === "=") {
    return right;
  }
  if (COMPOUND_ASSIGNMENT_OPERATORS.includes(expr.operator)) {
    return left;
  }
  if (!ARITHMETIC_OPERATORS.includes(expr.operator)) {
    return createErrorType("Could not infer type from binary expression", expr);
  }
  const isEither = (name: BuiltinClassName): boolean =>
    isBuiltinType(left, name, context) || isBuiltinType(right, name, context);
  if (expr.operator === "+" && isEither("String")) {
    return builtinType("String", context);
  }
  return builtinType(widestNumberClassName([left, right], context), context);
}

function inferUnaryExpression(expr: UnaryExpression, context: InferenceContext): TypeDescription {
  if (expr.operator === "!") {
    return builtinType("Bool", context);
  }
  return inferNumericType(expr.value, context);
}

function inferNumericType(operand: Expression, context: InferenceContext): TypeDescription {
  const type = inferType(operand, context);
  return builtinType(widestNumberClassName([type], context), context);
}

function widestNumberClassName(
  types: readonly TypeDescription[],
  context: InferenceContext,
): BuiltinClassName {
  const isAny = (name: BuiltinClassName): boolean =>
    types.some((type) => isBuiltinType(type, name, context));
  if (isAny("Float")) return "Float";
  if (isAny("Long")) return "Long";
  return "Integer";
}
