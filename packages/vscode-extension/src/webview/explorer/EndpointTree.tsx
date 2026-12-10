import type { ReactElement, ReactNode } from "react";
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
import type { TreeItemAttributes } from "../components/useTreeKeyboard";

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
  const activate = (row: EndpointRow): void => activateRow(props, row);
  const { onKeyDown, itemAttributes } = useTreeKeyboard(rows, activate, !props.expandAll);

  if (props.groups.length === 0) {
    return <Note>No endpoints match.</Note>;
  }

  const endpointItem = (endpoint: EndpointSummary): ReactElement | null => {
    const row = rowsByKey.get(endpointKey(endpoint.id));
    if (!row) {
      return null;
    }
    const label = `${endpoint.method.toUpperCase()} ${displayPath(endpoint.path)}. ${endpoint.summary}`;
    return (
      <EndpointItem
        key={row.key}
        endpoint={endpoint}
        attributes={itemAttributes(row, label)}
        onActivate={() => activate(row)}
      />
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
          <GroupItem
            key={row.key}
            group={group}
            expanded={row.expanded}
            attributes={itemAttributes(row, group.name)}
            onActivate={() => activate(row)}
          >
            {row.expanded && group.endpoints.map(endpointItem)}
          </GroupItem>
        );
      })}
    </ul>
  );
}

/**
 * Opens an endpoint, or opens or closes a group unless every group is shown open.
 * @param props - The tree's props, for the actions and whether every group is open.
 * @param row - The clicked or activated row.
 */
function activateRow(props: EndpointTreeProps, row: EndpointRow): void {
  if (row.kind === "endpoint") {
    props.onOpenEndpoint(row.endpoint.id);
  } else if (!props.expandAll) {
    props.onToggleGroup(row.group.name);
  }
}

/** Props for {@link GroupItem}. */
interface GroupItemProps {
  readonly group: EndpointGroup;
  readonly expanded: boolean;
  /** The `treeitem` attributes from {@link useTreeKeyboard}. */
  readonly attributes: TreeItemAttributes;
  readonly onActivate: () => void;
  /** The group's endpoint items. Only built while the group is open, so closed groups cost nothing. */
  readonly children: ReactNode;
}

/**
 * One resource group: its name and endpoint count, and its endpoints while it is open.
 * @param props - The group, whether it is open, its tree item attributes, what a click does and
 * its endpoint items.
 * @returns The tree item.
 */
function GroupItem(props: GroupItemProps): ReactElement {
  const { group, expanded } = props;
  return (
    <li {...props.attributes}>
      <div className="row" style={{ paddingLeft: "4px" }} onClick={props.onActivate}>
        <Codicon name={expanded ? "chevron-down" : "chevron-right"} className="row-twistie" />
        <Codicon name="symbol-namespace" />
        <span className="row-label">{group.name}</span>
        <span className="badge" title={`${group.endpoints.length} endpoints`}>
          {group.endpoints.length}
        </span>
      </div>
      {expanded && <ul role="group">{props.children}</ul>}
    </li>
  );
}

/** Props for {@link EndpointItem}. */
interface EndpointItemProps {
  readonly endpoint: EndpointSummary;
  /** The `treeitem` attributes from {@link useTreeKeyboard}. */
  readonly attributes: TreeItemAttributes;
  readonly onActivate: () => void;
}

/**
 * One endpoint in a group: its method and path, with the summary as a tooltip.
 * @param props - The endpoint, its tree item attributes and what a click does.
 * @returns The tree item.
 */
function EndpointItem({ endpoint, attributes, onActivate }: EndpointItemProps): ReactElement {
  return (
    <li {...attributes}>
      <div
        className="row"
        style={{ paddingLeft: "16px" }}
        title={endpoint.summary ? `${endpoint.summary}\n${endpoint.path}` : endpoint.path}
        onClick={onActivate}
      >
        <MethodBadge method={endpoint.method} />
        <span className="row-label mono">{displayPath(endpoint.path)}</span>
      </div>
    </li>
  );
}
