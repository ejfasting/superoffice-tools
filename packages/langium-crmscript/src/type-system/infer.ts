import { AstNode } from "langium";
import {
  BinaryExpression,
  Class,
  Enum,
  FunctionDeclaration,
  isBinaryExpression,
  isBooleanExpression,
  isClass,
  isConstructorCall,
  isEnum,
  isEnumMember,
  isFieldMember,
  isFunctionDeclaration,
  isMemberCall,
  isMethodMember,
  isNilExpression,
  isNumberExpression,
  isParameter,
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
  createClassArrayType,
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

export type BuiltinClassName = "String" | "Integer" | "Float" | "Bool" | "Void";

export interface InferenceContext {
  readonly cache: Map<AstNode, TypeDescription>;
  readonly classNamed: (name: BuiltinClassName) => Class | undefined;
}

const BOOLEAN_OPERATORS = ["and", "or", "<", "<=", ">", ">=", "==", "!="];
const ARITHMETIC_OPERATORS = ["+", "-", "*", "/"];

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
  if (isFunctionDeclaration(node) || isMethodMember(node)) return inferFunctionType(node, context);
  if (isMemberCall(node)) return inferMemberCallResult(node, context);
  if (isVariableDeclaration(node) || isParameter(node)) return inferDeclaredType(node, context);
  if (isFieldMember(node)) return inferType(node.type.ref, context);
  if (isClass(node)) return createClassType(node);
  if (isBinaryExpression(node)) return inferBinaryExpression(node, context);
  if (isUnaryExpression(node)) return inferUnaryExpression(node, context);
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
  return spelling.includes(".") || !Number.isInteger(Number(spelling)) ? "Float" : "Integer";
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
  return isClassType(type) && !type.isArray && type.literal === context.classNamed(name);
}

function inferFunctionType(
  node: FunctionDeclaration | MethodMember,
  context: InferenceContext,
): TypeDescription {
  const returnType = inferType(node.returnType.ref, context);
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
  const classItem = declaration.type.ref;
  if (declaration.array && classItem) {
    return createClassArrayType(classItem);
  }
  return inferType(classItem, context);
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
  if (!ARITHMETIC_OPERATORS.includes(expr.operator)) {
    return createErrorType("Could not infer type from binary expression", expr);
  }
  const isEither = (name: BuiltinClassName): boolean =>
    isBuiltinType(left, name, context) || isBuiltinType(right, name, context);
  if (expr.operator === "+" && isEither("String")) {
    return builtinType("String", context);
  }
  return builtinType(isEither("Float") ? "Float" : "Integer", context);
}

function inferUnaryExpression(expr: UnaryExpression, context: InferenceContext): TypeDescription {
  if (expr.operator === "!") {
    return builtinType("Bool", context);
  }
  const operand = inferType(expr.value, context);
  return builtinType(isBuiltinType(operand, "Float", context) ? "Float" : "Integer", context);
}

export function getClassChain(classItem: Class): Class[] {
  const set = new Set<Class>();
  const value: Class | undefined = classItem;
  while (value && !set.has(value)) {
    set.add(value);
    //value = value.superClass?.ref;
  }
  // Sets preserve insertion order
  return Array.from(set);
}

export function getEnumChain(enumItem: Enum): Enum[] {
  const set = new Set<Enum>();
  const value: Enum | undefined = enumItem;
  while (value && !set.has(value)) {
    set.add(value);
    //value = value.superClass?.ref;
  }
  // Sets preserve insertion order
  return Array.from(set);
}
