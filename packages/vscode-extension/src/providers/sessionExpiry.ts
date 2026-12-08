/** Access token lifetime to assume when the token response has no usable `expires_in`. */
export const DEFAULT_TOKEN_LIFETIME_SECONDS = 3600;

/**
 * How long before the real expiry a session is already treated as expired,
 * so a request started just before expiry does not reach the server with a dead token.
 */
export const EXPIRY_MARGIN_MS = 60 * 1000;

/** The largest delay `setTimeout` accepts. Longer delays fire at once. */
const MAX_TIMER_DELAY_MS = 2 ** 31 - 1;

/**
 * Computes when an access token expires.
 * @param nowMs - The current time, in milliseconds since the epoch.
 * @param expiresInSeconds - The token response's `expires_in`. Missing, non-numeric or non-positive
 * values fall back to {@link DEFAULT_TOKEN_LIFETIME_SECONDS}.
 * @returns The expiry time, in milliseconds since the epoch.
 */
export function computeExpiresAt(nowMs: number, expiresInSeconds: unknown): number {
  const seconds =
    typeof expiresInSeconds === "number" &&
    Number.isFinite(expiresInSeconds) &&
    expiresInSeconds > 0
      ? expiresInSeconds
      : DEFAULT_TOKEN_LIFETIME_SECONDS;
  return nowMs + seconds * 1000;
}

/**
 * Tells whether a session must be treated as expired.
 * @param expiresAt - The session's expiry time in milliseconds since the epoch; anything that is
 * not a finite number counts as expired.
 * @param nowMs - The current time, in milliseconds since the epoch.
 * @param marginMs - How early to treat the session as expired.
 * @returns `true` when the session is expired or will expire within the margin.
 */
export function isExpired(
  expiresAt: unknown,
  nowMs: number,
  marginMs: number = EXPIRY_MARGIN_MS,
): boolean {
  if (typeof expiresAt !== "number" || !Number.isFinite(expiresAt)) {
    return true;
  }
  return expiresAt - marginMs <= nowMs;
}

/**
 * Computes how long to wait before signing an expiring session out.
 * @param expiresAt - The session's expiry time, in milliseconds since the epoch.
 * @param nowMs - The current time, in milliseconds since the epoch.
 * @param marginMs - How early to treat the session as expired.
 * @returns The delay in milliseconds, between 0 and the largest delay `setTimeout` accepts.
 */
export function expiryTimerDelay(
  expiresAt: number,
  nowMs: number,
  marginMs: number = EXPIRY_MARGIN_MS,
): number {
  const delay = expiresAt - marginMs - nowMs;
  return Math.min(Math.max(delay, 0), MAX_TIMER_DELAY_MS);
}
