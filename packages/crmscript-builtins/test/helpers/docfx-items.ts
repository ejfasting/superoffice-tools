import type { DocfxItem, DocfxParameter } from "../../src/docfx-yaml.js";
import type { MemberContext } from "../../src/member-convert.js";
import { KnownTypes } from "../../src/type-names.js";

export function method(
  uid: string,
  content: string | undefined,
  parameters: readonly DocfxParameter[] = [],
  returnType?: string,
): DocfxItem {
  const name = uid.slice(
    uid.lastIndexOf(".", uid.indexOf("(") === -1 ? undefined : uid.indexOf("(")) + 1,
  );
  return {
    uid,
    name,
    type: "Method",
    summary: "\nDoes a thing.\n",
    syntax: { content, parameters, returnType },
  };
}

export function memberContext(
  classNames: readonly string[] = ["Void", "Bool", "Integer", "String", "Byte", "DateTime"],
  enumNames: readonly string[] = [],
): MemberContext & { readonly warnings: string[] } {
  const warnings: string[] = [];
  return {
    types: new KnownTypes(classNames, new Set(enumNames)),
    unresolved: new Set(),
    warn: (message) => warnings.push(message),
    warnings,
  };
}
