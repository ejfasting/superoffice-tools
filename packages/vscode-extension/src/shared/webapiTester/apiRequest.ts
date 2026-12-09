import type { ApiKind, ApiOperation, ApiParameter } from "@ejfasting/webapi-spec";
import { errorSentence } from "../errors";
import { isRecord, isStringRecord } from "../unknownValue";

/** What the user filled in on a request tab. Empty strings mean "not set". */
export interface RequestInput {
  /** Path, query and header parameter values, by parameter name. */
  readonly params: Readonly<Record<string, string>>;
  /** Values for the catalog's common headers, by header name. */
  readonly headers: Readonly<Record<string, string>>;
  /** The JSON body as typed. Ignored for endpoints without a body. */
  readonly body: string;
}

/**
 * Checks request input that comes back from the webview's saved state.
 * @param value - Any value.
 * @returns `true` when it has string params, string headers and a string body.
 */
export function isRequestInput(value: unknown): value is RequestInput {
  return (
    isRecord(value) &&
    isStringRecord(value.params) &&
    isStringRecord(value.headers) &&
    typeof value.body === "string"
  );
}

/** A request ready to send, without the access token. */
export interface HttpRequest {
  readonly method: string;
  readonly url: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly body?: string;
}

/** The result of {@link buildRequest}: a request, or what the user needs to fix. */
export type BuildResult =
  | { readonly ok: true; readonly request: HttpRequest }
  | { readonly ok: false; readonly errors: readonly string[] };

/**
 * Agent method names that only read data. Every other Agents method may change data. The list is
 * short on purpose: a method that is missing here asks for confirmation, which is the safe side.
 */
const READ_ONLY_AGENT_PREFIXES: readonly string[] = [
  "Get",
  "Find",
  "Is",
  "Has",
  "Can",
  "Exists",
  "Search",
  "Supports",
  "Read",
];

const INTEGER_PATTERN = /^[+-]?\d+$/;
const NUMBER_PATTERN = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;

/**
 * Joins the tenant's WebAPI address and an endpoint path. The address from the sign-in usually ends
 * in `/api/`, and Swagger paths start with `/api/`, so the duplicate `/api` is removed.
 * @param webApiUri - The tenant's WebAPI address, for example `https://sod.superoffice.com/Cust1/api/`.
 * @param path - The endpoint path with parameters filled in, for example `/api/v1/Contact/3`.
 * @returns The full URL, for example `https://sod.superoffice.com/Cust1/api/v1/Contact/3`.
 */
export function joinApiUrl(webApiUri: string, path: string): string {
  const base = webApiUri.replace(/\/+$/, "");
  const relative = path.startsWith("/") ? path : `/${path}`;
  if (/\/api$/i.test(base) && /^\/api\//i.test(relative)) {
    return `${base.slice(0, -"/api".length)}${relative}`;
  }
  return `${base}${relative}`;
}

/**
 * Gives the host of a URL, for messages such as "Sends to sod.superoffice.com".
 * @param url - The URL.
 * @returns The host, or the text as given when it is not a valid URL.
 */
export function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

/**
 * Tells whether an endpoint may change data, so the user is asked before it is sent.
 * REST endpoints change data unless they are GET. Agents endpoints are all POST, so the method
 * name decides: names starting with a read verb such as `Get` or `Find` only read.
 * @param kind - Which API the endpoint belongs to.
 * @param operation - The endpoint.
 * @returns `true` when the request should be confirmed.
 */
export function isMutating(kind: ApiKind, operation: ApiOperation): boolean {
  if (kind === "rest") {
    return operation.method !== "get";
  }
  const methodName = operation.path.split("/").pop() ?? "";
  return !READ_ONLY_AGENT_PREFIXES.some(
    (prefix) => methodName.startsWith(prefix) && !/^[a-z]/.test(methodName.slice(prefix.length)),
  );
}

/**
 * Checks the input and builds the request: fills in path parameters, adds query parameters that
 * have a value, adds headers and checks that the body is valid JSON.
 * @param operation - The endpoint.
 * @param input - What the user filled in.
 * @param webApiUri - The tenant's WebAPI address.
 * @returns The request, or the problems to fix.
 */
