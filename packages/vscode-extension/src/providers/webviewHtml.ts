import type { WebviewKind } from "../shared/messages";

/** Folder, relative to the extension root, that holds the built webview assets. */
export const WEBVIEW_ASSET_DIR = ["dist", "webview"] as const;

/** Inputs for {@link buildWebviewHtml}. URIs must already be converted with `webview.asWebviewUri`. */
export interface WebviewHtmlOptions {
  readonly kind: WebviewKind;
  /** Fixed text such as "SuperOffice Explorer"; it is not escaped. */
  readonly title: string;
  /** `webview.cspSource`. */
  readonly cspSource: string;
  readonly nonce: string;
  readonly scriptUri: string;
  readonly styleUris: readonly string[];
}

/**
 * Builds the HTML page that loads the React app into a webview.
 * The Content Security Policy only allows our own files and the one script tag carrying the nonce.
 * Nothing is escaped: every value is our own (asset URIs, nonce, fixed title), never data from SuperOffice.
 * @param options - Asset URIs, CSP source, nonce and which view to render.
 * @returns The HTML document.
 */
export function buildWebviewHtml(options: WebviewHtmlOptions): string {
  const { cspSource, nonce } = options;
  const csp = [
    "default-src 'none'",
    `style-src ${cspSource}`,
    `font-src ${cspSource}`,
    `img-src ${cspSource} data:`,
    `script-src 'nonce-${nonce}'`,
  ].join("; ");
  const styles = options.styleUris
    .map((uri) => `<link rel="stylesheet" href="${uri}" />`)
    .join("\n    ");

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta http-equiv="Content-Security-Policy" content="${csp}" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${options.title}</title>
    ${styles}
  </head>
  <body>
    <div id="root" data-view="${options.kind}"></div>
    <script nonce="${nonce}" src="${options.scriptUri}"></script>
  </body>
</html>`;
}
