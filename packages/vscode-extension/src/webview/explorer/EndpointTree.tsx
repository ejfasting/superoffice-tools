import type { ReactElement } from "react";
import { Note } from "../components/Status";
import {
  displayPath,
  endpointKey,
  endpointRows,
  groupKey,
} from "../../shared/webapiTester/apiEndpoints";
import type {
  EndpointGroup,
  EndpointRow,
  EndpointSummary,
} from "../../shared/webapiTester/apiEndpoints";
import { Codicon } from "../components/Codicon";
import { MethodBadge } from "../components/MethodBadge";
import { useTreeKeyboard } from "../components/useTreeKeyboard";

/** Props for {@link EndpointTree}. */
export interface EndpointTreeProps {
  readonly groups: readonly EndpointGroup[];
  /** Names of open groups. Ignored while `expandAll` is set. */
  readonly expanded: ReadonlySet<string>;
  /** Show every group open, for example while a filter is active. */
  readonly expandAll: boolean;
  readonly onToggleGroup: (name: string) => void;
  readonly onOpenEndpoint: (id: string) => void;
}

/**
 * The WebAPI endpoints, grouped by resource, as a WAI-ARIA tree like the script tree: one row is in
 * the Tab order, arrow keys move between rows and open or close groups, Home/End jump to the first
 * or last row, and Enter or Space opens an endpoint or toggles a group.
 * @param props - The groups, expansion state and actions.
 * @returns The tree element.
 */
export function EndpointTree(props: EndpointTreeProps): ReactElement {
  const isOpen = (name: string): boolean => props.expandAll || props.expanded.has(name);
  const rows = endpointRows(props.groups, isOpen);
  const rowsByKey = new Map(rows.map((row) => [row.key, row]));
  const activate = (row: EndpointRow): void => {
    if (row.kind === "endpoint") {
      props.onOpenEndpoint(row.endpoint.id);
    } else if (!props.expandAll) {
      props.onToggleGroup(row.group.name);
    }
  };
  const { onKeyDown, itemAttributes } = useTreeKeyboard(rows, activate, !props.expandAll);

  if (props.groups.length === 0) {
    return <Note>No endpoints match.</Note>;
  }

  const endpointItem = (endpoint: EndpointSummary): ReactElement | null => {
    const row = rowsByKey.get(endpointKey(endpoint.id));
    if (!row) {
      return null;
    }
    const path = displayPath(endpoint.path);
    return (
      <li
        key={row.key}
        {...itemAttributes(row, `${endpoint.method.toUpperCase()} ${path}. ${endpoint.summary}`)}
      >
        <div
          className="row"
          style={{ paddingLeft: "16px" }}
          title={endpoint.summary ? `${endpoint.summary}\n${endpoint.path}` : endpoint.path}
          onClick={() => activate(row)}
        >
          <MethodBadge method={endpoint.method} />
          <span className="row-label mono">{path}</span>
        </div>
      </li>
    );
  };

  return (
    <ul className="tree" role="tree" aria-label="WebAPI endpoints" onKeyDown={onKeyDown}>
      {props.groups.map((group) => {
        const row = rowsByKey.get(groupKey(group.name));
        if (!row) {
          return null;
        }
        return (
          <li key={row.key} {...itemAttributes(row, group.name)}>
            <div className="row" style={{ paddingLeft: "4px" }} onClick={() => activate(row)}>
              <Codicon
                name={row.expanded ? "chevron-down" : "chevron-right"}
                className="row-twistie"
              />
              <Codicon name="symbol-namespace" />
              <span className="row-label">{group.name}</span>
              <span className="badge" title={`${group.endpoints.length} endpoints`}>
                {group.endpoints.length}
              </span>
            </div>
            {row.expanded && <ul role="group">{group.endpoints.map(endpointItem)}</ul>}
          </li>
        );
      })}
    </ul>
  );
}
