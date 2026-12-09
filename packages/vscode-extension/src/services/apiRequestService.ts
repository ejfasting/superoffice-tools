import { hostOf } from "../shared/webapiTester/apiRequest";
import type { HttpRequest } from "../shared/webapiTester/apiRequest";
import { errorMessage } from "../shared/errors";
import { MAX_DISPLAY_BYTES, truncateUtf8 } from "../shared/webapiTester/responseFormat";
import type { ApiResponse } from "../shared/webapiTester/responseFormat";
import { NotSignedInError, runWithSession } from "./sessionGuard";
import type { SessionGuard } from "./sessionGuard";

/** How long a request may take before it is abandoned. Some agents take 20 s or more. */
export const REQUEST_TIMEOUT_MS = 120_000;

/** The parts of the signed-in session a request needs. */
export interface ApiSession {
  readonly webApiUri: string;
  readonly accessToken: string;
}

/** A response, with the full body for "Open in editor" and the display version for the tab. */
export interface SentRequest {
  readonly response: ApiResponse;
  readonly fullBody: string;
}

/** The `fetch` function, so tests can replace it. */
export type FetchFunction = (url: string, init: RequestInit) => Promise<Response>;

/** Thrown when the signed-in tenant is not the one a request was built for. */
export class TenantChangedError extends Error {
  constructor() {
    super("The signed-in tenant has changed. Open the endpoint again.");
    this.name = "TenantChangedError";
  }
}

/** Thrown for a 401 response, so the session guard signs the user out as it does for other calls. */
class UnauthorizedResponseError extends Error {
  public readonly status = 401;

  constructor() {
    super("Unauthorized");
    this.name = "UnauthorizedResponseError";
  }
}

/** Sends requests from the WebAPI tester for the signed-in user. */
export interface IApiRequestService {
  /**
   * Sends a request with the session's access token, but only while the tenant it was built for
   * is signed in, so the token never goes to a URL the user did not see.
   * @param request - The request, built for `webApiUri`.
   * @param webApiUri - The WebAPI address the request was built for.
   * @returns The response, also for 4xx and 5xx statuses (except 401).
   * @throws NotSignedInError when signed out, SessionExpiredError when the session has expired or the
   * server answers 401, TenantChangedError when another tenant is signed in, or a TypeError when the
   * server cannot be reached.
   */
  send(request: HttpRequest, webApiUri: string): Promise<SentRequest>;
}

/**
 * Sends requests from the WebAPI tester for the signed-in user, adding the access token. Session
 * expiry and 401 responses go through the same {@link runWithSession} guard as every other call,
 * so the user is signed out once and a `SessionExpiredError` is thrown.
 * It does not import `vscode`.
 */
export class ApiRequestService implements IApiRequestService {
  /**
   * @param guard - Checks expiry and signs the user out.
   * @param currentSession - Gives the signed-in session, or `undefined` when signed out.
   * @param fetchFn - Sends the HTTP request.
   * @param now - Gives the current time in milliseconds, for timing.
   */
  constructor(
    private readonly guard: SessionGuard,
    private readonly currentSession: () => ApiSession | undefined,
    private readonly fetchFn: FetchFunction = (url, init) => fetch(url, init),
    private readonly now: () => number = () => performance.now(),
  ) {}

  public send(request: HttpRequest, webApiUri: string): Promise<SentRequest> {
    return runWithSession(this.guard, async () => {
      const session = this.currentSession();
      if (!session) {
        throw new NotSignedInError();
      }
      if (session.webApiUri !== webApiUri) {
        throw new TenantChangedError();
      }
      const started = this.now();
      const response = await this.fetchFn(request.url, {
        method: request.method,
        headers: { ...request.headers, Authorization: `Bearer ${session.accessToken}` },
        body: request.body,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      const fullBody = await response.text();
      const durationMs = this.now() - started;
      if (response.status === 401) {
        throw new UnauthorizedResponseError();
      }
      const display = truncateUtf8(fullBody, MAX_DISPLAY_BYTES);
      return {
        fullBody,
        response: {
          status: response.status,
          statusText: response.statusText,
          durationMs,
          sizeBytes: display.sizeBytes,
          headers: [...response.headers.entries()],
          contentType: response.headers.get("content-type") ?? "",
          body: display.text,
          truncated: display.truncated,
        },
      };
    });
  }
}

/**
 * Turns an error from {@link IApiRequestService.send} into a message for the request tab.
 * @param error - The caught error.
 * @param url - The URL that was requested.
 * @returns A message that says what went wrong.
 */
export function requestErrorMessage(error: unknown, url: string): string {
  if (error instanceof NotSignedInError) {
    return error.message;
  }
  if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
    return `The request timed out after ${REQUEST_TIMEOUT_MS / 1000} s.`;
  }
  // `fetch` rejects with a TypeError when the server cannot be reached; the reason is in `cause`.
  if (error instanceof TypeError) {
    const cause =
      "cause" in error && error.cause instanceof Error ? `: ${error.cause.message}` : "";
    return `Could not reach ${hostOf(url)} (${error.message}${cause}).`;
  }
  return errorMessage(error);
}
