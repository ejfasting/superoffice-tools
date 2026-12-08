import { useRef, useState } from "react";
import type { ComponentPropsWithRef, KeyboardEvent, ReactElement } from "react";
import type {
  ScriptFolderEntry,
  ScriptLeafEntry,
  ScriptTreeEntry,
} from "../../shared/explorerData";
import type { ExplorerItemContext } from "../../shared/messages";
import {
  isTreeNavigationKey,
  treeEntryKey,
  treeNavigationAction,
  visibleRows,
} from "../../shared/treeNavigation";
import type { VisibleRow } from "../../shared/treeNavigation";
import { Codicon } from "../components/Codicon";

/** Props for {@link ScriptTree}. */
export interface ScriptTreeProps {
  readonly entries: readonly ScriptTreeEntry[];
  /** Paths of expanded folders. Ignored while `expandAll` is set. */
  readonly expanded: ReadonlySet<string>;
  /** Show every folder open, for example while a filter is active. */
  readonly expandAll: boolean;
  readonly onToggleFolder: (path: string) => void;
  readonly onOpenScript: (primaryKey: number) => void;
  readonly onDownloadScript: (primaryKey: number) => void;
  readonly onDownloadFolder: (path: string) => void;
}

/** What every row needs from the tree. */
interface TreeContext {
  readonly props: ScriptTreeProps;
  readonly rowsByKey: ReadonlyMap<string, VisibleRow>;
  /** The row in the Tab order (roving tab stop). */
  readonly activeKey: string | undefined;
  readonly setActiveKey: (key: string) => void;
  readonly registerRow: (key: string, element: HTMLLIElement | null) => void;
}

/**
 * The script folder tree, following the WAI-ARIA tree view pattern: one row is in the Tab order,
 * arrow keys move between rows and open or close folders, Home/End jump to the first or last row,
 * and Enter or Space opens a script or toggles a folder.
 * Right-click menus come from `webview/context` contributions, which match on the `webviewSection`
 * in each row's `data-vscode-context`.
 * @param props - The tree, expansion state and actions.
 * @returns The tree element.
 */
export function ScriptTree(props: ScriptTreeProps): ReactElement {
  const [focusedKey, setFocusedKey] = useState<string | undefined>(undefined);
  const rowElements = useRef(new Map<string, HTMLLIElement>());

  if (props.entries.length === 0) {
    return <p className="status">No scripts match.</p>;
  }

  const isOpen = (path: string): boolean => props.expandAll || props.expanded.has(path);
  const rows = visibleRows(props.entries, isOpen);
  const rowsByKey = new Map(rows.map((row) => [row.key, row]));
  // Keep a tab stop even when the focused row is filtered out or inside a closed folder.
  const activeKey =
    focusedKey !== undefined && rowsByKey.has(focusedKey) ? focusedKey : rows[0]?.key;

  const tree: TreeContext = {
    props,
    rowsByKey,
    activeKey,
    setActiveKey: setFocusedKey,
    registerRow: (key, element) => {
      if (element) {
        rowElements.current.set(key, element);
      } else {
        rowElements.current.delete(key);
      }
    },
  };

  const onKeyDown = (event: KeyboardEvent<HTMLUListElement>): void => {
    const key = event.target instanceof HTMLElement ? event.target.dataset.treeKey : undefined;
    const row = key === undefined ? undefined : rowsByKey.get(key);
    if (!row) {
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      activate(row.entry, props);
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
      activate(row.entry, props);
    }
  };

  return (
    <ul className="tree" role="tree" aria-label="Scripts" onKeyDown={onKeyDown}>
      {props.entries.map((entry) => (
        <TreeEntry key={treeEntryKey(entry)} entry={entry} tree={tree} />
      ))}
    </ul>
  );
}

function TreeEntry({
  entry,
  tree,
}: {
  readonly entry: ScriptTreeEntry;
  readonly tree: TreeContext;
}): ReactElement | null {
  const row = tree.rowsByKey.get(treeEntryKey(entry));
  if (!row) {
    return null;
  }
  return entry.kind === "folder" ? (
    <FolderItem folder={entry} row={row} tree={tree} />
  ) : (
    <ScriptItem leaf={entry} row={row} tree={tree} />
  );
}

/** Props of a focusable tree item, including `data-*` attributes. */
type TreeItemAttributes = ComponentPropsWithRef<"li"> & Record<`data-${string}`, string>;

