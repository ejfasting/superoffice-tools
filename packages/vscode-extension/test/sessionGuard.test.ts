import { describe, expect, it } from "vite-plus/test";
import {
  isUnauthorizedError,
  runWithSession,
  SessionExpiredError,
  SessionGuard,
} from "../src/services/sessionGuard";

/** Records what the HTTP layer asked of the authentication provider. */
class FakeGuard implements SessionGuard {
  expired = false;
  expiryChecks = 0;
  rejectedSignOuts = 0;

  async signOutIfExpired(): Promise<boolean> {
    this.expiryChecks++;
    return this.expired;
  }

  async signOutRejectedSession(): Promise<void> {
    this.rejectedSignOuts++;
  }
}

function axiosError(status: number): Error {
  return Object.assign(new Error(`Request failed with status code ${status}`), {
    response: { status },
  });
}

describe("isUnauthorizedError", () => {
  it("detects an axios-style 401", () => {
    expect(isUnauthorizedError(axiosError(401))).toBe(true);
  });

  it("detects a top-level status of 401", () => {
    expect(isUnauthorizedError({ status: 401 })).toBe(true);
  });

  it.each([
    axiosError(403),
    axiosError(500),
    { status: 404 },
    { response: null },
    { response: {} },
  ])("ignores other errors: %o", (error) => {
    expect(isUnauthorizedError(error)).toBe(false);
  });

  it.each([undefined, null, "401", 401, new Error("401")])("ignores %o", (error) => {
    expect(isUnauthorizedError(error)).toBe(false);
  });
});

describe("runWithSession", () => {
  it("returns the result when the session is valid", async () => {
    const guard = new FakeGuard();
    await expect(runWithSession(guard, async () => 42)).resolves.toBe(42);
    expect(guard.expiryChecks).toBe(1);
    expect(guard.rejectedSignOuts).toBe(0);
  });

  it("does not send the request when the session has expired", async () => {
    const guard = new FakeGuard();
    guard.expired = true;
    let called = false;
    await expect(
      runWithSession(guard, async () => {
        called = true;
      }),
    ).rejects.toBeInstanceOf(SessionExpiredError);
    expect(called).toBe(false);
  });

  it("signs out and throws SessionExpiredError on a 401", async () => {
    const guard = new FakeGuard();
    await expect(
      runWithSession(guard, async () => {
        throw axiosError(401);
      }),
    ).rejects.toBeInstanceOf(SessionExpiredError);
    expect(guard.rejectedSignOuts).toBe(1);
  });

  it("passes other errors through without signing out", async () => {
    const guard = new FakeGuard();
    const error = axiosError(500);
    await expect(
      runWithSession(guard, async () => {
        throw error;
      }),
    ).rejects.toBe(error);
    expect(guard.rejectedSignOuts).toBe(0);
  });
});
