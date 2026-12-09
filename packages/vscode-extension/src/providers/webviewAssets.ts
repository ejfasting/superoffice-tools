import { randomBytes } from "node:crypto";
import { Uri, Webview, WebviewOptions } from "vscode";
import type { WebviewKind } from "../shared/webviewProtocol/messages";
import { buildWebviewHtml, WEBVIEW_ASSET_DIR } from "../shared/webviewProtocol/webviewHtml";

/**
 * Webview options that allow scripts and only our built webview assets.
 * @param extensionUri - The extension's root URI.
 * @returns Options for a webview view or panel.
 */
export function webviewOptions(extensionUri: Uri): WebviewOptions {
  return {
    enableScripts: true,
    localResourceRoots: [Uri.joinPath(extensionUri, ...WEBVIEW_ASSET_DIR)],
  };
}

/**
 * Renders the HTML that loads the React app for the given view into a webview.
 * @param webview - The webview to render into.
 * @param extensionUri - The extension's root URI.
 * @param kind - Which React view to show.
 * @param title - The document title.
 * @returns The HTML document.
 */
export function renderWebviewHtml(
  webview: Webview,
  extensionUri: Uri,
  kind: WebviewKind,
  title: string,
): string {
  const asset = (file: string): string =>
    webview.asWebviewUri(Uri.joinPath(extensionUri, ...WEBVIEW_ASSET_DIR, file)).toString();

  return buildWebviewHtml({
    kind,
    title,
    cspSource: webview.cspSource,
    nonce: randomBytes(16).toString("base64"),
    scriptUri: asset("webview.js"),
    styleUris: [asset("codicon.css"), asset("webview.css")],
  });
}
