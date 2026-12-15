import { AstNode } from "langium";
import {
  BinaryExpression,
  Class,
  FunctionDeclaration,
  Globals,
  IndexExpression,
  isBinaryExpression,
  isBooleanExpression,
  isClass,
  isEnum,
  isEnumMember,
  isExceptionVariable,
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
  isReturnStatement,
  isStringExpression,
  isThisExpression,
  isUnaryExpression,
  isVariableDeclaration,
  MemberCall,
  MethodMember,
  Parameter,
  TypeDeclaration,
  UnaryExpression,
  VariableDeclaration,
} from "../generated/ast.js";
import {
  ArrayDimensions,
  ClassTypeDescription,
  createClassType,
  createEnumType,
  createErrorType,
  createFunctionType,
  createNilType,
  isClassType,
  isErrorType,
  isFunctionType,
  TypeDescription,
} from "./descriptions.js";
import { isLegalOperation } from "./operator.js";
import { structOfThis } from "./this-expression.js";

export type BuiltinClassName = "String" | "Integer" | "Long" | "Float" | "Bool" | "Void";

export interface TypeCache {
  get(node: AstNode): TypeDescription | undefined;
  set(node: AstNode, type: TypeDescription): void;
  delete(node: AstNode): void;
}

export interface InferenceContext {
  readonly cache: TypeCache;
  readonly classNamed: (name: BuiltinClassName) => Class | undefined;
}

const BOOLEAN_OPERATORS = ["&&", "||", "<", "<=", ">", ">=", "==", "!="];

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
  let type: TypeDescription;
  try {
    type =
      inferNodeType(node, context) ??
      createErrorType("Could not infer type for " + node.$type, node);
  } catch (error) {
    // Resolving a reference can throw, for example on a cycle; the placeholder must not outlive it.
    context.cache.delete(node);
    throw error;
  }
  context.cache.set(node, type);
  return type;
}

function inferNodeType(node: AstNode, context: InferenceContext): TypeDescription | undefined {
  if (isStringExpression(node)) return builtinType("String", context);
  if (isNumberExpression(node)) return builtinType(numberClassName(node.value), context);
  if (isBooleanExpression(node)) return builtinType("Bool", context);
  if (isNilExpression(node)) return createNilType();
  if (isThisExpression(node)) {
    const struct = structOfThis(node);
    return struct ? createClassType(struct) : createErrorType("'this' outside a struct", node);
  }
  if (isFunctionDeclaration(node) || isMethodMember(node) || isGlobals(node)) {
    return inferFunctionType(node, context);
  }
  if (isMemberCall(node)) return inferMemberCallResult(node, context);
  if (isIndexExpression(node)) return inferIndexExpression(node, context);
  if (isVariableDeclaration(node) || isParameter(node)) return inferDeclaredType(node, context);
  if (isFieldMember(node) || isExceptionVariable(node)) return inferType(node.type.ref, context);
  if (isClass(node)) return createClassType(node);
  if (isBinaryExpression(node)) return inferBinaryExpression(node, context);
  if (isUnaryExpression(node)) return inferUnaryExpression(node, context);
  if (isPostfixExpression(node)) {
    return operationResult(node.operator, node, inferType(node.value, context));
  }
  if (isReturnStatement(node)) {
    return node.value ? inferType(node.value, context) : builtinType("Void", context);
  }
  if (isEnum(node)) return createEnumType(node);
  // Scripts have no enum type: a member is an Integer, as the values passed to and from methods.
  if (isEnumMember(node)) return builtinType("Integer", context);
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
  classItem: TypeDeclaration | undefined,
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
  return elementType(receiver);
}

export function elementType(array: ClassTypeDescription): TypeDescription {
  return createClassType(array.literal, array.dimensions === 2 ? 1 : 0);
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
  return operationResult(expr.operator, expr, left, right);
}

function inferUnaryExpression(expr: UnaryExpression, context: InferenceContext): TypeDescription {
  if (expr.operator === "!") {
    return builtinType("Bool", context);
  }
  return operationResult(expr.operator, expr, inferType(expr.value, context));
}

// Every operator that is not Boolean gives the type of its operands, which must already match.
// An operand that is already an error stays the result, so the mistake is reported only once.
function operationResult(
  operator: string,
  node: AstNode,
  left: TypeDescription,
  right?: TypeDescription,
): TypeDescription {
  const failedOperand = [left, right].find((operand) => operand && isErrorType(operand));
  if (failedOperand) {
    return failedOperand;
  }
  if (!isLegalOperation(operator, left, right)) {
    return createErrorType(`Operator '${operator}' does not apply to these operands`, node);
  }
  return left;
}
