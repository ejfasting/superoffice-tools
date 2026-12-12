import type { ReactElement } from "react";
import type { ChangedScriptItem } from "../../shared/explorer/changedScripts";
import type { NavigableRow } from "../../shared/keyboard/treeNavigation";
import type { ExplorerItemContext } from "../../shared/webviewProtocol/messages";
import { ActionButton } from "../components/ActionButton";
import { Codicon } from "../components/Codicon";
import { Note } from "../components/Status";
import { useTreeKeyboard } from "../components/useTreeKeyboard";
import type { TreeItemAttributes } from "../components/useTreeKeyboard";

/** Props for {@link ChangesList}. */
export interface ChangesListProps {
  readonly items: readonly ChangedScriptItem[];
  /** Whether the list is filtered, so an empty list says so instead of "no changes". */
  readonly filtering: boolean;
  readonly onOpenChange: (path: string) => void;
  readonly onOpenFile: (path: string) => void;
  readonly onDiscard: (path: string) => void;
}

/**
 * The Changes tab: the downloaded scripts whose local file differs from the stored SuperOffice
 * version, as a flat tree with the same rows and keys as the Scripts tab. Clicking a row, or Enter
 * or Space on it, opens the diff. Open File and Discard Changes are hover buttons and, for keyboard
 * users, `webview/context` menu entries that match the `change` section in each row's
 * `data-vscode-context`.
 * @param props - The changed scripts and what to do with them.
 * @returns The list, or a note when it is empty.
 */
export function ChangesList(props: ChangesListProps): ReactElement {
  const entries = props.items.map((item) => ({ item, row: toRow(item) }));
  const keyboard = useTreeKeyboard(
    entries.map(({ row }) => row),
    (row) => props.onOpenChange(row.key),
    false,
  );

  if (props.items.length === 0) {
    return (
      <Note>
        {props.filtering
          ? "No changed scripts match the filter."
          : "No local changes to downloaded scripts."}
      </Note>
    );
  }
  return (
    <ul className="tree" role="tree" aria-label="Changed scripts" onKeyDown={keyboard.onKeyDown}>
      {entries.map(({ item, row }) => (
        <ChangeItem
          key={item.path}
          item={item}
          attributes={keyboard.itemAttributes(row, `${item.path}, changed`)}
          list={props}
        />
      ))}
    </ul>
  );
}

/** Props for {@link ChangeItem}. */
interface ChangeItemProps {
  readonly item: ChangedScriptItem;
  /** The tree item's keyboard attributes. */
  readonly attributes: TreeItemAttributes;
  readonly list: ChangesListProps;
}

/**
 * One changed script: a row that opens the diff, with hover buttons and the context its right-click
 * menu entries receive.
 * @param props - The script, its keyboard attributes and the list's handlers.
 * @returns The tree item.
 */
function ChangeItem({ item, attributes, list }: ChangeItemProps): ReactElement {
  const context: ExplorerItemContext = {
    webviewSection: "change",
    path: item.path,
    preventDefaultContextMenuItems: true,
  };
  return (
    <li {...attributes} data-vscode-context={JSON.stringify(context)}>
      <div className="row" title={item.path} onClick={() => list.onOpenChange(item.path)}>
        <span className="row-twistie" />
        <Codicon name="file-code" />
        <span className="row-label">
          {item.name} <span className="tab-count">{item.folder}</span>
        </span>
        <span className="row-actions">
          <ActionButton
            icon="go-to-file"
            label={`Open ${item.path}`}
            onClick={() => list.onOpenFile(item.path)}
          />
          <ActionButton
            icon="discard"
            label={`Discard changes to ${item.path}`}
            onClick={() => list.onDiscard(item.path)}
          />
        </span>
      </div>
    </li>
  );
}

/**
 * The keyboard row of a changed script: a top-level row without children, keyed by its path.
 * @param item - The changed script.
 * @returns The row.
 */
function toRow(item: ChangedScriptItem): NavigableRow {
  return { key: item.path, level: 1, parentKey: undefined, expandable: false, expanded: false };
}
