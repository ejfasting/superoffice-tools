import { ExtensionContext, window } from "vscode";
import { ExplorerViewProvider } from "../providers/explorerViewProvider";
import { ApiSpecService } from "../services/apiSpecService";
import { ExplorerStore } from "../services/explorerStore";

export enum Views {
  Explorer = "ejfasting.view.explorer",
}

/**
 * Registers the SuperOffice explorer sidebar webview.
 * @param context - The extension context; registrations are disposed with it.
 * @param explorerStore - The data the explorer renders.
 * @param apiSpecService - The WebAPI endpoints for the API tab.
 * @returns The explorer provider.
 */
export function registerViews(
  context: ExtensionContext,
  explorerStore: ExplorerStore,
  apiSpecService: ApiSpecService,
): ExplorerViewProvider {
  const explorerViewProvider = new ExplorerViewProvider(
    context.extensionUri,
    explorerStore,
    apiSpecService,
  );
  context.subscriptions.push(
    explorerViewProvider,
    window.registerWebviewViewProvider(Views.Explorer, explorerViewProvider, {
      webviewOptions: { retainContextWhenHidden: false },
    }),
  );
  return explorerViewProvider;
}
