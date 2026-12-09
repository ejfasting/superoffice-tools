import type { ApiCatalog, ApiOperation, ApiSchemas, JsonValue } from "@ejfasting/webapi-spec";
import { isMutating } from "./apiRequest";
import type { RequestInput } from "./apiRequest";
import { bodySkeleton } from "./bodySkeleton";
import type { RequestTabContent } from "../webviewProtocol/messages";

/**
 * Builds what a request tab shows for an endpoint, with a body skeleton from the schema
 * (an empty body when the schema gives none).
 * @param catalog - The catalog the endpoint belongs to.
 * @param operation - The endpoint.
 * @param schemas - Named schemas for the body skeleton.
 * @param webApiUri - The signed-in tenant's WebAPI address.
 * @returns The tab content.
 */
export function requestTabContent(
  catalog: ApiCatalog,
  operation: ApiOperation,
  schemas: ApiSchemas,
  webApiUri: string,
): RequestTabContent {
  const skeleton = operation.body ? bodySkeleton(operation.body.schema, schemas) : null;
  return {
    kind: catalog.kind,
    operation,
    commonHeaders: catalog.commonHeaders,
    initialBody: skeleton === null ? "" : JSON.stringify(skeleton, null, 2),
    webApiUri,
    mutating: isMutating(catalog.kind, operation),
  };
}

/**
 * The input a request tab starts with: parameter defaults from the Swagger file, no headers,
 * and the body skeleton.
 * @param content - The tab content.
 * @returns The initial input.
 */
export function initialRequestInput(content: RequestTabContent): RequestInput {
  return {
    params: Object.fromEntries(
      content.operation.parameters.map((parameter) => [
        parameter.name,
        defaultText(parameter.default),
      ]),
    ),
    headers: {},
    body: content.initialBody,
  };
}

function defaultText(value: JsonValue | undefined): string {
  if (value === undefined || value === null) {
    return "";
  }
  return typeof value === "string" ? value : JSON.stringify(value);
}
