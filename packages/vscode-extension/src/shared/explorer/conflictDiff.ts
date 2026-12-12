import { isRecord } from "../unknownValue";

/**
 * URI scheme for the SuperOffice code fetched when an upload found a conflict, shown read-only on
 * the left of the conflict diff.
 */
export const REMOTE_SCHEME = "superoffice-remote";

/**
 * The context key that is true while the active editor is a conflict diff, so its title bar shows
 * Force Upload. Our own key: in a diff, the built-in `resourceScheme` describes the right (local)
 * side, so it cannot tell a conflict diff from any other diff of the same file.
 */
export const CONFLICT_DIFF_CONTEXT = "superoffice.conflictDiffActive";

/**
 * Tells whether an editor tab's input is a conflict diff: a text diff whose left side uses the
 * `superoffice-remote` scheme. Checked by shape, so it needs no `vscode` import; a
 * `TabInputTextDiff` has `original` and `modified` URIs.
 * @param input - The active tab's input, of any kind, or `undefined` when no tab is active.
 * @returns `true` for a conflict diff.
 */
export function isConflictDiffInput(input: unknown): boolean {
  if (!isRecord(input) || !isRecord(input["modified"])) {
    return false;
  }
  const original = input["original"];
  return isRecord(original) && original["scheme"] === REMOTE_SCHEME;
}

/**
 * The title of a conflict diff.
 * @param name - The file name.
 * @returns The title, naming both sides.
 */
export function conflictDiffTitle(name: string): string {
  return `${name} (SuperOffice now ↔ local)`;
}
