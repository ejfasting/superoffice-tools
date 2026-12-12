import { parseTypeName, type TypeName } from "./type-names.js";

export interface SignatureParameter {
  readonly type: TypeName | undefined;
  readonly name: string | undefined;
}

/** What a `syntax.content` line such as `Void addHeader(String name, String value)` says. */
export interface Signature {
  readonly returnType: TypeName | undefined;
  readonly name: string | undefined;
  /** Undefined when the line has no parameter list, as constructors often write only the class name. */
  readonly parameters: readonly SignatureParameter[] | undefined;
}

const TYPE_THEN_REST = /^([A-Za-z_][\w.]*(?:\s*\[\s*\])*)\s*(.*)$/s;

function parseParameter(text: string): SignatureParameter {
  const match = TYPE_THEN_REST.exec(text);
  if (!match) {
    return { type: undefined, name: undefined };
  }
  // Some entries split a name with a space ("contact Id").
  const name = (match[2] ?? "").replace(/\s+/g, "");
  return { type: parseTypeName(match[1]), name: /^[A-Za-z_]\w*$/.test(name) ? name : undefined };
}

function parseParameters(text: string): readonly SignatureParameter[] {
  return text
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part !== "")
    .map(parseParameter);
}

/**
 * Reads a signature line leniently: the documentation leaves out return types, runs the return
 * type into the name (`Byte[]GetStream()`), qualifies names (`StatLib.addAggregate`) and leaves out
 * parameter names (`toHex(Integer)`). What cannot be read is left undefined.
 */
export function parseSignature(content: string | undefined): Signature {
  const text = (content ?? "").trim();
  const open = text.indexOf("(");
  const close = text.lastIndexOf(")");
  const head = open === -1 ? text : text.slice(0, open).trim();
  const headMatch = /^(.*?)([A-Za-z_][\w.]*)$/s.exec(head);
  const name = headMatch?.[2]?.split(".").pop();
  const returnText = headMatch?.[1]?.trim() ?? "";
  return {
    returnType: returnText === "" ? undefined : parseTypeName(returnText),
    name,
    parameters:
      open === -1 || close < open ? undefined : parseParameters(text.slice(open + 1, close)),
  };
}
