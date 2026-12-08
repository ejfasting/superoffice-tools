import { Disposable, env, Uri, ViewColumn, WebviewPanel, window, workspace } from "vscode";
import { requestErrorMessage } from "../services/apiRequestService";
import type { ApiRequestService, SentRequest } from "../services/apiRequestService";
import { displayPath } from "../shared/apiEndpoints";
import { buildRequest } from "../shared/apiRequest";
import type { HttpRequest, RequestInput } from "../shared/apiRequest";
import type {
  ExtensionToRequestMessage,
  RequestOutcome,
  RequestTabContent,
  RequestToExtensionMessage,
} from "../shared/messages";
import { displayBody } from "../shared/responseFormat";
import { renderWebviewHtml, webviewOptions } from "./webviewAssets";

const REQUEST_VIEW_TYPE = "ejfasting.request";

interface OpenPanel {
  readonly panel: WebviewPanel;
  readonly content: RequestTabContent;
  /** The last request's outcome, re-sent whenever the webview reloads. */
  outcome: RequestOutcome | undefined;
  /** The last response's full body, for "Open in editor". */
  fullBody: string;
  disposed: boolean;
}

/**
 * Opens WebAPI endpoints in request tabs, one tab per endpoint, and sends their requests.
 * Opening an endpoint that already has a tab brings that tab to the front.
 */
export class RequestPanels implements Disposable {
  private readonly panels = new Map<string, OpenPanel>();

  constructor(
    private readonly extensionUri: Uri,
    private readonly requestService: ApiRequestService,
  ) {}

  /**
   * Shows the request tab for an endpoint.
   * @param content - The endpoint and where requests go.
   */
  public show(content: RequestTabContent): void {
    const key = `${content.kind}:${content.operation.id}`;
    const existing = this.panels.get(key);
    if (existing) {
      existing.panel.reveal();
      return;
    }

    const { method, path } = content.operation;
    const panel = window.createWebviewPanel(
      REQUEST_VIEW_TYPE,
      `${method.toUpperCase()} ${displayPath(path)}`,
      ViewColumn.Active,
      { ...webviewOptions(this.extensionUri), enableFindWidget: true },
    );
    panel.iconPath = Uri.joinPath(this.extensionUri, "resources", "logo.svg");
    panel.webview.html = renderWebviewHtml(
      panel.webview,
      this.extensionUri,
      "request",
      "SuperOffice WebAPI Request",
    );

    const open: OpenPanel = { panel, content, outcome: undefined, fullBody: "", disposed: false };
    const messageListener = panel.webview.onDidReceiveMessage(
      (message: RequestToExtensionMessage) => this.handleMessage(open, message),
    );
    panel.onDidDispose(() => {
      open.disposed = true;
      messageListener.dispose();
      this.panels.delete(key);
    });
    this.panels.set(key, open);
  }

  /**
   * Closes every request tab, for example when the user signs out or switches tenant,
   * so no tab sends requests to, or shows data from, a session that is no longer current.
   */
  public closeAll(): void {
    [...this.panels.values()].forEach((open) => open.panel.dispose());
    this.panels.clear();
  }

  public dispose(): void {
    this.closeAll();
  }

  private async handleMessage(open: OpenPanel, message: RequestToExtensionMessage): Promise<void> {
    switch (message.type) {
      case "ready":
        this.post(open, { type: "show", content: open.content });
        this.post(open, { type: "outcome", outcome: open.outcome });
        return;
      case "send":
        await this.send(open, message.input);
        return;
      case "openResponseInEditor":
        await this.openInEditor(open);
        return;
      case "copy":
        await env.clipboard.writeText(message.text);
        window.setStatusBarMessage("Copied to the clipboard.", 2000);
        return;
    }
  }

  private async send(open: OpenPanel, input: RequestInput): Promise<void> {
    if (open.outcome?.kind === "sending") {
      return;
    }
    const { operation, webApiUri, mutating } = open.content;
    const built = buildRequest(operation, input, webApiUri);
    if (!built.ok) {
      const { method, path } = operation;
      this.setOutcome(open, {
        kind: "error",
        method: method.toUpperCase(),
        url: path,
        message: built.errors.join(" "),
      });
      return;
    }
    const { request } = built;
    if (mutating && !(await confirmSend(request))) {
      return;
    }

    const target = { method: request.method, url: request.url };
    this.setOutcome(open, { kind: "sending", ...target });
    let sent: SentRequest;
    try {
      sent = await this.requestService.send((sessionUri) => {
        // The user confirmed this tenant's URL; never send it to another one.
        if (sessionUri !== webApiUri) {
          throw new Error("The signed-in tenant has changed. Open the endpoint again.");
        }
        return request;
      });
    } catch (error) {
      this.setOutcome(open, {
        kind: "error",
        ...target,
        message: requestErrorMessage(error, request.url),
      });
      return;
    }
    open.fullBody = sent.fullBody;
    this.setOutcome(open, { kind: "response", ...target, response: sent.response });
  }

  private async openInEditor(open: OpenPanel): Promise<void> {
    if (open.outcome?.kind !== "response") {
      return;
    }
    const body = displayBody(open.fullBody, open.outcome.response.contentType, false);
    const document = await workspace.openTextDocument({
      content: body.kind === "json" ? body.pretty : open.fullBody,
      language: body.kind === "json" ? "json" : "plaintext",
    });
    await window.showTextDocument(document, { preview: false });
  }

  private setOutcome(open: OpenPanel, outcome: RequestOutcome): void {
    open.outcome = outcome;
    this.post(open, { type: "outcome", outcome });
  }

  private post(open: OpenPanel, message: ExtensionToRequestMessage): void {
    if (!open.disposed) {
      void open.panel.webview.postMessage(message);
    }
  }
}

/**
 * Asks before sending a request that may change data, since the tenant may be production.
 * @param request - The request.
 * @returns `true` when the user chose to send it.
 */
async function confirmSend(request: HttpRequest): Promise<boolean> {
  const host = new URL(request.url).host;
  const choice = await window.showWarningMessage(
    `Send ${request.method} to ${host}?`,
    {
      modal: true,
      detail: `${request.method} ${request.url}\n\nThis request may change data in the signed-in tenant.`,
    },
    "Send",
  );
  return choice === "Send";
}
