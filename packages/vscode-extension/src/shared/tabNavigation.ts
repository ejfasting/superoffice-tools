/** Keys that move between tabs in a tab list. */
export type TabNavigationKey = "ArrowLeft" | "ArrowRight" | "Home" | "End";

const TAB_KEYS: ReadonlySet<string> = new Set<TabNavigationKey>([
  "ArrowLeft",
  "ArrowRight",
  "Home",
  "End",
]);

/**
 * Checks whether a keyboard key moves between tabs.
 * @param key - `KeyboardEvent.key`.
 * @returns `true` for Left, Right, Home and End.
 */
export function isTabNavigationKey(key: string): key is TabNavigationKey {
  return TAB_KEYS.has(key);
}

/**
 * Works out which tab a key selects, following the WAI-ARIA tabs pattern: Left and Right move to the
 * previous or next tab and wrap around, Home and End go to the first or last tab.
 * @param count - How many tabs there are.
 * @param index - The index of the selected tab.
 * @param key - The key that was pressed.
 * @returns The index of the tab to select.
 */
export function nextTabIndex(count: number, index: number, key: TabNavigationKey): number {
  switch (key) {
    case "ArrowLeft":
      return (index - 1 + count) % count;
    case "ArrowRight":
      return (index + 1) % count;
    case "Home":
      return 0;
    case "End":
      return count - 1;
  }
}
