import { ExtensionContext, workspace } from "vscode";
import { ScmTextDocumentContentProvider } from "../providers/scmTextDocumentContentProvider";
import { ScmService } from "../services/scmService";
import type { IScmService } from "../services/scmService";
import type { ITextFileService } from "../services/textFileService";

/** URI scheme for the server version of a downloaded script, shown on the left of a diff. */
export const ORIGINAL_SCHEME = "superoffice-original";

/**
 * Registers the SuperOffice source control and the provider for the original script versions,
 * then restores the tracked scripts from disk.
 * @param context - The extension context; registrations are disposed with it.
 * @param textFiles - Reads and writes the tracked files.
 * @returns The source control service.
 */
export async function registerSourceControl(
  context: ExtensionContext,
  textFiles: ITextFileService,
): Promise<IScmService> {
  const scmTextDocumentContentProvider = new ScmTextDocumentContentProvider();

  context.subscriptions.push(
    workspace.registerTextDocumentContentProvider(ORIGINAL_SCHEME, scmTextDocumentContentProvider),
  );
  context.subscriptions.push(scmTextDocumentContentProvider);

  const scmService = new ScmService(textFiles, scmTextDocumentContentProvider);
  context.subscriptions.push(scmService);
  await scmService.initialize();

  return scmService;
}
