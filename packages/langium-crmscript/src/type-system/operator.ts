import { isClass, isStruct, type Class } from "../generated/ast.js";
import { isClassType, isFunctionType, isNilType, TypeDescription } from "./descriptions.js";

const NUMBER_CLASSES = ["Integer", "Float", "Long", "Byte"];
// CRMScript has no operators for these, not even comparisons.
const TIME_CLASSES = ["Date", "DateTime", "Time"];
const ARITHMETIC_OPERATORS = ["+", "-", "*", "/", "%", "+=", "-=", "++", "--"];
const STRING_OPERATORS = ["+", "+="];
const LOGICAL_OPERATORS = ["&&", "||", "!"];
const COMPARISON_OPERATORS = ["<", "<=", ">", ">=", "==", "!="];
const EQUALITY_OPERATORS = ["==", "!="];

// `right` is left out for unary and postfix operators. An operand whose type is unknown, an enum
// (how scripts refer to enum members is still open) or a Generic is not judged here.
export function isLegalOperation(
  operator: string,
  left: TypeDescription,
  right?: TypeDescription,
): boolean {
  const operands = right ? [left, right] : [left];
  if (operator === "=" || operands.some(isUnchecked)) {
    return true;
  }
  if (LOGICAL_OPERATORS.includes(operator)) {
    return operands.every((operand) => plainClass(operand)?.name === "Bool");
  }
  if (COMPARISON_OPERATORS.includes(operator)) {
    return right !== undefined && isComparison(operator, left, right);
  }
  if (ARITHMETIC_OPERATORS.includes(operator)) {
    return isArithmetic(operator, operands);
  }
  return true;
}

export function canBeIndexed(receiver: TypeDescription): boolean {
  return isUnchecked(receiver) || (isClassType(receiver) && receiver.dimensions > 0);
}

export function isLegalIndex(index: TypeDescription): boolean {
  return isUnchecked(index) || plainClass(index)?.name === "Integer";
}

export function isLegalCondition(condition: TypeDescription): boolean {
  return isUnchecked(condition) || plainClass(condition)?.name === "Bool";
}

function isUnchecked(type: TypeDescription): boolean {
  if (isClassType(type)) {
    return type.dimensions === 0 && type.literal.name === "Generic";
  }
  return !isNilType(type) && !isFunctionType(type);
}

function isTimeValue(type: TypeDescription): boolean {
  return TIME_CLASSES.includes(plainClass(type)?.name ?? "");
}

// Operators apply only to built-in classes, never to a struct, whatever its name.
function plainClass(type: TypeDescription): Class | undefined {
  return isClassType(type) && type.dimensions === 0 && isClass(type.literal)
    ? type.literal
    : undefined;
}

// CRMScript compares no struct, not with another struct of its type and not with nil.
function isStructValue(type: TypeDescription): boolean {
  return isClassType(type) && type.dimensions === 0 && isStruct(type.literal);
}

function isArithmetic(operator: string, operands: readonly TypeDescription[]): boolean {
  const classItem = plainClass(operands[0]);
  if (!classItem || operands.some((operand) => plainClass(operand) !== classItem)) {
    return false;
  }
  if (NUMBER_CLASSES.includes(classItem.name)) {
    return true;
  }
  return (
    classItem.name === "String" && operands.length === 2 && STRING_OPERATORS.includes(operator)
  );
}

function isComparison(operator: string, left: TypeDescription, right: TypeDescription): boolean {
  if (isTimeValue(left) || isTimeValue(right) || isStructValue(left) || isStructValue(right)) {
    return false;
  }
  if (isNilType(left) || isNilType(right)) {
    return EQUALITY_OPERATORS.includes(operator);
  }
  if (!isClassType(left) || !isClassType(right)) {
    return false;
  }
  if (left.literal !== right.literal || left.dimensions !== right.dimensions) {
    return false;
  }
  return left.dimensions === 0 || EQUALITY_OPERATORS.includes(operator);
}
