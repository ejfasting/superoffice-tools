import { commands, Position, ProgressLocation, Range, Uri, window, workspace } from "vscode";
import { remoteUriOf } from "../providers/remoteVersionProvider";
import type { ChangedScript } from "../services/changeTracker";
import {
  ScriptChangedAgainError,
  ScriptConflictError,
  ScriptDeletedError,
  ScriptNotLinkedError,
  ScriptValidationError,
  UnsupportedScriptFileError,
  WrongTenantError,
} from "../services/scriptUploadService";
import {
  NotSignedInError,
  SessionExpiredError,
  TenantChangedError,
} from "../shared/auth/sessionGuard";
import { errorSentence } from "../shared/errors";
import { conflictDiffTitle } from "../shared/explorer/conflictDiff";
import { findScriptByFilePath } from "../shared/explorer/scriptFilePath";
import { SCRIPTS_ROOT_NAME } from "../shared/explorer/scriptTree";
import { stringField } from "../shared/unknownValue";
import { Commands, showErrorWithAction, SIGN_IN } from "./commands";
import type { CommandDependencies } from "./commands";

/** The label of the button that opens the file at the line SuperOffice rejected. */
const GO_TO_LINE = "Go to Line";

/** The label of the button that opens the conflict diff. */
const SHOW_DIFF = "Show Diff";

/**
 * Uploads a changed script's file to SuperOffice, after checking that it is saved, linked to the
 * signed-in tenant, and confirmed by the user. The handler of the Changes tab's Upload command,
 * registered in `commands.ts`.
 * @param deps - The services the commands use.
 * @param arg - The command argument, `{ path }`.
 * @returns Resolves once the script is uploaded, the user declined, or the error is shown.
 */
export async function uploadChange(deps: CommandDependencies, arg: unknown): Promise<void> {
  const path = stringField(arg, "path");
  // The path comes from the webview, so only a script that is in the list right now counts.
  const script = path === undefined ? undefined : deps.changeTracker?.findChangedScript(path);
  const uploads = deps.scriptUploadService;
  if (!script || !uploads) {
    return;
  }
  if (hasUnsavedEdits(script.fileUri)) {
    // The upload sends the file on disk, which is also what the Changes tab compares.
    window.showErrorMessage(`Save ${script.name} before uploading it.`);
    return;
  }
  let tenant: string;
  try {
    tenant = uploads.checkTarget(script).link.tenant;
  } catch (error) {
    showUploadError(deps, script, error);
    return;
  }
  if (!(await confirmUpload(script.name, tenant))) {
    return;
  }
  try {
    await window.withProgress(
      { location: ProgressLocation.Notification, title: `Uploading ${script.name}...` },
      () => uploads.upload(script),
    );
    window.showInformationMessage(`Uploaded ${script.name} to ${tenant}.`);
  } catch (error) {
    showUploadError(deps, script, error);
  }
}

/**
 * Tells whether a file is open in an editor with edits that are not saved.
 * @param file - The file.
 * @returns `true` when it has unsaved edits.
 */
export function hasUnsavedEdits(file: Uri): boolean {
  return workspace.textDocuments.some(
    (document) => document.isDirty && document.uri.toString() === file.toString(),
  );
}

/**
 * Asks, in a modal, whether to upload a script to a tenant.
 * @param name - The file name.
 * @param tenant - The tenant it goes to.
 * @returns `true` when the user chose Upload.
 */
async function confirmUpload(name: string, tenant: string): Promise<boolean> {
  const upload = "Upload";
  const choice = await window.showWarningMessage(
    `Upload ${name} to ${tenant}?`,
    { modal: true, detail: "Your local version replaces the script's code in SuperOffice." },
    upload,
  );
  return choice === upload;
}

/**
 * Tells the user why an upload stopped, with a button when there is something to do about it.
 * Used by Force Upload too.
 * @param deps - The services the commands use, to find the script to download again.
 * @param script - The changed script.
 * @param error - The caught value.
 */