export function buildRequest(
  operation: ApiOperation,
  input: RequestInput,
  webApiUri: string,
): BuildResult {
  const body = operation.body ? input.body.trim() : "";
  const errors = requestErrors(operation, input, body);
  if (errors.length > 0) {
    return { ok: false, errors };
  }
  return {
    ok: true,
    request: {
      method: operation.method.toUpperCase(),
      url: requestUrl(operation, input, webApiUri),
      headers: requestHeaders(operation, input, body !== ""),
      ...(body !== "" && { body }),
    },
  };
}

/**
 * Checks every parameter, and the body when the endpoint takes one.
 * @param operation - The endpoint.
 * @param input - What the user filled in.
 * @param body - The trimmed body; empty when the endpoint takes none.
 * @returns The problems, or an empty list.
 */
function requestErrors(operation: ApiOperation, input: RequestInput, body: string): string[] {
  const errors = operation.parameters.flatMap((parameter) =>
    parameterErrors(parameter, value(input.params, parameter.name)),
  );
  if (operation.body) {
    errors.push(...bodyErrors(body, operation.body.required));
  }
  return errors;
}

/**
 * Builds the URL: path parameters filled in, and query parameters that have a value.
 * @param operation - The endpoint.
 * @param input - What the user filled in.
 * @param webApiUri - The tenant's WebAPI address.
 * @returns The full URL.
 */
function requestUrl(operation: ApiOperation, input: RequestInput, webApiUri: string): string {
  const path = operation.path.replace(/\{([^}]+)\}/g, (_match, name: string) =>
    encodeURIComponent(value(input.params, name)),
  );
  const query = new URLSearchParams();
  for (const parameter of operation.parameters) {
    const parameterValue = value(input.params, parameter.name);
    if (parameter.in === "query" && parameterValue !== "") {
      query.append(parameter.name, parameterValue);
    }
  }
  const queryString = query.toString();
  return `${joinApiUrl(webApiUri, path)}${queryString === "" ? "" : `?${queryString}`}`;
}

/**
 * Builds the headers: `Accept`, header parameters that have a value, the headers the user added,
 * and `Content-Type` when there is a body.
 * @param operation - The endpoint.
 * @param input - What the user filled in.
 * @param hasBody - Whether the request sends a body.
 * @returns The headers.
 */
function requestHeaders(
  operation: ApiOperation,
  input: RequestInput,
  hasBody: boolean,
): Record<string, string> {
  const headers: Record<string, string> = { Accept: "application/json" };
  for (const parameter of operation.parameters) {
    const parameterValue = value(input.params, parameter.name);
    if (parameter.in === "header" && parameterValue !== "") {
      headers[parameter.name] = parameterValue;
    }
  }
  for (const [name, headerValue] of Object.entries(input.headers)) {
    if (headerValue.trim() !== "") {
      headers[name] = headerValue.trim();
    }
  }
  if (hasBody) {
    headers["Content-Type"] = "application/json";
  }
  return headers;
}

/**
 * Checks one parameter value: required parameters must be set, and integers and numbers must parse.
 * @param parameter - The parameter.
 * @param raw - The value as typed.
 * @returns The problems, or an empty list.
 */
export function parameterErrors(parameter: ApiParameter, raw: string): string[] {
  const trimmed = raw.trim();
  if (trimmed === "") {
    return parameter.required ? [`${parameter.name} is required.`] : [];
  }
  if (parameter.type === "integer" && !INTEGER_PATTERN.test(trimmed)) {
    return [`${parameter.name} must be a whole number.`];
  }
  if (parameter.type === "number" && !NUMBER_PATTERN.test(trimmed)) {
    return [`${parameter.name} must be a number.`];
  }
  return [];
}

function bodyErrors(body: string, required: boolean): string[] {
  if (body === "") {
    return required ? ["The body is required."] : [];
  }
  try {
    JSON.parse(body);
    return [];
  } catch (error) {
    return [`The body is not valid JSON: ${errorSentence(error)}`];
  }
}

function value(values: Readonly<Record<string, string>>, name: string): string {
  return (values[name] ?? "").trim();
}
