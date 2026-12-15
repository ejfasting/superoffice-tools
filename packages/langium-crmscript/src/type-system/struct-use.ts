import type { ValidationAcceptor } from "langium";
import { isStruct, type MemberCall } from "../generated/ast.js";

// Keywords ignore case, so `This` is the keyword too.
export function isThisKeyword(text: string): boolean {
  return text.toLowerCase() === "this";
}

export function isThisReference(call: MemberCall): boolean {
  return isThisKeyword(call.element?.$refText ?? "");
}

// A struct's name only names a type: it is not a value and cannot be called. `this` is the value of
// the struct it is in, which cannot be called either. Returns whether an error was reported.
export function checkStructUse(call: MemberCall, accept: ValidationAcceptor): boolean {
  if (!isStruct(call.element?.ref)) {
    return false;
  }
  const written = call.element.$refText;
  const isThis = isThisReference(call);
  let message: string | undefined;
  if (call.explicitOperationCall) {
    message = isThis
      ? `'${written}' cannot be called.`
      : `'${written}' is a struct and cannot be called.`;
  } else if (!isThis) {
    message = `'${written}' is a struct, not a value.`;
  }
  if (message) {
    accept("error", message, { node: call, property: "element" });
  }
  return message !== undefined;
}
