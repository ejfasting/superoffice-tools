import type { KeyboardEvent, ReactElement, ReactNode } from "react";
import { isTabNavigationKey, nextTabIndex } from "../../shared/keyboard/tabNavigation";

/** A tab of a {@link Tabs} list. */
export interface TabItem<Id extends string> {
  readonly id: Id;
  readonly label: string;
  /** A number shown after the label, such as how many items the tab has. */
  readonly count?: number;
}

/** Props for {@link Tabs}. */
export interface TabsProps<Id extends string> {
  /** Names the tab list for screen readers. */
  readonly label: string;
  /** Makes the element ids unique when a page has more than one tab list. */
  readonly idPrefix: string;
  readonly tabs: readonly TabItem<Id>[];
  readonly selected: Id;
  readonly onSelect: (id: Id) => void;
  /** The selected tab's panel. */
  readonly children: ReactNode;
}

/**
 * Tabs with one panel, following the WAI-ARIA tabs pattern: only the selected tab is in the Tab
 * order, Left and Right select the previous or next tab, and Home and End the first or last.
 * @param props - The tabs, the selected tab and its panel.
 * @returns The tab list and panel.
 */
export function Tabs<Id extends string>({
  label,
  idPrefix,
  tabs,
  selected,
  onSelect,
  children,
}: TabsProps<Id>): ReactElement {
  const tabId = (id: Id): string => `${idPrefix}-tab-${id}`;
  const panelId = `${idPrefix}-panel`;

  const onKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    if (!isTabNavigationKey(event.key)) {
      return;
    }
    event.preventDefault();
    const index = tabs.findIndex((tab) => tab.id === selected);
    const next = tabs[nextTabIndex(tabs.length, index, event.key)];
    if (next) {
      onSelect(next.id);
      document.getElementById(tabId(next.id))?.focus();
    }
  };

  return (
    <>
      <div className="tabs" role="tablist" aria-label={label} onKeyDown={onKeyDown}>
        {tabs.map(({ id, label: tabLabel, count }) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={tabId(id)}
            aria-selected={id === selected}
            aria-controls={panelId}
            tabIndex={id === selected ? 0 : -1}
            className={id === selected ? "tab tab-active" : "tab"}
            onClick={() => onSelect(id)}
          >
            {tabLabel}
            {count !== undefined && <span className="tab-count">{count}</span>}
          </button>
        ))}
      </div>
      <div id={panelId} role="tabpanel" aria-labelledby={tabId(selected)}>
        {children}
      </div>
    </>
  );
}