export function showUploadError(
  deps: CommandDependencies,
  script: ChangedScript,
  error: unknown,
): void {
  if (error instanceof SessionExpiredError) {
    return; // Signing out already told the user to sign in again.
  }
  if (error instanceof NotSignedInError) {
    showErrorWithAction(error.message, SIGN_IN);
    return;
  }
  if (error instanceof ScriptNotLinkedError) {
    showNotLinked(deps, script, error);
    return;
  }
  if (error instanceof ScriptValidationError) {
    showValidationError(script, error);
    return;
  }
  if (error instanceof ScriptConflictError || error instanceof ScriptChangedAgainError) {
    showConflict(deps, script, error);
    return;
  }
  if (
    error instanceof WrongTenantError ||
    error instanceof TenantChangedError ||
    error instanceof UnsupportedScriptFileError ||
    error instanceof ScriptDeletedError
  ) {
    window.showErrorMessage(error.message);
    return;
  }
  window.showErrorMessage(`Could not upload ${script.name}: ${errorSentence(error)}`);
}

/**
 * Keeps the SuperOffice code of a conflict as the file's conflict snapshot, then tells the user.
 * A new conflict gets a Show Diff button; a script that changed again during Force Upload needs
 * none, since its open diff updates with the snapshot.
 * @param deps - The services the commands use.
 * @param script - The changed script.
 * @param error - The conflict, with the SuperOffice code.
 */
function showConflict(
  deps: CommandDependencies,
  script: ChangedScript,
  error: ScriptConflictError | ScriptChangedAgainError,
): void {
  deps.conflictSnapshots.setSnapshot(script.fileUri, error.serverSource);
  if (error instanceof ScriptChangedAgainError) {
    window.showErrorMessage(error.message);
    return;
  }
  // Not awaited: a notification left open must not keep the command running.
  void window.showErrorMessage(error.message, SHOW_DIFF).then(async (choice) => {
    if (choice !== SHOW_DIFF) {
      return;
    }
    const title = conflictDiffTitle(script.name);
    await commands.executeCommand(
      "vscode.diff",
      remoteUriOf(script.fileUri),
      script.fileUri,
      title,
    );
  });
}

/**
 * Tells the user that a script must be downloaded again before it can be uploaded, with a
 * Download Again button when the explorer lists the script the file came from.
 * @param deps - The services the commands use.
 * @param script - The changed script.
 * @param error - The error, whose message says what to do.
 */
function showNotLinked(
  deps: CommandDependencies,
  script: ChangedScript,
  error: ScriptNotLinkedError,
): void {
  // The index entry has no script ID, so the script is found by the path its download writes to.
  const scripts = deps.explorerStore.scriptsInFolder(SCRIPTS_ROOT_NAME);
  const found = findScriptByFilePath(scripts, script.path);
  if (!found) {
    window.showErrorMessage(error.message);
    return;
  }
  showErrorWithAction(error.message, {
    label: "Download Again",
    command: Commands.DownloadScript,
    arg: { primaryKey: found.primaryKey },
  });
}

/**
 * Tells the user that SuperOffice rejected the code, with a button that opens the file at the
 * line with the error when SuperOffice named one.
 * @param script - The changed script.
 * @param error - The error, with its message and line.
 */
function showValidationError(script: ChangedScript, error: ScriptValidationError): void {
  const { line } = error;
  if (line === undefined) {
    window.showErrorMessage(error.message);
    return;
  }
  // Not awaited: a notification left open must not keep the command running.
  void window.showErrorMessage(error.message, GO_TO_LINE).then(async (choice) => {
    if (choice !== GO_TO_LINE) {
      return;
    }
    const position = new Position(line - 1, 0);
    try {
      await window.showTextDocument(script.fileUri, { selection: new Range(position, position) });
    } catch (openError) {
      window.showErrorMessage(`Could not open ${script.name}: ${errorSentence(openError)}`);
    }
  });
}
