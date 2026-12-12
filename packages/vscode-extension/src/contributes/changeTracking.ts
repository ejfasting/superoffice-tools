import { ExtensionContext, workspace } from "vscode";
import { ORIGINAL_SCHEME, OriginalVersionProvider } from "../providers/originalVersionProvider";
import { ChangeTracker } from "../services/changeTracker";
import type { IChangeTracker } from "../services/changeTracker";
import { ScriptOriginalStore } from "../services/scriptOriginalStore";
import type { ITextFileService } from "../services/textFileService";
import type { Logger } from "../shared/logger";

/**
 * Creates the services that track downloaded scripts, registers the provider that serves their
 * SuperOffice versions for diffs, then loads the tracked scripts from disk. Without an open folder
 * there is nothing to track, so nothing is registered; VS Code restarts the extension when the
 * first folder is opened.
 * @param context - The extension context; registrations are disposed with it.
 * @param textFiles - Reads and writes the tracked files and the `.superoffice` folder.
 * @param log - Records tracked scripts that cannot be restored.
 * @returns The change tracker, or `undefined` when no folder is open.
 */
export async function registerChangeTracking(
  context: ExtensionContext,
  textFiles: ITextFileService,
  log: Logger,
): Promise<IChangeTracker | undefined> {
  const workspaceRoot = workspace.workspaceFolders?.[0]?.uri;
  if (!workspaceRoot) {
    return undefined;
  }

  const store = new ScriptOriginalStore(textFiles, workspaceRoot, log);
  const changeTracker = new ChangeTracker(textFiles, store, workspaceRoot);
  const originalVersionProvider = new OriginalVersionProvider(changeTracker);
  context.subscriptions.push(
    changeTracker,
    originalVersionProvider,
    workspace.registerTextDocumentContentProvider(ORIGINAL_SCHEME, originalVersionProvider),
  );
  await changeTracker.initialize();
  return changeTracker;
}
