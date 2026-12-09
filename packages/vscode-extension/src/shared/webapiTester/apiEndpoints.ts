import type { ApiCatalog, HttpMethod } from "@ejfasting/webapi-spec";
import type { NavigableRow } from "../keyboard/treeNavigation";

/** What the sidebar shows for one endpoint. */
export interface EndpointSummary {
  /** The operation ID, used to open the endpoint. */
  readonly id: string;
  readonly method: HttpMethod;
  readonly path: string;
  readonly summary: string;
}

/** Endpoints that share a group (Swagger tag). */
export interface EndpointGroup {
  readonly name: string;
  readonly endpoints: readonly EndpointSummary[];
}

/** A row the endpoint tree currently shows: a group, or an endpoint inside an open group. */
export type EndpointRow = NavigableRow &
  (
    | { readonly kind: "group"; readonly group: EndpointGroup }
    | { readonly kind: "endpoint"; readonly endpoint: EndpointSummary }
  );

/**
 * Keeps only what the sidebar needs from a catalog, so the webview gets a small message.
 * @param catalog - The full catalog.
 * @returns The groups with their endpoints' ID, method, path and summary.
 */
export function summarizeCatalog(catalog: ApiCatalog): EndpointGroup[] {
  return catalog.groups.map((group) => ({
    name: group.name,
    endpoints: group.operations.map(({ id, method, path, summary }) => ({
      id,
      method,
      path,
      summary,
    })),
  }));
}

/**
 * Filters endpoints by words. Every word must appear (ignoring case) in the endpoint's method,
 * path, summary or group name. Groups without matching endpoints are left out.
 * @param groups - The groups to filter.
 * @param filter - Words separated by spaces, for example `get contact`.
 * @returns The matching groups and endpoints, or all of them for an empty filter.
 */
export function filterEndpointGroups(
  groups: readonly EndpointGroup[],
  filter: string,
): readonly EndpointGroup[] {
  const words = filter.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return groups;
  }
  return groups
    .map((group) => ({
      name: group.name,
      endpoints: group.endpoints.filter((endpoint) => {
        const text =
          `${endpoint.method} ${endpoint.path} ${endpoint.summary} ${group.name}`.toLowerCase();
        return words.every((word) => text.includes(word));
      }),
    }))
    .filter((group) => group.endpoints.length > 0);
}

/**
 * Counts the endpoints in a list of groups.
 * @param groups - The groups.
 * @returns The number of endpoints.
 */
export function countEndpoints(groups: readonly EndpointGroup[]): number {
  return groups.reduce((count, group) => count + group.endpoints.length, 0);
}

/**
 * Lists the rows the endpoint tree shows: every group, and the endpoints of open groups.
 * @param groups - The groups.
 * @param isOpen - Whether the group with the given name is open.
 * @returns The visible rows in display order, keyed `group:<name>` and `endpoint:<id>`.
 */
export function endpointRows(
  groups: readonly EndpointGroup[],
  isOpen: (name: string) => boolean,
): EndpointRow[] {
  return groups.flatMap((group): EndpointRow[] => {
    const key = groupKey(group.name);
    const expanded = isOpen(group.name);
    const groupRow: EndpointRow = {
      kind: "group",
      group,
      key,
      level: 1,
      parentKey: undefined,
      expandable: true,
      expanded,
    };
    if (!expanded) {
      return [groupRow];
    }
    return [
      groupRow,
      ...group.endpoints.map((endpoint): EndpointRow => ({
        kind: "endpoint",
        endpoint,
        key: endpointKey(endpoint.id),
        level: 2,
        parentKey: key,
        expandable: false,
        expanded: false,
      })),
    ];
  });
}

/**
 * Gives the tree key of a group.
 * @param name - The group name.
 * @returns `group:<name>`.
 */
export function groupKey(name: string): string {
  return `group:${name}`;
}

/**
 * Gives the tree key of an endpoint.
 * @param id - The operation ID.
 * @returns `endpoint:<id>`.
 */
export function endpointKey(id: string): string {
  return `endpoint:${id}`;
}

/**
 * Shortens a path for display by removing the `/api/v1` prefix every endpoint shares.
 * @param path - The path template, for example `/api/v1/Contact/{contactId}`.
 * @returns The shorter path, for example `/Contact/{contactId}`.
 */
export function displayPath(path: string): string {
  return path.replace(/^\/api\/v\d+(?=\/)/i, "");
}
