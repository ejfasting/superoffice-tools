import { ExtensionContext, window } from "vscode";
import { ExplorerViewProvider } from "../providers/explorerViewProvider";
import type { IExplorerStore } from "../services/explorerStore";
import type { IChangeTracker } from "../services/changeTracker";

export enum Views {
  Explorer = "ejfasting.view.explorer",
}

/**
 * Registers the SuperOffice explorer sidebar webview.
 * @param context - The extension context; registrations are disposed with it.
 * @param explorerStore - The data the explorer renders.
 * @param changeTracker - The changed scripts for the Changes tab, or `undefined` when no folder is open.
 * @returns The explorer provider.
 */
export function registerViews(
  context: ExtensionContext,
  explorerStore: IExplorerStore,
  changeTracker: IChangeTracker | undefined,
): ExplorerViewProvider {
  const explorerViewProvider = new ExplorerViewProvider(
    context.extensionUri,
    explorerStore,
    changeTracker,
  );
  context.subscriptions.push(
    explorerViewProvider,
    window.registerWebviewViewProvider(Views.Explorer, explorerViewProvider, {
      webviewOptions: { retainContextWhenHidden: false },
    }),
  );
  return explorerViewProvider;
}
