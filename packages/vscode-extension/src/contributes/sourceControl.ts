import { ExtensionContext, workspace } from "vscode";
import { ScmTextDocumentContentProvider } from "../providers/scmTextDocumentContentProvider";
import { ScmService } from "../services/scmService";
import type { IScmService } from "../services/scmService";
import type { ITextFileService } from "../services/textFileService";
import type { Logger } from "../shared/logger";

/** URI scheme for the server version of a downloaded script, shown on the left of a diff. */
export const ORIGINAL_SCHEME = "superoffice-original";

/**
 * Registers the SuperOffice source control and the provider for the original script versions,
 * then restores the tracked scripts from disk. Without an open folder there is nothing to track,
 * so nothing is registered; VS Code restarts the extension when the first folder is opened.
 * @param context - The extension context; registrations are disposed with it.
 * @param textFiles - Reads and writes the tracked files.
 * @param log - Records tracked scripts that cannot be restored.
 * @returns The source control service, or `undefined` when no folder is open.
 */
export async function registerSourceControl(
  context: ExtensionContext,
  textFiles: ITextFileService,
  log: Logger,
): Promise<IScmService | undefined> {
  const workspaceRoot = workspace.workspaceFolders?.[0]?.uri;
  if (!workspaceRoot) {
    return undefined;
  }

  const scmTextDocumentContentProvider = new ScmTextDocumentContentProvider();

  context.subscriptions.push(
    workspace.registerTextDocumentContentProvider(ORIGINAL_SCHEME, scmTextDocumentContentProvider),
  );
  context.subscriptions.push(scmTextDocumentContentProvider);

  const scmService = new ScmService(textFiles, scmTextDocumentContentProvider, workspaceRoot, log);
  context.subscriptions.push(scmService);
  await scmService.initialize();

  return scmService;
}
