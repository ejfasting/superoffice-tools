import type { ReactElement } from "react";
import { Note } from "../components/Status";
import type {
  ScriptFolderEntry,
  ScriptLeafEntry,
  ScriptTreeEntry,
} from "../../shared/explorer/explorerData";
import type { ExplorerItemContext } from "../../shared/webviewProtocol/messages";
import { describeFolderContents } from "../../shared/explorer/scriptTree";
import { treeEntryKey, visibleRows } from "../../shared/keyboard/treeNavigation";
import type { VisibleRow } from "../../shared/keyboard/treeNavigation";
import { Codicon } from "../components/Codicon";
import { useTreeKeyboard } from "../components/useTreeKeyboard";
import type { TreeItemAttributes, TreeKeyboard } from "../components/useTreeKeyboard";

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
  /** Opens a form for a new script in the folder with this ID. */
  readonly onNewScript: (hierarchyId: number) => void;
}

/** What every row needs from the tree. */
interface TreeContext {
  readonly props: ScriptTreeProps;
  readonly rowsByKey: ReadonlyMap<string, VisibleRow>;
  readonly keyboard: TreeKeyboard;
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
  const isOpen = (path: string): boolean => props.expandAll || props.expanded.has(path);
  const rows = visibleRows(props.entries, isOpen);
  const keyboard = useTreeKeyboard(rows, (row) => activate(row.entry, props), !props.expandAll);

  if (props.entries.length === 0) {
    return <Note>No scripts match.</Note>;
  }

  const tree: TreeContext = {
    props,
    rowsByKey: new Map(rows.map((row) => [row.key, row])),
    keyboard,
  };

  return (
    <ul className="tree" role="tree" aria-label="Scripts" onKeyDown={keyboard.onKeyDown}>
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

/** Props shared by folder and script items. */
interface ItemProps {
  readonly row: VisibleRow;
  readonly tree: TreeContext;
}

/**
 * Attributes for a row's `treeitem`, with the context its right-click menu entries receive.
 * @param props - The row and the tree it belongs to.
 * @param label - The row's accessible name.
 * @param context - What the row's context menu entries receive.
 * @returns The attributes to spread on the row.
 */
function treeItemAttributes(
  { row, tree }: ItemProps,
  label: string,
  context: ExplorerItemContext,
): TreeItemAttributes {
  return {
    ...tree.keyboard.itemAttributes(row, label),
    "data-vscode-context": JSON.stringify(context),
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
    hierarchyId: folder.hierarchyId,
    hasFolderId: folder.hierarchyId !== undefined,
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
        <FolderActions folder={folder} tree={tree} />
        {/* Last, so badges stay lined up when the hover actions appear. */}
        <span className="badge" title={describeFolderContents(folder.children)}>
          {folder.children.length}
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

/** Props for {@link FolderActions}. */
interface FolderActionsProps {
  readonly folder: ScriptFolderEntry;
  readonly tree: TreeContext;
}

/**
 * A folder's hover buttons: New script, only on a folder with an ID (as the context menu
 * entry), and Download.
 * @param props - The folder and the tree it belongs to.
 * @returns The buttons.
 */
function FolderActions({ folder, tree }: FolderActionsProps): ReactElement {
  const { hierarchyId } = folder;
  return (
    <span className="row-actions">
      {hierarchyId !== undefined && (
        <ActionButton
          icon="new-file"
          label={`New script in ${folder.path}`}
          onClick={() => tree.props.onNewScript(hierarchyId)}
        />
      )}
      <ActionButton
        icon="cloud-download"
        label={`Download all scripts in ${folder.path}`}
        onClick={() => tree.props.onDownloadFolder(folder.path)}
      />
    </span>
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
 * @param props - The icon, the label and the click handler.
 * @returns The button.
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

/**
 * Opens a script, or opens or closes a folder (unless a filter forces every folder open).
 * @param entry - The selected row's entry.
 * @param props - The tree's props, with the actions to call.
 */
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
