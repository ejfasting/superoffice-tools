/** Shown when a request fails because the SuperOffice session has ended. */
export const SESSION_EXPIRED_MESSAGE = "Your SuperOffice session has expired. Sign in again.";

/** Thrown in place of an HTTP 401 error, after the user has been signed out. */
export class SessionExpiredError extends Error {
  constructor() {
    super(SESSION_EXPIRED_MESSAGE);
    this.name = "SessionExpiredError";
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
  /** Signs the user out because the server rejected the access token. */
  signOutRejectedSession(): Promise<void>;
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
 * callers can show one clear message instead of a raw HTTP error.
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
  try {
    return await request();
  } catch (error) {
    if (!isUnauthorizedError(error)) {
      throw error;
    }
    await guard.signOutRejectedSession();
    throw new SessionExpiredError();
  }
}
