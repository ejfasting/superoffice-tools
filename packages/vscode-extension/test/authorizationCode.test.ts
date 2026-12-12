import { describe, expect, it } from "vite-plus/test";
import {
  authorizeUrl,
  readSignInRedirect,
  tokenRequestBody,
} from "../src/shared/auth/authorizationCode";

describe("readSignInRedirect", () => {
  it("returns the code of a redirect for this sign-in", () => {
    expect(readSignInRedirect("state=s1&code=a%2Bb%26c", "s1")).toEqual({
      kind: "code",
      code: "a+b&c",
    });
  });

  it("ignores links without this sign-in's state", () => {
    expect(readSignInRedirect("", "s1")).toEqual({ kind: "ignored" });
    expect(readSignInRedirect("code=abc", "s1")).toEqual({ kind: "ignored" });
    expect(readSignInRedirect("state=s2&code=abc", "s1")).toEqual({ kind: "ignored" });
  });

  it("fails a redirect for this sign-in that has no code", () => {
    expect(readSignInRedirect("state=s1", "s1")).toMatchObject({ kind: "failed" });
  });
});

describe("authorizeUrl", () => {
  const request = {
    environment: "sod",
    clientId: "client",
    redirectUri: "https://example.com/cb/",
    state: "s1",
    codeChallenge: "challenge",
  };

  it("opens the environment's authorize page with the PKCE values", () => {
    const url = new URL(authorizeUrl(request));
    expect(url.origin + url.pathname).toBe(
      "https://sod.superoffice.com/login/common/oauth/authorize",
    );
    expect(url.searchParams.get("client_id")).toBe("client");
    expect(url.searchParams.get("redirect_uri")).toBe("https://example.com/cb/");
    expect(url.searchParams.get("state")).toBe("s1");
    expect(url.searchParams.get("code_challenge")).toBe("challenge");
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
  });

  it("names the tenant so SuperOffice skips its tenant picker", () => {
    const url = new URL(authorizeUrl({ ...request, tenant: "Cust12345" }));
    expect(url.searchParams.get("acr_values")).toBe("tenant:Cust12345");
  });

  it("leaves the tenant out when the workspace has none", () => {
    expect(new URL(authorizeUrl(request)).searchParams.has("acr_values")).toBe(false);
  });
});

describe("tokenRequestBody", () => {
  it("encodes every value so the code survives the round trip", () => {
    const body = tokenRequestBody({
      clientId: "client",
      code: "a+b&c=d",
      redirectUri: "https://example.com/cb/?x=1",
      codeVerifier: "verifier",
    });
    const params = new URLSearchParams(body);
    expect(params.get("code")).toBe("a+b&c=d");
    expect(params.get("redirect_uri")).toBe("https://example.com/cb/?x=1");
    expect(params.get("grant_type")).toBe("authorization_code");
    expect(params.get("client_id")).toBe("client");
    expect(params.get("code_verifier")).toBe("verifier");
  });
});
