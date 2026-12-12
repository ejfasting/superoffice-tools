import { useEffect, useRef } from "react";
import type { FocusEvent, ReactElement, RefObject } from "react";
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
  readonly onUpload: (path: string) => void;
  /** Uploads every changed script, not only the ones the filter shows. */
  readonly onUploadAll: () => void;
  /** The element to focus when the focused script was the last one, such as the Changes tab. */
  readonly emptyFocusId: string;
}

/**
 * The Changes tab: the downloaded scripts whose local file differs from the stored SuperOffice
 * version, as a flat tree with the same rows and keys as the Scripts tab. Clicking a row, or Enter
 * or Space on it, opens the diff. Open File, Discard Changes and Upload are hover buttons and, for keyboard
 * users, `webview/context` menu entries that match the `change` section in each row's
 * `data-vscode-context`. An Upload All button above the rows uploads every changed script.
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
  const focus = useFocusAfterRemoval(
    props.items.map((item) => item.path),
    props.emptyFocusId,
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
    <>
      <div className="changes-toolbar">
        <button type="button" className="button button-secondary" onClick={props.onUploadAll}>
          <Codicon name="cloud-upload" /> Upload All
        </button>
      </div>
      <ul
        ref={focus.listRef}
        className="tree"
        role="tree"
        aria-label="Changed scripts"
        onKeyDown={keyboard.onKeyDown}
        onFocus={focus.onFocus}
      >
        {entries.map(({ item, row }) => (
          <ChangeItem
            key={item.path}
            item={item}
            attributes={keyboard.itemAttributes(row, `${item.path}, changed`)}
            list={props}
          />
        ))}
      </ul>
    </>
  );
}

/** What {@link useFocusAfterRemoval} gives the list. */
interface FocusAfterRemoval {
  readonly listRef: RefObject<HTMLUListElement | null>;
  readonly onFocus: (event: FocusEvent<HTMLUListElement>) => void;
}

/**
 * Keeps keyboard focus in the list when the focused script leaves it, for example after Discard:
 * its row is unmounted, and the browser would drop focus to the page, so arrow keys and Enter stop
 * working. Focus moves to the row now at the same place, or the one before it, or to the
 * `emptyFocusId` element when the list is empty.
 * @param paths - The listed scripts' paths, in order.
 * @param emptyFocusId - The element to focus when no row is left.
 * @returns The list's ref and focus handler.
 */
function useFocusAfterRemoval(paths: readonly string[], emptyFocusId: string): FocusAfterRemoval {
  const listRef = useRef<HTMLUListElement>(null);
  const focused = useRef<{ readonly path: string; readonly index: number } | undefined>(undefined);
  // One string, so the effect runs when the list changes, not on every render's new array.
  const pathList = paths.join("\n");

  useEffect(() => {
    const last = focused.current;
    if (!last || pathList.split("\n").includes(last.path)) {
      return;
    }
    focused.current = undefined;
    // Only when focus went with the removed row; leave it alone if the user has moved on.
    if (document.activeElement !== null && document.activeElement !== document.body) {
      return;
    }
    const rows = listRef.current?.querySelectorAll<HTMLElement>('[role="treeitem"]') ?? [];
    const next = rows[Math.min(last.index, rows.length - 1)];
    (next ?? document.getElementById(emptyFocusId))?.focus();
  }, [pathList, emptyFocusId]);

  const onFocus = (event: FocusEvent<HTMLUListElement>): void => {
    const item =
      event.target instanceof HTMLElement ? event.target.closest("[data-tree-key]") : null;
    const path = item instanceof HTMLElement ? item.dataset.treeKey : undefined;
    focused.current = path === undefined ? undefined : { path, index: paths.indexOf(path) };
  };

  return { listRef, onFocus };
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
          <ActionButton
            icon="cloud-upload"
            label={
              item.linked
                ? `Upload ${item.path} to SuperOffice`
                : `Upload ${item.path} (download it again first)`
            }
            onClick={() => list.onUpload(item.path)}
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
