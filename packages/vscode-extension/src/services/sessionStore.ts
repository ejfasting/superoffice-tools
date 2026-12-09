import type { SecretStorage } from "vscode";
import { parseStoredSessions } from "../shared/auth/session";
import type { SuperOfficeAuthenticationSession } from "../shared/auth/session";
import type { Logger } from "../shared/logger";

/** Keeps the SuperOffice sessions in VS Code's secret storage. */
export interface ISessionStore {
  /**
   * Finds the stored session for a tenant.
   * @param contextIdentifier - The tenant, for example `Cust12345`.
   * @returns The session, or `undefined` when none is stored for the tenant.
   * @throws Error when secret storage cannot be read.
   */
  find(contextIdentifier: string): Promise<SuperOfficeAuthenticationSession | undefined>;

  /**
   * Stores a session in place of every stored session.
   * @param session - The new session.
   * @returns Resolves once the session is stored.
   * @throws Error when secret storage cannot be written.
   */
  replaceAll(session: SuperOfficeAuthenticationSession): Promise<void>;

  /**
   * Removes a session.
   * @param sessionId - The session's ID.
   * @returns The removed session, or `undefined` when it was not stored.
   * @throws Error when secret storage cannot be read or written.
   */
  remove(sessionId: string): Promise<SuperOfficeAuthenticationSession | undefined>;
}

/** Keeps the SuperOffice sessions as a JSON list under one secret storage key. */
export class SessionStore implements ISessionStore {
  constructor(
    private readonly secrets: SecretStorage,
    private readonly key: string,
    private readonly log: Logger,
  ) {}

  public async find(
    contextIdentifier: string,
  ): Promise<SuperOfficeAuthenticationSession | undefined> {
    const sessions = await this.readAll();
    return sessions.find((session) => session.contextIdentifier === contextIdentifier);
  }

  public async replaceAll(session: SuperOfficeAuthenticationSession): Promise<void> {
    await this.secrets.store(this.key, JSON.stringify([session]));
  }

  public async remove(sessionId: string): Promise<SuperOfficeAuthenticationSession | undefined> {
    const sessions = await this.readAll();
    const removed = sessions.find((session) => session.id === sessionId);
    // Writing back also drops entries that could not be read, so a corrupt store heals itself.
    await this.secrets.store(
      this.key,
      JSON.stringify(sessions.filter((session) => session.id !== sessionId)),
    );
    return removed;
  }

  private async readAll(): Promise<SuperOfficeAuthenticationSession[]> {
    const stored = parseStoredSessions(await this.secrets.get(this.key));
    if (stored.problem) {
      this.log.warn(stored.problem);
    }
    return stored.sessions;
  }
}
