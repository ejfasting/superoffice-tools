import type {
  SwaggerDocument,
  SwaggerOperation,
  SwaggerParameter,
  SwaggerSchema,
} from "./swagger.js";
import type {
  ApiBody,
  ApiCatalog,
  ApiGroup,
  ApiKind,
  ApiOperation,
  ApiParameter,
  ApiSchema,
  ApiSchemas,
  HttpMethod,
  JsonValue,
  ParameterLocation,
} from "./types.js";

/** The result of converting one Swagger file. */
export interface ConvertedSpec {
  readonly catalog: ApiCatalog;
  /** Only the named schemas that request bodies use, directly or through other schemas. */
  readonly schemas: ApiSchemas;
}

const METHODS: readonly HttpMethod[] = ["get", "post", "put", "patch", "delete"];
const DEFINITION_PREFIX = "#/definitions/";

/**
 * Converts a Swagger 2.0 document into a catalog of endpoints and the schemas their bodies use.
 * Optional header parameters are moved to `commonHeaders`, since every endpoint repeats them.
 * Groups are sorted by name, and operations by path, then method.
 * @param doc - The Swagger document.
 * @param kind - Which SuperOffice API the document describes.
 * @returns The catalog and schemas.
 */
export function convertSwagger(doc: SwaggerDocument, kind: ApiKind): ConvertedSpec {
  const groups = new Map<string, ApiOperation[]>();
  const commonHeaders = new Map<string, ApiParameter>();

  for (const [path, pathItem] of Object.entries(doc.paths)) {
    for (const method of METHODS) {
      const operation = pathItem[method];
      if (!operation) {
        continue;
      }
      const converted = convertOperation(path, method, operation, commonHeaders);
      const group = operation.tags?.[0] ?? "Other";
      groups.set(group, [...(groups.get(group) ?? []), converted]);
    }
  }

  const catalog: ApiCatalog = {
    kind,
    title: doc.info?.title ?? kind,
    commonHeaders: [...commonHeaders.values()],
    groups: [...groups.entries()]
      .map(([name, operations]): ApiGroup => ({ name, operations: sortOperations(operations) }))
      .sort((a, b) => compareText(a.name, b.name)),
  };
  return { catalog, schemas: collectBodySchemas(catalog, doc.definitions ?? {}) };
}

/**
 * Converts a Swagger schema: `$ref`s become schema names, and `additionalProperties: true` is dropped.
 * @param schema - The Swagger schema.
 * @returns The simplified schema.
 */
export function convertSchema(schema: SwaggerSchema): ApiSchema {
  if (schema.$ref !== undefined) {
    return { ref: refName(schema.$ref) };
  }
  const description = cleanText(schema.description);
  return {
    ...(schema.type !== undefined && { type: schema.type }),
    ...(schema.format !== undefined && { format: schema.format }),
    ...(description !== "" && { description }),
    ...(schema.readOnly === true && { readOnly: true }),
    ...(schema.enum !== undefined && { enum: schema.enum }),
    ...(schema.properties !== undefined && {
      properties: Object.fromEntries(
        Object.entries(schema.properties).map(([name, property]) => [
          name,
          convertSchema(property),
        ]),
      ),
    }),
    ...(schema.items !== undefined && { items: convertSchema(schema.items) }),
    ...(typeof schema.additionalProperties === "object" && {
      additionalProperties: convertSchema(schema.additionalProperties),
    }),
  };
}

/**
 * Lists the names of the named schemas a schema refers to, directly (not through other named schemas).
 * @param schema - The schema to search.
 * @returns The referenced names, without duplicates.
 */
export function schemaReferences(schema: ApiSchema): string[] {
  const names = new Set<string>();
  const visit = (current: ApiSchema): void => {
    if (current.ref !== undefined) {
      names.add(current.ref);
      return;
    }
    Object.values(current.properties ?? {}).forEach(visit);
    if (current.items) {
      visit(current.items);
    }
    if (current.additionalProperties) {
      visit(current.additionalProperties);
    }
  };
  visit(schema);
  return [...names];
}

