import { commands, Disposable, Uri, ViewColumn, WebviewPanel, window } from "vscode";
import { Commands } from "../contributes/commands";
import {
  DetailsContent,
  DetailsToExtensionMessage,
  ExtensionToDetailsMessage,
  isMessage,
} from "../shared/messages";
import { renderWebviewHtml, webviewOptions } from "./webviewAssets";

const DETAILS_VIEW_TYPE = "ejfasting.details";

interface OpenPanel {
  readonly panel: WebviewPanel;
  /** Latest content, re-sent whenever the webview reloads (it does when a hidden tab is shown again). */
  content: DetailsContent;
}

/**
 * Opens script and extra table details in editor tabs, one tab per item.
 * Opening an item that already has a tab brings that tab to the front.
 */
export class DetailsPanels implements Disposable {
  private readonly panels = new Map<string, OpenPanel>();

  constructor(private readonly extensionUri: Uri) {}

  /**
   * Shows the details of a script or extra table.
   * @param content - What to show.
   */
  public show(content: DetailsContent): void {
    const key = panelKey(content);
    const existing = this.panels.get(key);
    if (existing) {
      existing.content = content;
      this.post(existing);
      existing.panel.reveal();
      return;
    }

    const title = content.kind === "script" ? content.script.name : content.table.name;
    const panel = window.createWebviewPanel(DETAILS_VIEW_TYPE, title, ViewColumn.Active, {
      ...webviewOptions(this.extensionUri),
      enableFindWidget: true,
    });
    panel.iconPath = Uri.joinPath(this.extensionUri, "resources", "logo.svg");
    panel.webview.html = renderWebviewHtml(panel.webview, this.extensionUri, "details", title);

    const open: OpenPanel = { panel, content };
    const messageListener = panel.webview.onDidReceiveMessage((message: unknown) =>
      this.handleMessage(open, message),
    );
    panel.onDidDispose(() => {
      messageListener.dispose();
      this.panels.delete(key);
    });
    this.panels.set(key, open);
  }

  public dispose(): void {
    this.panels.forEach((open) => open.panel.dispose());
    this.panels.clear();
  }

  private async handleMessage(open: OpenPanel, message: unknown): Promise<void> {
    if (!isMessage(message)) {
      return;
    }
    const typed = message as DetailsToExtensionMessage;
    switch (typed.type) {
      case "ready":
        this.post(open);
        return;
      case "downloadScript":
        await commands.executeCommand(Commands.DownloadScript, { primaryKey: typed.primaryKey });
        return;
    }
  }

  private post(open: OpenPanel): void {
    const message: ExtensionToDetailsMessage = { type: "show", content: open.content };
    void open.panel.webview.postMessage(message);
  }
}

function panelKey(content: DetailsContent): string {
  return content.kind === "script"
    ? `script:${content.script.primaryKey}`
    : `extraTable:${content.table.name}`;
}
