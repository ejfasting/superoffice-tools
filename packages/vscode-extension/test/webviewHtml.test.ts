import { describe, expect, it } from "vite-plus/test";
import { buildWebviewHtml } from "../src/providers/webviewHtml";

describe("buildWebviewHtml", () => {
  const html = buildWebviewHtml({
    kind: "details",
    title: "<Script & co>",
    cspSource: "https://webview.test",
    nonce: "abc123",
    scriptUri: "https://webview.test/webview.js?a=1&b=2",
    styleUris: ["https://webview.test/codicon.css", "https://webview.test/webview.css"],
  });

  it("only allows our own assets and the nonced script", () => {
    expect(html).toContain(
      `content="default-src 'none'; style-src https://webview.test; font-src https://webview.test; img-src https://webview.test data:; script-src 'nonce-abc123'"`,
    );
    expect(html).toContain(
      '<script nonce="abc123" src="https://webview.test/webview.js?a=1&amp;b=2">',
    );
  });

  it("links every stylesheet and marks which view to render", () => {
    expect(html).toContain('<link rel="stylesheet" href="https://webview.test/codicon.css" />');
    expect(html).toContain('<link rel="stylesheet" href="https://webview.test/webview.css" />');
    expect(html).toContain('<div id="root" data-view="details"></div>');
  });

  it("escapes the title", () => {
    expect(html).toContain("<title>&lt;Script &amp; co&gt;</title>");
  });
});
