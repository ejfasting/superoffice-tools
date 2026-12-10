import { useRef, useState } from "react";
import type { ComponentPropsWithRef, KeyboardEvent } from "react";
import {
  isActivationKey,
  isTreeNavigationKey,
  treeNavigationAction,
} from "../../shared/keyboard/treeNavigation";
import type { NavigableRow } from "../../shared/keyboard/treeNavigation";

/** Props for a focusable `treeitem` element, including `data-*` attributes. */
export type TreeItemAttributes = ComponentPropsWithRef<"li"> & Record<`data-${string}`, string>;

/** What a tree component needs for keyboard support. */
export interface TreeKeyboard {
  /** Handles keys on the tree's `<ul role="tree">`. */
  readonly onKeyDown: (event: KeyboardEvent<HTMLUListElement>) => void;
  /**
   * Attributes for a row's `treeitem` element. Focus lands on the `<li>`, so screen readers announce
   * the item with its level and expanded state.
   * @param row - The row.
   * @param label - The accessible name.
   * @returns The attributes to spread on the `<li>`.
   */
  readonly itemAttributes: (row: NavigableRow, label: string) => TreeItemAttributes;
}

/**
 * Keyboard support for a WAI-ARIA tree view: one row is in the Tab order (a roving tab stop), arrow
 * keys move between rows and open or close expandable rows, Home/End jump to the first or last row,
 * and Enter or Space activate the focused row.
 * @param rows - The visible rows in display order.
 * @param activate - Opens a leaf row, or opens or closes an expandable one.
 * @param canToggle - Whether expandable rows can be opened and closed. `false` while a filter shows everything open.
 * @returns The key handler and the attributes for each row.
 */
export function useTreeKeyboard<Row extends NavigableRow>(
  rows: readonly Row[],
  activate: (row: Row) => void,
  canToggle: boolean,
): TreeKeyboard {
  const [focusedKey, setFocusedKey] = useState<string | undefined>(undefined);
  const rowElements = useRef(new Map<string, HTMLLIElement>());
  const rowsByKey = new Map(rows.map((row) => [row.key, row]));
  // Keep a tab stop even when the focused row is filtered out or inside a closed parent.
  const activeKey =
    focusedKey !== undefined && rowsByKey.has(focusedKey) ? focusedKey : rows[0]?.key;

  const onKeyDown = (event: KeyboardEvent<HTMLUListElement>): void => {
    const key = event.target instanceof HTMLElement ? event.target.dataset.treeKey : undefined;
    const row = key === undefined ? undefined : rowsByKey.get(key);
    if (!row) {
      return;
    }
    if (isActivationKey(event.key)) {
      event.preventDefault();
      activate(row);
      return;
    }
    if (!isTreeNavigationKey(event.key)) {
      return;
    }
    event.preventDefault();
    const action = treeNavigationAction(rows, row.key, event.key, canToggle);
    if (action.kind === "focus") {
      setFocusedKey(action.key);
      rowElements.current.get(action.key)?.focus();
    } else if (action.kind === "toggle") {
      activate(row);
    }
  };

  const itemAttributes = (row: NavigableRow, label: string): TreeItemAttributes =>
    treeItemAttributes(row, label, row.key === activeKey, rowElements.current, setFocusedKey);

  return { onKeyDown, itemAttributes };
}

/**
 * Builds a row's `treeitem` attributes.
 * @param row - The row.
 * @param label - The accessible name.
 * @param isTabStop - Whether the row is the tree's one tab stop.
 * @param rowElements - The rendered rows by key, so arrow keys can move focus; kept up to date here.
 * @param onFocused - Called with the row's key when the row itself gets focus.
 * @returns The attributes to spread on the `<li>`.
 */
function treeItemAttributes(
  row: NavigableRow,
  label: string,
  isTabStop: boolean,
  rowElements: Map<string, HTMLLIElement>,
  onFocused: (key: string) => void,
): TreeItemAttributes {
  return {
    role: "treeitem",
    className: "tree-item",
    "aria-label": label,
    "aria-level": row.level,
    "aria-expanded": row.expandable ? row.expanded : undefined,
    tabIndex: isTabStop ? 0 : -1,
    "data-tree-key": row.key,
    ref: (element) => {
      if (element) {
        rowElements.set(row.key, element);
      } else {
        rowElements.delete(row.key);
      }
    },
    onFocus: (event) => {
      // Focus events bubble from nested items; only the item itself becomes the tab stop.
      if (event.target === event.currentTarget) {
        onFocused(row.key);
      }
    },
  };
}
