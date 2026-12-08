import { useRef, useState } from "react";
import type { FocusEvent, KeyboardEvent, ReactElement } from "react";
import { displayPath, endpointKey, endpointRows, groupKey } from "../../shared/apiEndpoints";
import type { EndpointGroup, EndpointRow, EndpointSummary } from "../../shared/apiEndpoints";
import { isTreeNavigationKey, treeNavigationAction } from "../../shared/treeNavigation";
import { Codicon } from "../components/Codicon";
import { MethodBadge } from "../components/MethodBadge";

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
  const [focusedKey, setFocusedKey] = useState<string | undefined>(undefined);
  const rowElements = useRef(new Map<string, HTMLLIElement>());

  if (props.groups.length === 0) {
    return <p className="status">No endpoints match.</p>;
  }

  const isOpen = (name: string): boolean => props.expandAll || props.expanded.has(name);
  const rows = endpointRows(props.groups, isOpen);
  const rowsByKey = new Map(rows.map((row) => [row.key, row]));
  const activeKey =
    focusedKey !== undefined && rowsByKey.has(focusedKey) ? focusedKey : rows[0]?.key;

  const activate = (row: EndpointRow): void => {
    if (row.kind === "endpoint") {
      props.onOpenEndpoint(row.endpoint.id);
    } else if (!props.expandAll) {
      props.onToggleGroup(row.group.name);
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLUListElement>): void => {
    const key = event.target instanceof HTMLElement ? event.target.dataset.treeKey : undefined;
    const row = key === undefined ? undefined : rowsByKey.get(key);
    if (!row) {
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      activate(row);
      return;
    }
    if (!isTreeNavigationKey(event.key)) {
      return;
    }
    event.preventDefault();
    const action = treeNavigationAction(rows, row.key, event.key, !props.expandAll);
    if (action.kind === "focus") {
      setFocusedKey(action.key);
      rowElements.current.get(action.key)?.focus();
    } else if (action.kind === "toggle") {
      activate(row);
    }
  };

  const itemProps = (row: EndpointRow, label: string) => ({
    role: "treeitem",
    className: "tree-item",
    "aria-label": label,
    "aria-level": row.level,
    "aria-expanded": row.kind === "group" ? row.expanded : undefined,
    tabIndex: row.key === activeKey ? 0 : -1,
    "data-tree-key": row.key,
    ref: (element: HTMLLIElement | null) => {
      if (element) {
        rowElements.current.set(row.key, element);
      } else {
        rowElements.current.delete(row.key);
      }
    },
    onFocus: (event: FocusEvent<HTMLLIElement>) => {
      if (event.target === event.currentTarget) {
        setFocusedKey(row.key);
      }
    },
  });

  const endpointItem = (endpoint: EndpointSummary): ReactElement | null => {
    const row = rowsByKey.get(endpointKey(endpoint.id));
    if (!row) {
      return null;
    }
    const path = displayPath(endpoint.path);
    return (
      <li
        key={row.key}
        {...itemProps(row, `${endpoint.method.toUpperCase()} ${path}. ${endpoint.summary}`)}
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
          <li key={row.key} {...itemProps(row, group.name)}>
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