/**
 * Tidies a description from the Swagger file: Windows line endings and `<para />` tags become
 * newlines, and surrounding whitespace is removed.
 * @param text - The description, if any.
 * @returns The cleaned text, or an empty string.
 */
export function cleanText(text: string | undefined): string {
  return (text ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/<para\s*\/>/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function convertOperation(
  path: string,
  method: HttpMethod,
  operation: SwaggerOperation,
  commonHeaders: Map<string, ApiParameter>,
): ApiOperation {
  const parameters: ApiParameter[] = [];
  let body: ApiBody | undefined;
  let fileUpload = false;

  for (const parameter of operation.parameters ?? []) {
    if (parameter.in === "body") {
      body = {
        description: cleanText(parameter.description),
        required: parameter.required === true,
        schema: convertSchema(parameter.schema ?? {}),
      };
      continue;
    }
    if (parameter.in === "formData") {
      fileUpload = true;
      continue;
    }
    const converted = convertParameter(parameter);
    if (!converted) {
      continue;
    }
    if (converted.in === "header" && !converted.required) {
      if (!commonHeaders.has(converted.name)) {
        commonHeaders.set(converted.name, converted);
      }
      continue;
    }
    parameters.push(converted);
  }

  return {
    id: operation.operationId ?? `${method} ${path}`,
    method,
    path,
    summary: cleanText(operation.summary),
    description: cleanText(operation.description),
    parameters,
    ...(body && { body }),
    ...(fileUpload && { fileUpload }),
  };
}

function convertParameter(parameter: SwaggerParameter): ApiParameter | undefined {
  const location = parameterLocation(parameter.in);
  if (!location || parameter.name === undefined) {
    return undefined;
  }
  const defaultValue = toJsonValue(parameter.default);
  return {
    name: parameter.name,
    in: location,
    description: cleanText(parameter.description),
    // Path parameters are always required, whatever the file says.
    required: location === "path" || parameter.required === true,
    type: parameter.type ?? "string",
    ...(parameter.format !== undefined && { format: parameter.format }),
    ...(parameter.items?.type !== undefined && { itemType: parameter.items.type }),
    ...(parameter.enum !== undefined && { enum: parameter.enum }),
    ...(defaultValue !== undefined && { default: defaultValue }),
  };
}

function parameterLocation(location: string | undefined): ParameterLocation | undefined {
  return location === "path" || location === "query" || location === "header"
    ? location
    : undefined;
}

function toJsonValue(value: unknown): JsonValue | undefined {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return value;
  }
  return undefined;
}

function collectBodySchemas(
  catalog: ApiCatalog,
  definitions: Readonly<Record<string, SwaggerSchema>>,
): ApiSchemas {
  const schemas: Record<string, ApiSchema> = {};
  const pending = catalog.groups.flatMap((group) =>
    group.operations.flatMap((operation) =>
      operation.body ? schemaReferences(operation.body.schema) : [],
    ),
  );
  while (pending.length > 0) {
    const name = pending.pop();
    if (name === undefined || name in schemas) {
      continue;
    }
    const definition = definitions[name];
    if (!definition) {
      continue;
    }
    const schema = convertSchema(definition);
    schemas[name] = schema;
    pending.push(...schemaReferences(schema));
  }
  return Object.fromEntries(Object.entries(schemas).sort(([a], [b]) => compareText(a, b)));
}

function refName(ref: string): string {
  return ref.startsWith(DEFINITION_PREFIX) ? ref.slice(DEFINITION_PREFIX.length) : ref;
}

function sortOperations(operations: readonly ApiOperation[]): ApiOperation[] {
  return [...operations].sort(
    (a, b) => compareText(a.path, b.path) || METHODS.indexOf(a.method) - METHODS.indexOf(b.method),
  );
}

function compareText(a: string, b: string): number {
  return a.localeCompare(b, "en", { sensitivity: "base" });
}
