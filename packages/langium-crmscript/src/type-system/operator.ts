import { isClassType, isNilType, TypeDescription } from "./descriptions.js";

const NUMBER_CLASSES = ["Integer", "Float", "Long", "Byte"];
// CRMScript has no operators for these, not even comparisons.
const TIME_CLASSES = ["Date", "DateTime", "Time"];
const ARITHMETIC_OPERATORS = ["+", "-", "*", "/", "%", "+=", "-=", "++", "--"];
const STRING_OPERATORS = ["+", "+="];
const LOGICAL_OPERATORS = ["&&", "||", "!"];
const COMPARISON_OPERATORS = ["<", "<=", ">", ">=", "==", "!="];
const EQUALITY_OPERATORS = ["==", "!="];

// `right` is left out for unary and postfix operators. An operand whose type is unknown, or a
// Generic, is not judged here, so that one mistake is reported once.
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
    return operands.every((operand) => plainClassName(operand) === "Bool");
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
  return isUnchecked(index) || plainClassName(index) === "Integer";
}

function isUnchecked(type: TypeDescription): boolean {
  if (isClassType(type)) {
    return type.dimensions === 0 && type.literal.name === "Generic";
  }
  return !isNilType(type);
}

function plainClassName(type: TypeDescription): string | undefined {
  return isClassType(type) && type.dimensions === 0 ? type.literal.name : undefined;
}

function isArithmetic(operator: string, operands: readonly TypeDescription[]): boolean {
  const name = plainClassName(operands[0]);
  if (!name || operands.some((operand) => plainClassName(operand) !== name)) {
    return false;
  }
  return (
    NUMBER_CLASSES.includes(name) || (name === "String" && STRING_OPERATORS.includes(operator))
  );
}

function isComparison(operator: string, left: TypeDescription, right: TypeDescription): boolean {
  if (isNilType(left) || isNilType(right)) {
    return EQUALITY_OPERATORS.includes(operator);
  }
  if (!isClassType(left) || !isClassType(right)) {
    return false;
  }
  if (left.literal !== right.literal || left.dimensions !== right.dimensions) {
    return false;
  }
  return left.dimensions > 0 || !TIME_CLASSES.includes(left.literal.name);
}
