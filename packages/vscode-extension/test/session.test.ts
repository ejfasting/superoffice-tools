import { describe, expect, it } from "vite-plus/test";
import {
  newSession,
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

describe("newSession", () => {
  it("builds a session for the tenant that expires after the token's lifetime", () => {
    const session = newSession(
      { contextIdentifier: "Cust1", webApiUri: "https://sod.superoffice.com/Cust1/api/" },
      { access_token: "token", id_token: "id", refresh_token: "refresh", expires_in: 60 },
      "session-a",
      1000,
    );
    expect(session).toEqual({
      ...STORED,
      refreshToken: "refresh",
      expiresAt: 61_000,
    });
  });
});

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
  it("keeps valid sessions and reports how many entries it dropped", () => {
    const text = JSON.stringify([STORED, { id: "broken" }, "text"]);
    expect(parseStoredSessions(text)).toEqual({
      sessions: [{ ...STORED, refreshToken: undefined }],
      problem: "2 stored SuperOffice session(s) could not be read.",
    });
  });

  it("reports nothing when nothing is stored or every entry is valid", () => {
    expect(parseStoredSessions(undefined)).toEqual({ sessions: [], problem: undefined });
    expect(parseStoredSessions(JSON.stringify([STORED])).problem).toBeUndefined();
  });

  it.each(["not json", "{}"])("treats %s as no sessions and reports it", (text) => {
    const stored = parseStoredSessions(text);
    expect(stored.sessions).toEqual([]);
    expect(stored.problem).toMatch(/not a list/);
  });
});

describe("parseSuoFile", () => {
  it("reads the context identifier, or gives undefined for anything else", () => {
    expect(parseSuoFile('{"contextIdentifier":"Cust1"}')).toEqual({ contextIdentifier: "Cust1" });
    expect(parseSuoFile("{}")).toBeUndefined();
    expect(parseSuoFile("not json")).toBeUndefined();
  });

  it("reads the environment the tenant is in", () => {
    expect(parseSuoFile('{"contextIdentifier":"Cust1","environment":"online"}')).toEqual({
      contextIdentifier: "Cust1",
      environment: "online",
    });
  });

  it("leaves out an environment it does not know, so sign-in asks for it", () => {
    expect(parseSuoFile('{"contextIdentifier":"Cust1","environment":"staging"}')).toEqual({
      contextIdentifier: "Cust1",
    });
  });
});
