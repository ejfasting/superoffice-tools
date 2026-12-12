import { posix } from "node:path";
import { ProgressLocation, TabInputTextDiff, Uri, window, workspace } from "vscode";
import type { CommandDependencies } from "./commands";
import { showUploadError } from "./uploadCommands";

/**
 * Uploads the local file of the active conflict diff over the SuperOffice code that diff shows.
 * The handler of the Force Upload button in a conflict diff's title bar, registered in
 * `commands.ts`; its errors are shown as Upload's are. Edits merged in the diff are saved first.
 * @param deps - The services the commands use.
 * @returns Resolves once the script is uploaded, the user declined, or the error is shown.
 */
export async function forceUpload(deps: CommandDependencies): Promise<void> {
  const input = window.tabGroups.activeTabGroup.activeTab?.input;
  const uploads = deps.scriptUploadService;
  if (!(input instanceof TabInputTextDiff) || !uploads) {
    return;
  }
  const file = input.modified;
  const name = posix.basename(file.path);
  // Not only the changed list: merging may have made the file equal to the stored version again.
  const script = deps.changeTracker?.findTrackedScript(file);
  const snapshot = deps.conflictSnapshots.getSnapshot(file);
  if (!script || snapshot === undefined) {
    window.showErrorMessage(
      `There is no upload conflict for ${name}. Upload it from the Changes tab to check it again.`,
    );
    return;
  }
  if (!(await saveIfUnsaved(file))) {
    window.showErrorMessage(`Save ${name} before uploading it.`);
    return;
  }
  let tenant: string;
  try {
    tenant = uploads.checkTarget(script).link.tenant;
  } catch (error) {
    showUploadError(deps, script, error);
    return;
  }
  if (!(await confirmForceUpload(name, tenant))) {
    return;
  }
  try {
    await window.withProgress(
      { location: ProgressLocation.Notification, title: `Uploading ${name}...` },
      () => uploads.forceUpload(script, snapshot),
    );
    deps.conflictSnapshots.clearSnapshot(file);
    window.showInformationMessage(`Uploaded ${name} to ${tenant}.`);
  } catch (error) {
    showUploadError(deps, script, error);
  }
}

/**
 * Saves a file that is open with unsaved edits.
 * @param file - The file.
 * @returns `true` when the file has no unsaved edits now.
 */
async function saveIfUnsaved(file: Uri): Promise<boolean> {
  const document = workspace.textDocuments.find(
    (open) => open.isDirty && open.uri.toString() === file.toString(),
  );
  return document ? document.save() : true;
}

/**
 * Asks, in a modal, whether to overwrite a script's code in SuperOffice.
 * @param name - The file name.
 * @param tenant - The tenant it goes to.
 * @returns `true` when the user chose Overwrite.
 */
async function confirmForceUpload(name: string, tenant: string): Promise<boolean> {
  const overwrite = "Overwrite";
  const choice = await window.showWarningMessage(
    `Overwrite ${name} in ${tenant} with your local version?`,
    { modal: true, detail: "The changes made in SuperOffice are lost." },
    overwrite,
  );
  return choice === overwrite;
}
