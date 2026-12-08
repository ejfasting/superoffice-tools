import {
  CancellationToken,
  commands,
  Disposable,
  Uri,
  WebviewView,
  WebviewViewProvider,
  WebviewViewResolveContext,
} from "vscode";
import { Commands } from "../contributes/commands";
import { ApiSpecService } from "../services/apiSpecService";
import { ExplorerStore } from "../services/explorerStore";
import { summarizeCatalog } from "../shared/apiEndpoints";
import type { EndpointGroup } from "../shared/apiEndpoints";
import type { ExplorerState, LoadState } from "../shared/explorerData";
import { ExplorerToExtensionMessage, ExtensionToExplorerMessage } from "../shared/messages";
import { renderWebviewHtml, webviewOptions } from "./webviewAssets";

/**
 * The SuperOffice explorer sidebar: a webview with Scripts, Extra Tables and API tabs.
 * It renders {@link ExplorerStore} state and the WebAPI endpoints, and turns user actions into
 * extension commands.
 */
export class ExplorerViewProvider implements WebviewViewProvider, Disposable {
  private view: WebviewView | undefined;
  private readonly disposables: Disposable[] = [];
  /** The endpoints never change while the extension runs, so they are summarized once. */
  private endpoints: Promise<LoadState<readonly EndpointGroup[]>> | undefined;

  constructor(
    private readonly extensionUri: Uri,
    private readonly store: ExplorerStore,
    private readonly apiSpecService: ApiSpecService,
  ) {
    this.disposables.push(store.onDidChange((state) => this.postState(state)));
  }

  public resolveWebviewView(
    webviewView: WebviewView,
    _context: WebviewViewResolveContext,
    _token: CancellationToken,
  ): void {
    this.view = webviewView;
    webviewView.webview.options = webviewOptions(this.extensionUri);
    webviewView.webview.html = renderWebviewHtml(
      webviewView.webview,
      this.extensionUri,
      "explorer",
      "SuperOffice Explorer",
    );

    const messageListener = webviewView.webview.onDidReceiveMessage(
      (message: ExplorerToExtensionMessage) => this.handleMessage(message),
    );
    webviewView.onDidDispose(() => {
      messageListener.dispose();
      this.view = undefined;
    });
  }

  public dispose(): void {
    this.disposables.forEach((disposable) => disposable.dispose());
  }

  private async handleMessage(message: ExplorerToExtensionMessage): Promise<void> {
    switch (message.type) {
      case "ready":
        this.postState(this.store.state);
        await this.postEndpoints();
        return;
      case "refresh":
        await Promise.all([
          commands.executeCommand(Commands.RefreshExplorer),
          this.postEndpoints(),
        ]);
        return;
      case "openScript":
        await commands.executeCommand(Commands.ViewScriptDetails, {
          primaryKey: message.primaryKey,
        });
        return;
      case "downloadScript":
        await commands.executeCommand(Commands.DownloadScript, { primaryKey: message.primaryKey });
        return;
      case "downloadFolder":
        await commands.executeCommand(Commands.DownloadScriptFolder, { path: message.path });
        return;
      case "openExtraTable":
        await commands.executeCommand(Commands.ViewExtraTable, { name: message.name });
        return;
      case "openEndpoint":
        await commands.executeCommand(Commands.OpenEndpoint, { id: message.id });
        return;
    }
  }

  private async postEndpoints(): Promise<void> {
    this.endpoints ??= this.apiSpecService.catalog("rest").then(
      (catalog): LoadState<readonly EndpointGroup[]> => ({
        status: "loaded",
        data: summarizeCatalog(catalog),
      }),
      (error: unknown): LoadState<readonly EndpointGroup[]> => {
        this.endpoints = undefined; // Try again next time the sidebar loads.
        return { status: "error", message: error instanceof Error ? error.message : String(error) };
      },
    );
    const message: ExtensionToExplorerMessage = {
      type: "endpoints",
      endpoints: await this.endpoints,
    };
    void this.view?.webview.postMessage(message);
  }

  private postState(state: ExplorerState): void {
    const message: ExtensionToExplorerMessage = { type: "state", state };
    void this.view?.webview.postMessage(message);
  }
}
