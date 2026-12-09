import { describe, expect, it } from "vite-plus/test";
import {
  parseIdTokenClaims,
  parseStoredSessions,
  parseSuoFile,
  parseToken,
} from "../src/shared/auth/session";

function idToken(claims: Record<string, unknown>): string {
  const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
  return `header.${payload}.signature`;
}

const STORED = {
  id: "session-a",
  accessToken: "token",
  account: { id: "Cust1", label: "Cust1" },
  scopes: [],
  contextIdentifier: "Cust1",
  webApiUri: "https://sod.superoffice.com/Cust1/api/",
  expiresAt: 1000,
};

describe("parseToken", () => {
  it("keeps the fields the extension uses", () => {
    expect(
      parseToken({ access_token: "a", id_token: "i", expires_in: 3600, token_type: "Bearer" }),
    ).toEqual({ access_token: "a", id_token: "i", refresh_token: undefined, expires_in: 3600 });
  });

  it("rejects a response without an access token", () => {
    expect(() => parseToken({ id_token: "i" })).toThrow(/no access token/);
  });
});

describe("parseIdTokenClaims", () => {
  it("reads the tenant and WebAPI address, including non-ASCII text", () => {
    const token = idToken({
      "http://schemes.superoffice.net/identity/ctx": "Cust1",
      "http://schemes.superoffice.net/identity/webapi_url": "https://host/Cust1/api/",
      name: "Åse",
    });
    expect(parseIdTokenClaims(token)).toEqual({
      contextIdentifier: "Cust1",
      webApiUri: "https://host/Cust1/api/",
    });
  });

  it.each(["not-a-jwt", "header.!!!.signature", idToken({ sub: "x" })])(
    "rejects a token without the claims: %s",
    (token) => {
      expect(() => parseIdTokenClaims(token)).toThrow(/no tenant/);
    },
  );
});

describe("parseStoredSessions", () => {
  it("keeps valid sessions and drops invalid entries", () => {
    const text = JSON.stringify([STORED, { id: "broken" }, "text"]);
    expect(parseStoredSessions(text)).toEqual([{ ...STORED, refreshToken: undefined }]);
  });

  it.each([undefined, "not json", "{}"])("treats %s as no sessions", (text) => {
    expect(parseStoredSessions(text)).toEqual([]);
  });
});

describe("parseSuoFile", () => {
  it("reads the context identifier, or gives undefined for anything else", () => {
    expect(parseSuoFile('{"contextIdentifier":"Cust1"}')).toEqual({ contextIdentifier: "Cust1" });
    expect(parseSuoFile("{}")).toBeUndefined();
    expect(parseSuoFile("not json")).toBeUndefined();
  });
});
