import { commands, ExtensionContext, window, workspace } from "vscode";
import { ORIGINAL_SCHEME, OriginalVersionProvider } from "../providers/originalVersionProvider";
import { RemoteVersionProvider } from "../providers/remoteVersionProvider";
import { ChangeTracker } from "../services/changeTracker";
import type { IChangeTracker } from "../services/changeTracker";
import { ConflictSnapshotStore } from "../services/conflictSnapshotStore";
import type { IConflictSnapshotStore } from "../services/conflictSnapshotStore";
import { ScriptOriginalStore } from "../services/scriptOriginalStore";
import type { ITextFileService } from "../services/textFileService";
import {
  CONFLICT_DIFF_CONTEXT,
  isConflictDiffInput,
  REMOTE_SCHEME,
} from "../shared/explorer/conflictDiff";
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

/**
 * Creates the store of conflict snapshots, registers the provider that serves them for conflict
 * diffs, and keeps the `superoffice.conflictDiffActive` context key in step with the active tab, so
 * the Force Upload button shows only in a conflict diff's title bar.
 * @param context - The extension context; registrations are disposed with it.
 * @returns The conflict snapshot store.
 */
export function registerConflictDiff(context: ExtensionContext): IConflictSnapshotStore {
  const snapshots = new ConflictSnapshotStore();
  const remoteVersionProvider = new RemoteVersionProvider(snapshots);
  const updateContext = (): void => {
    const input = window.tabGroups.activeTabGroup.activeTab?.input;
    void commands.executeCommand("setContext", CONFLICT_DIFF_CONTEXT, isConflictDiffInput(input));
  };
  context.subscriptions.push(
    snapshots,
    remoteVersionProvider,
    workspace.registerTextDocumentContentProvider(REMOTE_SCHEME, remoteVersionProvider),
    window.tabGroups.onDidChangeTabs(updateContext),
    window.tabGroups.onDidChangeTabGroups(updateContext),
  );
  updateContext();
  return snapshots;
}
