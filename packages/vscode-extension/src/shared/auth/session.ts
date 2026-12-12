import { isRecord, numberField, oneOf, parseJson, stringField } from "../unknownValue";
import { computeExpiresAt } from "./sessionExpiry";

const CONTEXT_CLAIM = "http://schemes.superoffice.net/identity/ctx";
const WEBAPI_URL_CLAIM = "http://schemes.superoffice.net/identity/webapi_url";

/** The parts of the signed-in session a request needs. */
export interface ApiSession {
  readonly webApiUri: string;
  readonly accessToken: string;
}

/** The fields the extension uses from SuperOffice's OAuth token response. */
export interface Token {
  readonly access_token: string;
  readonly id_token: string;
  readonly refresh_token?: string;
  /** Lifetime of the access token in seconds; see `computeExpiresAt` for missing values. */
  readonly expires_in?: number;
}

/** The claims the extension uses from the ID token. */
export interface IdTokenClaims {
  /** The tenant, for example `Cust12345`. */
  readonly contextIdentifier: string;
  readonly webApiUri: string;
}

/**
 * A signed-in SuperOffice user. It has the shape of `vscode.AuthenticationSession`, so the
 * authentication provider can return it, without this module importing `vscode`.
 */
export interface SuperOfficeAuthenticationSession {
  readonly id: string;
  readonly accessToken: string;
  readonly account: { readonly id: string; readonly label: string };
  readonly scopes: readonly string[];
  readonly contextIdentifier: string;
  readonly refreshToken?: string;
  readonly webApiUri: string;
  /** When the access token expires, in milliseconds since the epoch. */
  readonly expiresAt?: number;
}

/** The SuperOffice environments a user can sign in to. */
export const SUPEROFFICE_ENVIRONMENTS = ["sod", "online"] as const;

/** A SuperOffice environment: `sod` for development, `online` for production. */
export type SuperOfficeEnvironment = (typeof SUPEROFFICE_ENVIRONMENTS)[number];

/** Checks that a value is one of the SuperOffice environments. */
export const isSuperOfficeEnvironment = oneOf(SUPEROFFICE_ENVIRONMENTS);

/** The workspace's `.superoffice/.suo` file: which tenant the workspace belongs to. */
export interface SuoFile {
  readonly contextIdentifier: string;
  /** The environment the tenant is in; missing in files written before it was saved. */
  readonly environment?: SuperOfficeEnvironment;
}

/**
 * Checks the token endpoint's JSON response.
 * @param value - The parsed response body.
 * @returns The token.
 * @throws Error when the access token or ID token is missing.
 */
export function parseToken(value: unknown): Token {
  const accessToken = stringField(value, "access_token");
  const idToken = stringField(value, "id_token");
  if (accessToken === undefined || idToken === undefined) {
    throw new Error("The token response has no access token or ID token.");
  }
  return {
    access_token: accessToken,
    id_token: idToken,
    refresh_token: stringField(value, "refresh_token"),
    expires_in: numberField(value, "expires_in"),
  };
}

/**
 * Reads the tenant and WebAPI address from an ID token (a JWT). The signature is not checked:
 * the token comes straight from SuperOffice's token endpoint over HTTPS.
 * @param idToken - The ID token.
 * @returns The claims.
 * @throws Error when the token cannot be read or lacks the claims.
 */
export function parseIdTokenClaims(idToken: string): IdTokenClaims {
  const payload = idToken.split(".")[1];
  const json = payload === undefined ? undefined : decodeBase64Url(payload);
  const claims = json === undefined ? undefined : parseJson(json);
  const contextIdentifier = stringField(claims, CONTEXT_CLAIM);
  const webApiUri = stringField(claims, WEBAPI_URL_CLAIM);
  if (contextIdentifier === undefined || webApiUri === undefined) {
    throw new Error("The ID token has no tenant or WebAPI address.");
  }
  return { contextIdentifier, webApiUri };
}

