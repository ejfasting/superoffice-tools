import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vite-plus/test";
import { signInState } from "../src/shared/auth/signInCallback";

// The OAuth callback page served from GitHub Pages; `index.html` on main is its copy.
const page = readFileSync(join(__dirname, "../../../index.html"), "utf8");
const script = /<script>([\s\S]*?)<\/script>/.exec(page)?.[1] ?? "";

/**
 * Runs the callback page's script for a redirect from SuperOffice.
 * @param query - The query string SuperOffice redirects to the page with.
 * @returns The link the page sends the browser to.
 */
function redirectFor(query: Record<string, string>): URL {
  const location = { search: `?${new URLSearchParams(query).toString()}`, href: "" };
  runInNewContext(script, { window: { location }, URL, URLSearchParams, atob });
  return new URL(location.href);
}

describe("callback page", () => {
  it("sends the code to the editor named in the state", () => {
    const state = signInState("n1", "vscode-insiders://ejfasting.superoffice-tools/");
    const target = redirectFor({ code: "a+b", state });
    expect(`${target.protocol}//${target.host}`).toBe(
      "vscode-insiders://ejfasting.superoffice-tools",
    );
    expect(target.searchParams.get("code")).toBe("a+b");
    expect(target.searchParams.get("state")).toBe(state);
  });

  it("sends the code to vscode.dev, keeping the callback's own query", () => {
    const state = signInState(
      "n1",
      "https://vscode.dev/callback?vscode-reqid=1&vscode-scheme=vscode",
    );
    const target = redirectFor({ code: "c", state });
    expect(target.host).toBe("vscode.dev");
    expect(target.searchParams.get("vscode-reqid")).toBe("1");
    expect(target.searchParams.get("code")).toBe("c");
  });

  it("sends a state that is not a link to stable VS Code, as older versions expect", () => {
    expect(redirectFor({ code: "c", state: "1234-uuid" }).toString()).toBe(
      "vscode://ejfasting.superoffice-tools/?state=1234-uuid&code=c",
    );
  });

  it("never sends the code to a link outside the allow-list", () => {
    const refused = [
      "https://evil.example/",
      "https://vscode.dev.evil.example/",
      "https://vscode.dev:8443/",
      "http://vscode.dev/",
      "vscode://other.extension/",
      "vscode://user@ejfasting.superoffice-tools/",
      "evil://ejfasting.superoffice-tools/",
      "javascript:alert(1)//ejfasting.superoffice-tools",
    ];
    for (const callback of refused) {
      const target = redirectFor({ code: "c", state: signInState("n1", callback) });
      expect(`${target.protocol}//${target.host}`, callback).toBe(
        "vscode://ejfasting.superoffice-tools",
      );
    }
  });
});
