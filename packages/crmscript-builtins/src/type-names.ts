export interface TypeName {
  readonly base: string;
  /** How many `[]` follow the base name. */
  readonly arrayDepth: number;
}

/**
 * Reads a type from a uid (`CRMScript.Global.Integer[]`) or from signature text (`Integer []`).
 * Keeps only the last dotted part, since the documentation writes some types with a namespace or
 * with a stray `.yml` or `"` after them. Returns undefined when nothing that looks like a type is left.
 */
export function parseTypeName(raw: string | undefined): TypeName | undefined {
  const cleaned = (raw ?? "")
    .replace(/\s+/g, "")
    .replace(/\.yml$/, "")
    .replace(/[".]+$/, "");
  const match = /([A-Za-z_]\w*)((?:\[\])*)$/.exec(cleaned);
  if (!match?.[1]) {
    return undefined;
  }
  return { base: match[1], arrayDepth: (match[2] ?? "").length / 2 };
}

export function formatTypeName(type: TypeName): string {
  return type.base + "[]".repeat(type.arrayDepth);
}

/** The type names a definition may refer to, matched without regard to case. */
export class KnownTypes {
  private readonly byLowerName = new Map<string, string>();

  /**
   * `enumNames` are the documentation's enum names. A reference to one becomes `Integer`, since
   * enums are not classes in the definition grammar and CRMScript passes their values as integers.
   */
  constructor(
    classNames: Iterable<string>,
    private readonly enumNames: ReadonlySet<string>,
  ) {
    for (const name of classNames) {
      this.byLowerName.set(name.toLowerCase(), name);
    }
  }

  /** The type as the definitions write it, or undefined when no class has that name. */
  resolve(type: TypeName): TypeName | undefined {
    if (this.enumNames.has(type.base)) {
      return { base: "Integer", arrayDepth: type.arrayDepth };
    }
    const base = this.byLowerName.get(type.base.toLowerCase());
    return base === undefined ? undefined : { base, arrayDepth: type.arrayDepth };
  }
}