/**
 * Builds the session for a completed sign-in.
 * @param claims - The tenant and WebAPI address from the ID token.
 * @param token - The token response.
 * @param id - A new, unique session ID.
 * @param nowMs - The current time, in milliseconds since the epoch.
 * @returns The session; the account is named after the tenant.
 */
export function newSession(
  claims: IdTokenClaims,
  token: Token,
  id: string,
  nowMs: number,
): SuperOfficeAuthenticationSession {
  return {
    id,
    contextIdentifier: claims.contextIdentifier,
    accessToken: token.access_token,
    refreshToken: token.refresh_token,
    webApiUri: claims.webApiUri,
    expiresAt: computeExpiresAt(nowMs, token.expires_in),
    account: { label: claims.contextIdentifier, id: claims.contextIdentifier },
    scopes: [],
  };
}

/** The sessions read from VS Code's secret storage. */
export interface StoredSessions {
  readonly sessions: SuperOfficeAuthenticationSession[];
  /** What could not be read and was left out, as a sentence for the log; `undefined` when nothing. */
  readonly problem: string | undefined;
}

/**
 * Reads the sessions kept in VS Code's secret storage.
 * @param text - The stored JSON, or `undefined` when nothing is stored.
 * @returns The valid sessions, and what was left out. Invalid entries are dropped, so a corrupt
 * store means signed out.
 */
export function parseStoredSessions(text: string | undefined): StoredSessions {
  if (text === undefined) {
    return { sessions: [], problem: undefined };
  }
  const value = parseJson(text);
  if (!Array.isArray(value)) {
    return {
      sessions: [],
      problem: "The stored SuperOffice sessions are not a list; none were read.",
    };
  }
  const sessions = value.flatMap((entry: unknown) => {
    const session = toSession(entry);
    return session ? [session] : [];
  });
  const dropped = value.length - sessions.length;
  return {
    sessions,
    problem:
      dropped === 0 ? undefined : `${dropped} stored SuperOffice session(s) could not be read.`,
  };
}

/**
 * Reads the workspace's `.suo` file.
 * @param text - The file content.
 * @returns The file, or `undefined` when it has no tenant. An environment other than `sod` or
 * `online` is left out.
 */
export function parseSuoFile(text: string): SuoFile | undefined {
  const value = parseJson(text);
  const contextIdentifier = stringField(value, "contextIdentifier");
  if (contextIdentifier === undefined) {
    return undefined;
  }
  // An unknown environment counts as none, so sign-in asks for it again.
  const environment = isRecord(value) ? value.environment : undefined;
  return isSuperOfficeEnvironment(environment)
    ? { contextIdentifier, environment }
    : { contextIdentifier };
}

function toSession(value: unknown): SuperOfficeAuthenticationSession | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const id = stringField(value, "id");
  const accessToken = stringField(value, "accessToken");
  const contextIdentifier = stringField(value, "contextIdentifier");
  const webApiUri = stringField(value, "webApiUri");
  const accountId = stringField(value.account, "id");
  const accountLabel = stringField(value.account, "label");
  if (
    id === undefined ||
    accessToken === undefined ||
    contextIdentifier === undefined ||
    webApiUri === undefined ||
    accountId === undefined ||
    accountLabel === undefined
  ) {
    return undefined;
  }
  return {
    id,
    accessToken,
    account: { id: accountId, label: accountLabel },
    scopes: [],
    contextIdentifier,
    refreshToken: stringField(value, "refreshToken"),
    webApiUri,
    expiresAt: numberField(value, "expiresAt"),
  };
}

function decodeBase64Url(text: string): string | undefined {
  const base64 = text.replace(/-/g, "+").replace(/_/g, "/");
  try {
    const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
    return new TextDecoder().decode(Uint8Array.from(binary, (char) => char.charCodeAt(0)));
  } catch {
    // Not base64: the caller reports the token as unreadable.
    return undefined;
  }
}
