/** Shown when a request fails because the SuperOffice session has ended. */
export const SESSION_EXPIRED_MESSAGE = "Your SuperOffice session has expired. Sign in again.";

/** Shown when a request is made while nobody is signed in. */
export const NOT_SIGNED_IN_MESSAGE = "You are not signed in to SuperOffice. Sign in to continue.";

/**
 * Thrown when a request needs a signed-in user and there is none, for example because the session
 * was signed out while a batch of requests was running.
 */
export class NotSignedInError extends Error {
  constructor(message: string = NOT_SIGNED_IN_MESSAGE) {
    super(message);
    this.name = "NotSignedInError";
  }
}

/** Thrown in place of an HTTP 401 error or an expired session, after the user has been signed out. */
export class SessionExpiredError extends NotSignedInError {
  constructor() {
    super(SESSION_EXPIRED_MESSAGE);
    this.name = "SessionExpiredError";
  }
}

/**
 * Thrown by `HttpService` instead of sending a request meant for one tenant when the signed-in
 * session belongs to another, for example after a tenant switch during an upload. Declared here,
 * with the other session errors, rather than in `httpService.ts`: that file loads
 * `@superoffice/webapi`, which unit tests cannot, and the upload tests need this class.
 */
export class TenantChangedError extends Error {
  constructor() {
    super("You switched to another tenant during the upload, so nothing was sent. Upload again.");
    this.name = "TenantChangedError";
  }
}

/** What the HTTP layer needs from the authentication provider. */
export interface SessionGuard {
  /**
   * Signs the user out if the current session has expired.
   * @returns `true` when an expired session was signed out; `false` when the session is valid or
   * nobody is signed in.
   */
  signOutIfExpired(): Promise<boolean>;
  /**
   * Identifies the current session.
   * @returns The current session's ID, or `undefined` when nobody is signed in.
   */
  currentSessionId(): string | undefined;
  /**
   * Signs a session out because the server rejected its access token. Does nothing if that
   * session is no longer the current one, so a late 401 cannot sign out a newer session.
   * @param sessionId - The session the rejected request was made with.
   */
  signOutRejectedSession(sessionId: string): Promise<void>;
}

/**
 * Tells whether an error is an HTTP 401 Unauthorized response, as thrown by the axios-based
 * `@superoffice/webapi` client (`error.response.status`) or by anything with a `status` field.
 * @param error - The caught error.
 * @returns `true` for a 401 response.
 */
export function isUnauthorizedError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }
  if ("status" in error && error.status === 401) {
    return true;
  }
  if (!("response" in error)) {
    return false;
  }
  const response = error.response;
  return typeof response === "object" && response !== null && "status" in response
    ? response.status === 401
    : false;
}

/**
 * Runs a SuperOffice request on behalf of a signed-in user. If the session has expired, or the
 * server answers 401, the user is signed out and a {@link SessionExpiredError} is thrown, so
 * callers can show one clear message instead of a raw HTTP error. If nobody is signed in, a
 * {@link NotSignedInError} is thrown and the request is not sent.
 * @param guard - Checks expiry and signs the user out.
 * @param request - The request to run.
 * @returns The request's result.
 */
export async function runWithSession<T>(
  guard: SessionGuard,
  request: () => Promise<T>,
): Promise<T> {
  if (await guard.signOutIfExpired()) {
    throw new SessionExpiredError();
  }
  const sessionId = guard.currentSessionId();
  if (sessionId === undefined) {
    throw new NotSignedInError();
  }
  try {
    return await request();
  } catch (error) {
    if (!isUnauthorizedError(error)) {
      throw error;
    }
    await guard.signOutRejectedSession(sessionId);
    throw new SessionExpiredError();
  }
}
