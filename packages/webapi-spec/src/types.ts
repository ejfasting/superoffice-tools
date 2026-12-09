/**
 * The compact, tool-friendly form of the SuperOffice WebAPI Swagger definitions.
 * Produced by `convertSwagger` and stored as JSON in `data/`.
 */

/** Any JSON value. */
export type JsonValue =
  | string
  | number
  | boolean
  | null
  | readonly JsonValue[]
  | { readonly [key: string]: JsonValue };

/** HTTP methods the WebAPI uses. */
export type HttpMethod = "get" | "post" | "put" | "patch" | "delete";

/** Which Swagger file a catalog was made from. */
export type ApiKind = "rest" | "agents";

/** Where a parameter goes in the request. */
export type ParameterLocation = "path" | "query" | "header";

/** A path, query or header parameter. */
export interface ApiParameter {
  readonly name: string;
  readonly in: ParameterLocation;
  readonly description: string;
  readonly required: boolean;
  /** Swagger type, for example `integer` or `string`; `array` parameters also set `itemType`. */
  readonly type: string;
  readonly format?: string;
  readonly itemType?: string;
  readonly enum?: readonly (string | number)[];
  readonly default?: JsonValue;
}

/** A schema, simplified from Swagger 2.0. References to named schemas use `ref` (the schema's name). */
export interface ApiSchema {
  readonly ref?: string;
  readonly type?: string;
  readonly format?: string;
  readonly description?: string;
  readonly readOnly?: boolean;
  readonly enum?: readonly (string | number)[];
  readonly properties?: Readonly<Record<string, ApiSchema>>;
  readonly items?: ApiSchema;
  readonly additionalProperties?: ApiSchema;
}

/** The JSON body of a request. */
export interface ApiBody {
  readonly description: string;
  readonly required: boolean;
  readonly schema: ApiSchema;
}

/** One endpoint: a method on a path. */
export interface ApiOperation {
  /** The Swagger `operationId`, unique within a catalog. */
  readonly id: string;
  readonly method: HttpMethod;
  /** Path template from the Swagger file, for example `/api/v1/Contact/{contactId}`. */
  readonly path: string;
  readonly summary: string;
  readonly description: string;
  /** Path and query parameters, plus any header parameter that is not a common header. */
  readonly parameters: readonly ApiParameter[];
  readonly body?: ApiBody;
  /** `true` when the endpoint takes a file upload (`formData`), which the catalog does not describe further. */
  readonly fileUpload?: boolean;
}

/** Endpoints that share a Swagger tag, for example `Contact` or `ContactAgent`. */
export interface ApiGroup {
  readonly name: string;
  readonly operations: readonly ApiOperation[];
}

/** Every endpoint of one Swagger file, without schemas. */
export interface ApiCatalog {
  readonly kind: ApiKind;
  readonly title: string;
  /** Optional headers that apply to every endpoint, for example `SO-Language`. Stored once instead of per operation. */
  readonly commonHeaders: readonly ApiParameter[];
  readonly groups: readonly ApiGroup[];
}

/** Named schemas referenced by request bodies, by name. */
export type ApiSchemas = Readonly<Record<string, ApiSchema>>;

/** Where and when the data was downloaded. */
export interface ApiSpecMeta {
  readonly kind: ApiKind;
  readonly sourceUrl: string;
  /** ISO 8601 time of the download. */
  readonly downloadedAt: string;
  /** SHA-256 of the Swagger JSON, so an update that changes nothing is easy to spot. */
  readonly sha256: string;
  readonly operationCount: number;
  readonly schemaCount: number;
}
