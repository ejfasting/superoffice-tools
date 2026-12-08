import type { KeyboardEvent, ReactElement } from "react";
import type {
  ScriptFolderEntry,
  ScriptLeafEntry,
  ScriptTreeEntry,
} from "../../shared/explorerData";
import type { ExplorerItemContext } from "../../shared/messages";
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

/**
 * The script folder tree. Right-click menus come from `webview/context` contributions, which match
 * on the `webviewSection` in each row's `data-vscode-context`.
 * @param props - The tree, expansion state and actions.
 * @returns The tree element.
 */
export function ScriptTree(props: ScriptTreeProps): ReactElement {
  if (props.entries.length === 0) {
    return <p className="status">No scripts match.</p>;
  }
  return (
    <ul className="tree" role="tree" aria-label="Scripts">
      {props.entries.map((entry) => (
        <TreeEntry key={entryKey(entry)} entry={entry} depth={0} tree={props} />
      ))}
    </ul>
  );
}

interface TreeEntryProps {
  readonly entry: ScriptTreeEntry;
  readonly depth: number;
  readonly tree: ScriptTreeProps;
}

function TreeEntry({ entry, depth, tree }: TreeEntryProps): ReactElement {
  return entry.kind === "folder" ? (
    <FolderRow folder={entry} depth={depth} tree={tree} />
  ) : (
    <ScriptRow leaf={entry} depth={depth} tree={tree} />
  );
}

function FolderRow({
  folder,
  depth,
  tree,
}: {
  readonly folder: ScriptFolderEntry;
  readonly depth: number;
  readonly tree: ScriptTreeProps;
}): ReactElement {
  const isOpen = tree.expandAll || tree.expanded.has(folder.path);
  const context: ExplorerItemContext = {
    webviewSection: "folder",
    path: folder.path,
    preventDefaultContextMenuItems: true,
  };
  const toggle = (): void => {
    // While every folder is forced open, toggling would only change hidden state.
    if (!tree.expandAll) {
      tree.onToggleFolder(folder.path);
    }
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === "ArrowRight" && !isOpen) {
      toggle();
    } else if (event.key === "ArrowLeft" && isOpen) {
      toggle();
    } else {
      activateOnEnter(event, toggle);
    }
  };

  return (
    <li role="treeitem" aria-expanded={isOpen} aria-label={folder.name}>
      <div
        className="row"
        style={{ paddingLeft: indent(depth) }}
        tabIndex={0}
        onClick={toggle}
        onKeyDown={onKeyDown}
        data-vscode-context={JSON.stringify(context)}
      >
        <Codicon name={isOpen ? "chevron-down" : "chevron-right"} className="row-twistie" />
        <Codicon name={isOpen ? "folder-opened" : "folder"} />
        <span className="row-label">{folder.name}</span>
        <span className="row-actions">
          <ActionButton
            icon="cloud-download"
            label={`Download all scripts in ${folder.path}`}
            onClick={() => tree.onDownloadFolder(folder.path)}
          />
        </span>
      </div>
      {isOpen && (
        <ul role="group">
          {folder.children.map((child) => (
            <TreeEntry key={entryKey(child)} entry={child} depth={depth + 1} tree={tree} />
          ))}
        </ul>
      )}
    </li>
  );
}

function ScriptRow({
  leaf,
  depth,
  tree,
}: {
  readonly leaf: ScriptLeafEntry;
  readonly depth: number;
  readonly tree: ScriptTreeProps;
}): ReactElement {
  const { script } = leaf;
  const context: ExplorerItemContext = {
    webviewSection: "script",
    primaryKey: script.primaryKey,
    preventDefaultContextMenuItems: true,
  };
  const open = (): void => tree.onOpenScript(script.primaryKey);

  return (
    <li role="treeitem" aria-label={script.name}>
      <div
        className="row"
        style={{ paddingLeft: indent(depth) }}
        tabIndex={0}
        title={script.includeId ? `${script.name} (${script.includeId})` : script.name}
        onClick={open}
        onKeyDown={(event) => activateOnEnter(event, open)}
        data-vscode-context={JSON.stringify(context)}
      >
        <span className="row-twistie" />
        <Codicon name="file-code" />
        <span className="row-label">{script.name}</span>
        <span className="row-actions">
          <ActionButton
            icon="cloud-download"
            label={`Download ${script.name}`}
            onClick={() => tree.onDownloadScript(script.primaryKey)}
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

function ActionButton({ icon, label, onClick }: ActionButtonProps): ReactElement {
  return (
    <button
      type="button"
      className="icon-button"
      title={label}
      aria-label={label}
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

function activateOnEnter(event: KeyboardEvent<HTMLElement>, action: () => void): void {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    action();
  }
}

function indent(depth: number): string {
  return `${4 + depth * 12}px`;
}

function entryKey(entry: ScriptTreeEntry): string {
  return entry.kind === "folder" ? `folder:${entry.path}` : `script:${entry.script.primaryKey}`;
}
