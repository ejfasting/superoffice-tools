/**
 * The parts of a Swagger 2.0 document that the converter reads. Everything is optional because
 * the files come from outside; the converter falls back to defaults for anything missing.
 */

/** A Swagger 2.0 schema object. */
export interface SwaggerSchema {
  readonly $ref?: string;
  readonly type?: string;
  readonly format?: string;
  readonly description?: string;
  readonly readOnly?: boolean;
  readonly enum?: readonly (string | number)[];
  readonly properties?: Readonly<Record<string, SwaggerSchema>>;
  readonly items?: SwaggerSchema;
  readonly additionalProperties?: SwaggerSchema | boolean;
}

/** A Swagger 2.0 parameter object. */
export interface SwaggerParameter {
  readonly name?: string;
  readonly in?: string;
  readonly description?: string;
  readonly required?: boolean;
  readonly type?: string;
  readonly format?: string;
  readonly items?: SwaggerSchema;
  readonly enum?: readonly (string | number)[];
  readonly default?: unknown;
  readonly schema?: SwaggerSchema;
}

/** A Swagger 2.0 operation object. */
export interface SwaggerOperation {
  readonly operationId?: string;
  readonly tags?: readonly string[];
  readonly summary?: string;
  readonly description?: string;
  readonly parameters?: readonly SwaggerParameter[];
}

/** A Swagger 2.0 document. */
export interface SwaggerDocument {
  readonly swagger: "2.0";
  readonly info?: { readonly title?: string };
  readonly paths: Readonly<Record<string, Readonly<Record<string, SwaggerOperation>>>>;
  readonly definitions?: Readonly<Record<string, SwaggerSchema>>;
}

/**
 * Checks that parsed JSON looks like a Swagger 2.0 document, so the converter can read it.
 * @param json - The parsed JSON.
 * @returns The same value, typed as a Swagger document.
 * @throws Error when the value is not a Swagger 2.0 document with a `paths` object.
 */
export function asSwaggerDocument(json: unknown): SwaggerDocument {
  if (!isRecord(json) || json.swagger !== "2.0") {
    throw new Error("Not a Swagger 2.0 document.");
  }
  if (!isRecord(json.paths)) {
    throw new Error("The Swagger document has no paths.");
  }
  if (json.definitions !== undefined && !isRecord(json.definitions)) {
    throw new Error("The Swagger document's definitions are not an object.");
  }
  // The checks above cover what the converter needs; it reads every other field defensively.
  return json as unknown as SwaggerDocument;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
