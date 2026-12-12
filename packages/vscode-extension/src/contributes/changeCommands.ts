import { commands, window } from "vscode";
import { originalUriOf } from "../providers/originalVersionProvider";
import type { ChangedScript, IChangeTracker } from "../services/changeTracker";
import { errorSentence } from "../shared/errors";
import { stringField } from "../shared/unknownValue";

/**
 * The handlers of the Changes tab's commands, registered with the others in `commands.ts`. Each
 * takes the changed script's `{ path }`.
 */

/**
 * Opens a diff between a changed script's stored SuperOffice version and its local file.
 * @param tracker - The change tracker, or `undefined` when no folder is open.
 * @param arg - The command argument, `{ path }`.
 * @returns Resolves once the diff is open.
 */
export async function showChanges(
  tracker: IChangeTracker | undefined,
  arg: unknown,
): Promise<void> {
  const script = findChangedScript(tracker, arg);
  if (!script) {
    return;
  }
  const { fileUri, name } = script;
  await commands.executeCommand(
    "vscode.diff",
    originalUriOf(fileUri),
    fileUri,
    `${name} (SuperOffice)`,
  );
}

/**
 * Opens a changed script's local file in an editor.
 * @param tracker - The change tracker, or `undefined` when no folder is open.
 * @param arg - The command argument, `{ path }`.
 * @returns Resolves once the file is open, or the error is shown.
 */
export async function openChangedFile(
  tracker: IChangeTracker | undefined,
  arg: unknown,
): Promise<void> {
  const script = findChangedScript(tracker, arg);
  if (!script) {
    return;
  }
  try {
    await window.showTextDocument(script.fileUri);
  } catch (error) {
    window.showErrorMessage(`Could not open ${script.name}: ${errorSentence(error)}`);
  }
}

/**
 * Asks, then restores a changed script's stored SuperOffice version over its local file.
 * @param tracker - The change tracker, or `undefined` when no folder is open.
 * @param arg - The command argument, `{ path }`.
 * @returns Resolves once the file is restored, the user declined, or the error is shown.
 */
export async function discardChanges(
  tracker: IChangeTracker | undefined,
  arg: unknown,
): Promise<void> {
  const script = findChangedScript(tracker, arg);
  if (!tracker || !script) {
    return;
  }
  const discard = "Discard";
  const choice = await window.showWarningMessage(
    `Discard changes to ${script.name}?`,
    {
      modal: true,
      detail:
        "The version last downloaded from SuperOffice is restored. It may be older than the one in SuperOffice now.",
    },
    discard,
  );
  if (choice !== discard) {
    return;
  }
  try {
    await tracker.discardChanges(script.fileUri);
  } catch (error) {
    window.showErrorMessage(`Could not discard changes to ${script.name}: ${errorSentence(error)}`);
  }
}

/**
 * Finds the changed script a command names. The path comes from the webview, so only a script that
 * is in the list right now counts.
 * @param tracker - The change tracker, or `undefined` when no folder is open.
 * @param arg - The command argument, `{ path }`.
 * @returns The script, or `undefined` when the argument names none.
 */
function findChangedScript(
  tracker: IChangeTracker | undefined,
  arg: unknown,
): ChangedScript | undefined {
  const path = stringField(arg, "path");
  return path === undefined ? undefined : tracker?.findChangedScript(path);
}
