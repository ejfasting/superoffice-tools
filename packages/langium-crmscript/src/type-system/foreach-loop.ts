import type { ValidationAcceptor } from "langium";
import type { ForeachStatement } from "../generated/ast.js";
import { isAssignable, reportNotAssignable } from "./assignment.js";
import { isClassType, typeToString } from "./descriptions.js";
import { elementType, inferType, type InferenceContext } from "./infer.js";

export function checkForeachTypes(
  statement: ForeachStatement,
  context: InferenceContext,
  accept: ValidationAcceptor,
): void {
  const collection = inferType(statement.collection, context);
  // An unknown or erroneous collection has been reported where it came from.
  if (!isClassType(collection)) {
    return;
  }
  if (collection.dimensions !== 1) {
    accept(
      "error",
      `A foreach loop needs a one-dimensional array, not a value of type '${typeToString(collection)}'.`,
      { node: statement, property: "collection" },
    );
    return;
  }
  const element = elementType(collection);
  const variable = inferType(statement.variable, context);
  if (!isAssignable(element, variable)) {
    reportNotAssignable(element, variable, accept, {
      node: statement.variable,
      property: "type",
    });
  }
}
