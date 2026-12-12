import { describe, expect, it } from "vite-plus/test";
import { readSignInRedirect } from "../src/shared/auth/authorizationCode";
import { signInCallbackUri, signInState } from "../src/shared/auth/signInCallback";

describe("signInCallbackUri", () => {
  it("links back to this extension in the editor that starts the sign-in", () => {
    expect(signInCallbackUri("vscode-insiders")).toBe(
      "vscode-insiders://ejfasting.superoffice-tools/",
    );
  });
});

describe("signInState", () => {
  it("survives VS Code decoding the query before the URI handler reads it", () => {
    const state = signInState("n1", "https://vscode.dev/callback?vscode-reqid=1&x=%3F+%2B");
    const query = new URLSearchParams([
      ["state", state],
      ["code", "c"],
    ]).toString();
    expect(readSignInRedirect(decodeURIComponent(query), state)).toEqual({
      kind: "code",
      code: "c",
    });
  });

  it("differs for each nonce", () => {
    const callback = "vscode://ejfasting.superoffice-tools/";
    expect(signInState("n1", callback)).not.toBe(signInState("n2", callback));
  });
});
