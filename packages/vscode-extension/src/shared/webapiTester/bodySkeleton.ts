import type { ApiSchema, ApiSchemas, JsonValue } from "@ejfasting/webapi-spec";

/** How many levels of named schemas the skeleton fills in before using `null`. */
export const DEFAULT_SKELETON_DEPTH = 2;

/**
 * Builds an example JSON value from a schema, to pre-fill a request body. Objects get every
 * property that is not read-only, arrays are empty, and strings, numbers and booleans get
 * empty values (or the first enum value). Named schemas are followed up to `maxDepth` levels,
 * and a schema that refers back to itself becomes `null`, so recursive schemas stay small.
 * @param schema - The body schema.
 * @param schemas - Named schemas, by name.
 * @param maxDepth - How many named schemas deep to go.
 * @returns The example value.
 */
export function bodySkeleton(
  schema: ApiSchema,
  schemas: ApiSchemas,
  maxDepth: number = DEFAULT_SKELETON_DEPTH,
): JsonValue {
  return skeleton(schema, schemas, maxDepth, []);
}

function skeleton(
  schema: ApiSchema,
  schemas: ApiSchemas,
  depthLeft: number,
  seen: readonly string[],
): JsonValue {
  if (schema.ref !== undefined) {
    const target = schemas[schema.ref];
    if (!target || depthLeft <= 0 || seen.includes(schema.ref)) {
      return null;
    }
    return skeleton(target, schemas, depthLeft - 1, [...seen, schema.ref]);
  }
  if (schema.enum !== undefined && schema.enum.length > 0) {
    return schema.enum[0] ?? null;
  }
  switch (schema.type) {
    case "array":
      return [];
    case "integer":
    case "number":
      return 0;
    case "boolean":
      return false;
    case "string":
      return "";
  }
  if (schema.properties !== undefined) {
    return Object.fromEntries(
      Object.entries(schema.properties)
        .filter(([, property]) => property.readOnly !== true)
        .map(([name, property]) => [name, skeleton(property, schemas, depthLeft, seen)]),
    );
  }
  return schema.type === "object" ? {} : null;
}
