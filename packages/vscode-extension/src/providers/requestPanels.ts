import { Disposable, env, Uri, window, workspace } from "vscode";
import { requestErrorMessage } from "../services/apiRequestService";
import type { IApiRequestService, SentRequest } from "../services/apiRequestService";
import { displayPath } from "../shared/webapiTester/apiEndpoints";
import { buildRequest, hostOf } from "../shared/webapiTester/apiRequest";
import type { HttpRequest, RequestInput } from "../shared/webapiTester/apiRequest";
import type {
  ExtensionToRequestMessage,
  RequestOutcome,
  RequestTabContent,
  RequestToExtensionMessage,
} from "../shared/webviewProtocol/messages";
import { responseText } from "../shared/webapiTester/responseFormat";
import { WebviewTabs } from "./webviewTabs";
import type { OpenTab } from "./webviewTabs";

/** A request tab's state. */
interface RequestTabState {
  readonly content: RequestTabContent;
  /** The last request's outcome, re-sent whenever the webview reloads. */
  outcome: RequestOutcome | undefined;
  /** The last response's full body, for Copy and "Open in editor". */
  fullBody: string;
  /**
   * Set from the first `sendRequest` until its request finishes, including while the confirmation
   * dialog is open, so a second Send (for example Ctrl+Enter pressed twice) is ignored.
   */
  busy: boolean;
}

type RequestTab = OpenTab<RequestTabState, ExtensionToRequestMessage>;

/**
 * Opens WebAPI endpoints in request tabs, one tab per endpoint, and sends their requests.
 * Opening an endpoint that already has a tab brings that tab to the front.
 */
export class RequestPanels implements Disposable {
  private readonly tabs: WebviewTabs<
    RequestTabState,
    RequestToExtensionMessage,
    ExtensionToRequestMessage
  >;

  constructor(
    extensionUri: Uri,
    private readonly requestService: IApiRequestService,
  ) {
    this.tabs = new WebviewTabs(
      extensionUri,
      {
        viewType: "ejfasting.request",
        view: "request",
        documentTitle: "SuperOffice WebAPI Request",
      },
      (tab, message) => this.handleMessage(tab, message),
    );
  }

  /**
   * Shows the request tab for an endpoint.
   * @param content - The endpoint and where requests go.
   */
  public show(content: RequestTabContent): void {
    const key = `${content.kind}:${content.operation.id}`;
    const existing = this.tabs.get(key);
    if (existing) {
      existing.panel.reveal();
      return;
    }
    const { method, path } = content.operation;
    this.tabs.open(key, `${method.toUpperCase()} ${displayPath(path)}`, {
      content,
      outcome: undefined,
      fullBody: "",
      busy: false,
    });
  }

  /**
   * Closes every request tab, for example when the user signs out or switches tenant,
   * so no tab sends requests to, or shows data from, a session that is no longer current.
   */
  public closeAll(): void {
    this.tabs.closeAll();
  }

  public dispose(): void {
    this.tabs.dispose();
  }

  private async handleMessage(tab: RequestTab, message: RequestToExtensionMessage): Promise<void> {
    switch (message.type) {
      case "ready":
        tab.post({ type: "show", content: tab.state.content });
        tab.post({ type: "outcome", outcome: tab.state.outcome });
        return;
      case "sendRequest":
        await this.send(tab, message.input);
        return;
      case "openResponseInEditor":
        await openInEditor(tab.state);
        return;
      case "copyResponse":
        await copyResponse(tab.state);
        return;
    }
  }

  private async send(tab: RequestTab, input: RequestInput): Promise<void> {
    if (tab.state.busy) {
      return;
    }
    tab.state.busy = true;
    try {
      await this.checkAndSend(tab, input);
    } finally {
      tab.state.busy = false;
    }
  }

  private async checkAndSend(tab: RequestTab, input: RequestInput): Promise<void> {
    const { operation, webApiUri, mutating } = tab.state.content;
    const built = buildRequest(operation, input, webApiUri);
    if (!built.ok) {
      setOutcome(tab, {
        kind: "error",
        method: operation.method.toUpperCase(),
        url: operation.path,
        message: built.errors.join(" "),
      });
      return;
    }
    const { request } = built;
    if (mutating && !(await confirmSend(request))) {
      return;
    }

    const target = { method: request.method, url: request.url };
    setOutcome(tab, { kind: "sending", ...target });
    let sent: SentRequest;
    try {
      // The user confirmed this tenant's URL, so it is only sent while that tenant is signed in.
      sent = await this.requestService.send(request, webApiUri);
    } catch (error) {
      setOutcome(tab, {
        kind: "error",
        ...target,
        message: requestErrorMessage(error, request.url),
      });
      return;
    }
    tab.state.fullBody = sent.fullBody;
    setOutcome(tab, { kind: "response", ...target, response: sent.response });
  }
}

function setOutcome(tab: RequestTab, outcome: RequestOutcome): void {
  tab.state.outcome = outcome;
  tab.post({ type: "outcome", outcome });
}

async function openInEditor(state: RequestTabState): Promise<void> {
  if (state.outcome?.kind !== "response") {
    return;
  }
  const { text, language } = responseText(state.fullBody, state.outcome.response.contentType);
  const document = await workspace.openTextDocument({ content: text, language });
  await window.showTextDocument(document, { preview: false });
}

/**
 * Copies the full response body, not the part the tab shows, which may be cut.
 * @param state - The request tab whose response to copy.
 * @returns Resolves once the text is on the clipboard.
 */
async function copyResponse(state: RequestTabState): Promise<void> {
  if (state.outcome?.kind !== "response") {
    return;
  }
  const { text } = responseText(state.fullBody, state.outcome.response.contentType);
  await env.clipboard.writeText(text);
  window.setStatusBarMessage("Copied the response to the clipboard.", 2000);
}

/**
 * Asks before sending a request that may change data, since the tenant may be production.
 * @param request - The request.
 * @returns `true` when the user chose to send it.
 */
async function confirmSend(request: HttpRequest): Promise<boolean> {
  const choice = await window.showWarningMessage(
    `Send ${request.method} to ${hostOf(request.url)}?`,
    {
      modal: true,
      detail: `${request.method} ${request.url}\n\nThis request may change data in the signed-in tenant.`,
    },
    "Send",
  );
  return choice === "Send";
}