/** Props shared by folder and script items. */
interface ItemProps {
  readonly row: VisibleRow;
  readonly tree: TreeContext;
}

/**
 * Attributes for the focusable `treeitem` element. Focus lands on the `<li>`, so screen readers
 * announce the item with its level and expanded state.
 */
function treeItemAttributes(
  { row, tree }: ItemProps,
  label: string,
  context: ExplorerItemContext,
): TreeItemAttributes {
  return {
    role: "treeitem",
    className: "tree-item",
    "aria-label": label,
    "aria-level": row.level,
    "aria-expanded": row.entry.kind === "folder" ? row.expanded : undefined,
    tabIndex: row.key === tree.activeKey ? 0 : -1,
    "data-tree-key": row.key,
    "data-vscode-context": JSON.stringify(context),
    ref: (element) => tree.registerRow(row.key, element),
    onFocus: (event) => {
      // Focus events bubble from nested items; only the item itself becomes the tab stop.
      if (event.target === event.currentTarget) {
        tree.setActiveKey(row.key);
      }
    },
  };
}

function FolderItem({
  folder,
  ...item
}: ItemProps & { readonly folder: ScriptFolderEntry }): ReactElement {
  const { row, tree } = item;
  const context: ExplorerItemContext = {
    webviewSection: "folder",
    path: folder.path,
    preventDefaultContextMenuItems: true,
  };

  return (
    <li {...treeItemAttributes(item, folder.name, context)}>
      <div
        className="row"
        style={{ paddingLeft: indent(row.level) }}
        onClick={() => activate(folder, tree.props)}
      >
        <Codicon name={row.expanded ? "chevron-down" : "chevron-right"} className="row-twistie" />
        <Codicon name={row.expanded ? "folder-opened" : "folder"} />
        <span className="row-label">{folder.name}</span>
        <span className="row-actions">
          <ActionButton
            icon="cloud-download"
            label={`Download all scripts in ${folder.path}`}
            onClick={() => tree.props.onDownloadFolder(folder.path)}
          />
        </span>
      </div>
      {row.expanded && (
        <ul role="group">
          {folder.children.map((child) => (
            <TreeEntry key={treeEntryKey(child)} entry={child} tree={tree} />
          ))}
        </ul>
      )}
    </li>
  );
}

function ScriptItem({
  leaf,
  ...item
}: ItemProps & { readonly leaf: ScriptLeafEntry }): ReactElement {
  const { row, tree } = item;
  const { script } = leaf;
  const context: ExplorerItemContext = {
    webviewSection: "script",
    primaryKey: script.primaryKey,
    preventDefaultContextMenuItems: true,
  };

  return (
    <li {...treeItemAttributes(item, script.name, context)}>
      <div
        className="row"
        style={{ paddingLeft: indent(row.level) }}
        title={script.includeId ? `${script.name} (${script.includeId})` : script.name}
        onClick={() => activate(leaf, tree.props)}
      >
        <span className="row-twistie" />
        <Codicon name="file-code" />
        <span className="row-label">{script.name}</span>
        <span className="row-actions">
          <ActionButton
            icon="cloud-download"
            label={`Download ${script.name}`}
            onClick={() => tree.props.onDownloadScript(script.primaryKey)}
          />
        </span>
      </div>
    </li>
  );
}

/** Props for {@link ActionButton}. */
interface ActionButtonProps {
  readonly icon: string;
  readonly label: string;
  readonly onClick: () => void;
}

/**
 * A hover button on a row. It is left out of the Tab order: keyboard users reach the same
 * action through the row's context menu.
 */
function ActionButton({ icon, label, onClick }: ActionButtonProps): ReactElement {
  return (
    <button
      type="button"
      className="icon-button"
      title={label}
      aria-label={label}
      tabIndex={-1}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <Codicon name={icon} />
    </button>
  );
}

/** Opens a script, or opens or closes a folder (unless a filter forces every folder open). */
function activate(entry: ScriptTreeEntry, props: ScriptTreeProps): void {
  if (entry.kind === "script") {
    props.onOpenScript(entry.script.primaryKey);
    return;
  }
  // While every folder is forced open, toggling would only change hidden state.
  if (!props.expandAll) {
    props.onToggleFolder(entry.path);
  }
}

function indent(level: number): string {
  return `${4 + (level - 1) * 12}px`;
}
