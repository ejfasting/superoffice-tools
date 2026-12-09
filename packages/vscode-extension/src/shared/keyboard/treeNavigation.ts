import type { ScriptTreeEntry } from "../explorer/explorerData";

/** What keyboard navigation needs to know about a row of any tree, in display order. */
export interface NavigableRow {
  /** Stable key that identifies the row. */
  readonly key: string;
  /** 1 for top-level rows, as in `aria-level`. */
  readonly level: number;
  /** Key of the row that contains this row, or `undefined` at the top level. */
  readonly parentKey: string | undefined;
  /** Whether the row can have children, like a folder. */
  readonly expandable: boolean;
  /** Whether the row's children are shown. Always `false` when not expandable. */
  readonly expanded: boolean;
}

/** A row the script tree currently shows, in display order. */
export interface VisibleRow extends NavigableRow {
  /** Stable key, `folder:<path>` or `script:<primaryKey>`. */
  readonly key: string;
  readonly entry: ScriptTreeEntry;
}

/** Keys that move focus or open and close folders in the tree. */
export type TreeNavigationKey =
  | "ArrowUp"
  | "ArrowDown"
  | "Home"
  | "End"
  | "ArrowRight"
  | "ArrowLeft";

/** What a navigation key should do. */
export type TreeNavigationAction =
  | { readonly kind: "focus"; readonly key: string }
  | { readonly kind: "toggle"; readonly key: string }
  | { readonly kind: "none" };

const NAVIGATION_KEYS: ReadonlySet<string> = new Set<TreeNavigationKey>([
  "ArrowUp",
  "ArrowDown",
  "Home",
  "End",
  "ArrowRight",
  "ArrowLeft",
]);

/**
 * Gives the key that identifies a tree entry.
 * @param entry - A folder or script.
 * @returns `folder:<path>` or `script:<primaryKey>`.
 */
export function treeEntryKey(entry: ScriptTreeEntry): string {
  return entry.kind === "folder" ? `folder:${entry.path}` : `script:${entry.script.primaryKey}`;
}

/**
 * Checks whether a keyboard key is one the tree handles for navigation.
 * @param key - `KeyboardEvent.key`.
 * @returns `true` for arrow keys, Home and End.
 */
export function isTreeNavigationKey(key: string): key is TreeNavigationKey {
  return NAVIGATION_KEYS.has(key);
}

/**
 * Checks whether a keyboard key activates the focused tree row, as the WAI-ARIA tree pattern
 * allows: Enter, and Space for a row that has no other use for it.
 * @param key - `KeyboardEvent.key`.
 * @returns `true` for Enter and Space.
 */
export function isActivationKey(key: string): boolean {
  return key === "Enter" || key === " ";
}

/**
 * Lists the rows the tree shows: every top-level entry, and the children of open folders.
 * @param entries - The top-level entries of the tree.
 * @param isOpen - Whether the folder with the given path is open.
 * @returns The visible rows in display order.
 */
export function visibleRows(
  entries: readonly ScriptTreeEntry[],
  isOpen: (path: string) => boolean,
): VisibleRow[] {
  const rows: VisibleRow[] = [];
  const visit = (level: readonly ScriptTreeEntry[], depth: number, parentKey?: string): void => {
    for (const entry of level) {
      const key = treeEntryKey(entry);
      const expanded = entry.kind === "folder" && isOpen(entry.path);
      rows.push({
        key,
        entry,
        level: depth,
        parentKey,
        expandable: entry.kind === "folder",
        expanded,
      });
      if (entry.kind === "folder" && expanded) {
        visit(entry.children, depth + 1, key);
      }
    }
  };
  visit(entries, 1);
  return rows;
}

/**
 * Works out what a navigation key does, following the WAI-ARIA tree view pattern:
 * Up/Down move to the previous or next row, Home/End to the first or last row,
 * Right opens a closed folder or moves into an open one, and Left closes an open folder
 * or moves to the parent folder. Works for any tree whose rows are {@link NavigableRow}s.
 * @param rows - The visible rows, for example from {@link visibleRows}.
 * @param currentKey - Key of the focused row.
 * @param key - The key that was pressed.
 * @param canToggle - Whether folders can be opened and closed. `false` while a filter shows every folder open.
 * @returns The action to take.
 */
export function treeNavigationAction(
  rows: readonly NavigableRow[],
  currentKey: string,
  key: TreeNavigationKey,
  canToggle: boolean,
): TreeNavigationAction {
  const index = rows.findIndex((row) => row.key === currentKey);
  const current = rows[index];
  if (!current) {
    return focusRow(rows[0]);
  }

  switch (key) {
    case "ArrowUp":
      return focusRow(rows[index - 1]);
    case "ArrowDown":
      return focusRow(rows[index + 1]);
    case "Home":
      return focusRow(rows[0]);
    case "End":
      return focusRow(rows[rows.length - 1]);
    case "ArrowRight":
      if (!current.expandable) {
        return NONE;
      }
      if (!current.expanded) {
        return canToggle ? { kind: "toggle", key: current.key } : NONE;
      }
      return rows[index + 1]?.parentKey === current.key ? focusRow(rows[index + 1]) : NONE;
    case "ArrowLeft":
      if (current.expanded && canToggle) {
        return { kind: "toggle", key: current.key };
      }
      return current.parentKey === undefined ? NONE : { kind: "focus", key: current.parentKey };
  }
}

const NONE: TreeNavigationAction = { kind: "none" };

function focusRow(row: NavigableRow | undefined): TreeNavigationAction {
  return row ? { kind: "focus", key: row.key } : NONE;
}
