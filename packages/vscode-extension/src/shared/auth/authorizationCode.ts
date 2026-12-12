/** A link that belongs to another sign-in, or to none: the sign-in keeps waiting. */
export interface RedirectIgnored {
  readonly kind: "ignored";
}

/** The redirect for this sign-in, with the code to exchange for a token. */
export interface RedirectWithCode {
  readonly kind: "code";
  readonly code: string;
}

/** The redirect for this sign-in, without a code: the sign-in failed. */
export interface RedirectFailed {
  readonly kind: "failed";
  readonly message: string;
}

/** What a link sent to the extension means for one pending sign-in. */
export type SignInRedirect = RedirectIgnored | RedirectWithCode | RedirectFailed;

/** What the authorize page needs to start one sign-in (PKCE). */
export interface AuthorizeRequest {
  /** The SuperOffice environment, `sod` or `online`. */
  readonly environment: string;
  readonly clientId: string;
  readonly redirectUri: string;
  readonly state: string;
  /** The SHA-256 challenge of the PKCE code verifier, base64url-encoded. */
  readonly codeChallenge: string;
  /** The tenant's context identifier, such as `Cust12345`, when the workspace is linked to one. */
  readonly tenant?: string;
}

/** What the token endpoint needs to exchange an authorization code (PKCE). */
export interface CodeExchange {
  readonly clientId: string;
  readonly code: string;
  readonly redirectUri: string;
  readonly codeVerifier: string;
}

/**
 * Reads a link sent to the extension during a sign-in. Only a link with this sign-in's `state`
 * concerns it; any other link, such as one for another sign-in or a stale browser tab, is ignored
 * so it cannot abort the sign-in.
 * @param query - The link's query string, without `?`.
 * @param expectedState - The `state` this sign-in sent to the authorize endpoint.
 * @returns Whether to ignore the link, exchange its code, or fail the sign-in.
 */
export function readSignInRedirect(query: string, expectedState: string): SignInRedirect {
  const params = new URLSearchParams(query);
  if (params.get("state") !== expectedState) {
    return { kind: "ignored" };
  }
  const code = params.get("code");
  if (!code) {
    return {
      kind: "failed",
      message: "SuperOffice returned no authorization code. Try signing in again.",
    };
  }
  return { kind: "code", code };
}

/**
 * Builds the URL of the SuperOffice authorize page for one sign-in. With a tenant, SuperOffice
 * skips its tenant picker and signs in to that tenant.
 * @param request - The environment, the client and the PKCE values, and the tenant if known.
 * @returns The authorize page's URL.
 */
export function authorizeUrl(request: AuthorizeRequest): string {
  const searchParams = new URLSearchParams([
    ["response_type", "code"],
    ["client_id", request.clientId],
    ["redirect_uri", request.redirectUri],
    ["state", request.state],
    ["scope", "openid"],
    ["code_challenge_method", "S256"],
    ["code_challenge", request.codeChallenge],
  ]);
  if (request.tenant) {
    searchParams.append("acr_values", `tenant:${request.tenant}`);
  }
  return `https://${request.environment}.superoffice.com/login/common/oauth/authorize?${searchParams.toString()}`;
}

/**
 * Builds the form-encoded body of the token request, so a code with `+`, `&` or `=` arrives
 * intact.
 * @param exchange - The code and the PKCE values.
 * @returns The `application/x-www-form-urlencoded` body.
 */
export function tokenRequestBody(exchange: CodeExchange): string {
  return new URLSearchParams([
    ["client_id", exchange.clientId],
    ["code", exchange.code],
    ["grant_type", "authorization_code"],
    ["redirect_uri", exchange.redirectUri],
    ["code_verifier", exchange.codeVerifier],
  ]).toString();
}
