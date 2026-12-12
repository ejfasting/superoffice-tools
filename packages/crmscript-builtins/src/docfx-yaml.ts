/**
 * The parts of a DocFX `ManagedReference` YAML file that the converter reads. Everything except
 * `uid`, `name` and `type` is optional because the files come from outside and many entries leave
 * fields empty.
 */

export interface DocfxParameter {
  readonly id?: string;
  readonly type?: string;
}

export interface DocfxSyntax {
  readonly content?: string;
  readonly parameters: readonly DocfxParameter[];
  readonly returnType?: string;
}

export interface DocfxItem {
  readonly uid: string;
  readonly name: string;
  readonly type: string;
  readonly summary?: string;
  readonly syntax?: DocfxSyntax;
}

export interface DocfxFile {
  readonly items: readonly DocfxItem[];
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function optionalString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function asParameter(value: unknown): DocfxParameter {
  if (!isRecord(value)) {
    return {};
  }
  return { id: optionalString(value.id), type: optionalString(value.type) };
}

function asSyntax(value: unknown): DocfxSyntax | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const parameters = Array.isArray(value.parameters) ? value.parameters.map(asParameter) : [];
  const returnType = isRecord(value.return) ? optionalString(value.return.type) : undefined;
  return { content: optionalString(value.content), parameters, returnType };
}

function asItem(value: unknown, index: number): DocfxItem {
  if (
    !isRecord(value) ||
    typeof value.uid !== "string" ||
    typeof value.name !== "string" ||
    typeof value.type !== "string"
  ) {
    throw new Error(`Item ${index} has no uid, name or type.`);
  }
  return {
    uid: value.uid,
    name: value.name,
    type: value.type,
    summary: optionalString(value.summary),
    syntax: asSyntax(value.syntax),
  };
}

/** Checks parsed YAML and keeps only the fields the converter reads. */
export function asDocfxFile(yaml: unknown): DocfxFile {
  if (!isRecord(yaml) || !Array.isArray(yaml.items)) {
    throw new Error("Not a DocFX ManagedReference file: it has no items list.");
  }
  return { items: yaml.items.map(asItem) };
}
