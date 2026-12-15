import type { ValidationAcceptor } from "langium";
import type { ThrowStatement } from "../generated/ast.js";
import { isClassType, isErrorType, typeToString } from "./descriptions.js";
import { inferType, type InferenceContext } from "./infer.js";

export function checkThrowType(
  statement: ThrowStatement,
  context: InferenceContext,
  accept: ValidationAcceptor,
): void {
  const value = inferType(statement.value, context);
  // An erroneous value has been reported where it came from.
  if (isErrorType(value)) {
    return;
  }
  if (!isClassType(value) || value.dimensions !== 0 || value.literal.name !== "String") {
    accept("error", `A throw needs a String, not a value of type '${typeToString(value)}'.`, {
      node: statement,
      property: "value",
    });
  }
}
