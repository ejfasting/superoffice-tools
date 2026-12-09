import type { SessionGuard } from "../../src/shared/auth/sessionGuard";

/** A session guard that records what it was asked to do. Signed in as `session-a` by default. */
export class FakeGuard implements SessionGuard {
  expired = false;
  sessionId: string | undefined = "session-a";
  expiryChecks = 0;
  readonly rejectedSessionIds: string[] = [];

  async signOutIfExpired(): Promise<boolean> {
    this.expiryChecks++;
    return this.expired;
  }

  currentSessionId(): string | undefined {
    return this.sessionId;
  }

  async signOutRejectedSession(sessionId: string): Promise<void> {
    this.rejectedSessionIds.push(sessionId);
  }
}
