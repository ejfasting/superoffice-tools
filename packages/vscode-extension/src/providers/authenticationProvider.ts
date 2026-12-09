import {
  authentication,
  AuthenticationProvider,
  AuthenticationProviderAuthenticationSessionsChangeEvent,
  commands,
  Disposable,
  Event,
  EventEmitter,
  ExtensionContext,
  window,
  workspace,
} from "vscode";
import { v4 as uuid } from "uuid";
import type { IFileSystemService } from "../services/fileSystemService";
import { SignInCancelledError } from "../shared/auth/signInCancelled";
import type { IAuthenticationService } from "../services/authenticationService";
import { SESSION_EXPIRED_MESSAGE, SessionGuard } from "../shared/auth/sessionGuard";
import { computeExpiresAt, expiryTimerDelay, isExpired } from "../shared/auth/sessionExpiry";
import { parseIdTokenClaims, parseStoredSessions } from "../shared/auth/session";
import { errorMessage } from "../shared/errors";
import type { Logger } from "../shared/logger";
import type {
  IdTokenClaims,
  SuoFile,
  SuperOfficeAuthenticationSession,
  Token,
} from "../shared/auth/session";

/**
 * VS Code authentication provider for SuperOffice. Keeps one session per tenant in secret storage;
 * the workspace's `.suo` file says which tenant the workspace belongs to.
 */
export class SuperOfficeAuthenticationProvider
  implements AuthenticationProvider, SessionGuard, Disposable
{
  private currentSession: SuperOfficeAuthenticationSession | undefined;
  /** Signs the current session out when its access token expires. */
  private expiryTimer: ReturnType<typeof setTimeout> | undefined;
  /** The sign-out in progress after an expired or rejected token, shared by concurrent callers. */
  private pendingSignOut: Promise<void> | undefined;
  private _disposable: Disposable;
  private _onDidChangeSessions =
    new EventEmitter<AuthenticationProviderAuthenticationSessionsChangeEvent>();

  constructor(
    private context: ExtensionContext,
    private fileSystemService: IFileSystemService,
    private authenticationService: IAuthenticationService,
    private packagePublisher: string,
    private log: Logger,
  ) {
    this._disposable = Disposable.from(
      authentication.registerAuthenticationProvider(
        this.packagePublisher.toLowerCase(),
        this.packagePublisher,
        this,
        {
          supportsMultipleAccounts: false,
        },
      ),
    );
  }

  get onDidChangeSessions(): Event<AuthenticationProviderAuthenticationSessionsChangeEvent> {
    return this._onDidChangeSessions.event;
  }

  /**
   * Check if the session is expired based on the expiresAt property
   * @param session the authentication session to check
   * @returns true if the session is expired, false otherwise
   */
  private isSessionExpired(session: SuperOfficeAuthenticationSession): boolean {
    return isExpired(session.expiresAt, Date.now());
  }

  /**
   * The secret storage key that holds the stored sessions.
   * @returns The key.
   */
  private get sessionsKey(): string {
    return `${this.packagePublisher.toLowerCase()}.sessions`;
  }

  /**
   * Find a session by its context identifier
   * @param sessions the list of sessions to search
   * @param contextIdentifier the context identifier to match
   * @returns the found session or undefined if not found
   */
  private findSessionByIdentifier(
    sessions: SuperOfficeAuthenticationSession[],
    contextIdentifier: string,
  ): SuperOfficeAuthenticationSession | undefined {
    return sessions.find((obj) => obj.contextIdentifier === contextIdentifier);
  }
  /**
   * Gives the signed-in session for this workspace's tenant, restoring it from secret storage
   * after a restart. Expired sessions are removed.
   * @param _scopes - Not used; SuperOffice sessions have no scopes.
   * @returns The session, or an empty list when signed out.
   */
  public async getSessions(
    _scopes?: readonly string[],
  ): Promise<SuperOfficeAuthenticationSession[]> {
    try {
      return await this.restoreSession();
    } catch (error) {
      // Secret storage can fail, for example when the keyring on Linux is locked. Counting that as
      // signed out lets VS Code go on to createSession, so the user can still sign in fresh.
      this.log.warn(`Could not restore the SuperOffice session: ${errorMessage(error)}`);
      return [];
    }
  }

  /**
   * Gives the current session, or restores this workspace's session from secret storage.
   * @returns The session, or an empty list when there is none or it has expired.
   * @throws Error when secret storage cannot be read or written.
   */
  private async restoreSession(): Promise<SuperOfficeAuthenticationSession[]> {
    if (this.currentSession) {
      if (!this.isSessionExpired(this.currentSession)) {
        return [this.currentSession];
      }
      await this.removeSession(this.currentSession.id);
      return [];
    }

    const suoFile = await this.readSuoFileIfAny();
    if (!suoFile) return [];

    const sessions = await this.getAllSessions();
    const session = this.findSessionByIdentifier(sessions, suoFile.contextIdentifier);
    if (!session || this.isSessionExpired(session)) {
      if (session) await this.removeSession(session.id);
      return [];
    }

    await this.setSession(session);
    return [session];
  }

  /**
   * Signs in: asks for the environment, runs the OAuth flow and stores the new session.
   * @param _scopes - Not used; SuperOffice sessions have no scopes.
   * @returns The new session.
   * @throws SignInCancelledError when the user cancels, or Error when sign-in fails.
   */
  public async createSession(
    _scopes: readonly string[],
  ): Promise<SuperOfficeAuthenticationSession> {
    // The session is saved in the folder's `.suo` file, so check before the browser opens.
    if (!workspace.workspaceFolders?.length) {
      throw new Error("No folder is open. Open a folder, then sign in to SuperOffice.");
    }
    const environment = await this.selectEnvironment();
    const tokenInformation = await this.authenticationService.login(environment);
    const claims = parseIdTokenClaims(tokenInformation.id_token);
    const session = this.createSessionObject(claims, tokenInformation);

    await this.storeSessionData(session);
    await this.setSession(session);

    return session;
  }

  private async storeSessionData(session: SuperOfficeAuthenticationSession): Promise<void> {
    // Write the .suo file first: if it fails, the stored sessions are left as they were.
    await this.fileSystemService.writeSuoFile({ contextIdentifier: session.contextIdentifier });
    await this.context.secrets.store(this.sessionsKey, JSON.stringify([session]));
  }

  /**
   * Remove an existing session
   * @param sessionId
   */
  public async removeSession(sessionId: string): Promise<void> {
    const sessions = await this.getAllSessions();
    const [updatedSessions, removedSession] = this.removeSessionById(sessions, sessionId);

    await this.updateStoredSessions(updatedSessions);

    // Notify about the current session even if it was no longer stored, so listeners still clear
    // the explorer and close tabs.
    const current = this.currentSession?.id === sessionId ? this.currentSession : undefined;
    // Clear the session before notifying, so listeners see that the user is signed out.
    this.currentSession = undefined;
    this.clearExpiryTimer();
    this.fireSessionChangeEvent(removedSession ?? current);
    await this.updateContextKey(false);
  }

  /**
   * Signs the user out if the current session has expired.
   * @returns `true` when an expired session was signed out; `false` when the session is valid or
   * nobody is signed in.
   */
  public async signOutIfExpired(): Promise<boolean> {
    const session = this.currentSession;
    if (!session || !this.isSessionExpired(session)) {
      return false;
    }
    await this.signOut(session);
    return true;
  }

  /**
   * Identifies the current session, so a failed request can be tied to the session it used.
   * @returns The current session's ID, or `undefined` when nobody is signed in.
   */
  public currentSessionId(): string | undefined {
    return this.currentSession?.id;
  }

  /**
   * Signs a session out because the server rejected its access token (HTTP 401). Does nothing if
   * that session is no longer current, so a late 401 cannot sign out a newer session.
   * @param sessionId - The session the rejected request was made with.
   * @returns Resolves once the user is signed out.
   */
  public async signOutRejectedSession(sessionId: string): Promise<void> {
    if (this.currentSession?.id === sessionId) {
      await this.signOut(this.currentSession);
    }
  }

  private signOut(session: SuperOfficeAuthenticationSession): Promise<void> {
    // Several requests can fail at once; they share one sign-out, and the message shows once.
    if (this.pendingSignOut) {
      return this.pendingSignOut;
    }
    if (this.currentSession !== session) {
      return Promise.resolve();
    }
    this.pendingSignOut = this.removeSession(session.id)
      .then(() => {
        void window.showInformationMessage(SESSION_EXPIRED_MESSAGE);
      })
      .finally(() => {
        this.pendingSignOut = undefined;
      });
    return this.pendingSignOut;
  }

  private scheduleExpiry(session: SuperOfficeAuthenticationSession): void {
    this.clearExpiryTimer();
    if (typeof session.expiresAt !== "number") {
      return;
    }
    this.expiryTimer = setTimeout(
      () => {
        this.expiryTimer = undefined;
        void this.signOutIfExpired().then((signedOut) => {
          // The timer may fire slightly early; check again later if the session is still valid.
          if (!signedOut && this.currentSession === session) {
            this.scheduleExpiry(session);
          }
        });
      },
      expiryTimerDelay(session.expiresAt, Date.now()),
    );
  }

  private clearExpiryTimer(): void {
    if (this.expiryTimer !== undefined) {
      clearTimeout(this.expiryTimer);
      this.expiryTimer = undefined;
    }
  }

  private async getAllSessions(): Promise<SuperOfficeAuthenticationSession[]> {
    const stored = parseStoredSessions(await this.context.secrets.get(this.sessionsKey));
    if (stored.problem) this.log.warn(stored.problem);
    return stored.sessions;
  }

  private removeSessionById(
    sessions: SuperOfficeAuthenticationSession[],
    sessionId: string,
  ): [SuperOfficeAuthenticationSession[], SuperOfficeAuthenticationSession | undefined] {
    const sessionIdx = sessions.findIndex((s) => s.id === sessionId);
    const removedSession = sessionIdx !== -1 ? sessions.splice(sessionIdx, 1)[0] : undefined;
    return [sessions, removedSession];
  }

  private async updateStoredSessions(sessions: SuperOfficeAuthenticationSession[]): Promise<void> {
    await this.context.secrets.store(this.sessionsKey, JSON.stringify(sessions));
  }

  /**
   * Set the current session and fire the onDidChangeSessions event
   * @param session the session to set as current
   */
  public async setSession(session: SuperOfficeAuthenticationSession): Promise<void> {
    this.currentSession = session;
    this.scheduleExpiry(session);
    this._onDidChangeSessions.fire({ added: [session], removed: [], changed: [] });
    await this.updateContextKey(true);
  }

  /**
   * Update the context key to control the visibility of UI elements based on authentication state
   * @param isAuthenticated whether the user is authenticated
   */
  private async updateContextKey(isAuthenticated: boolean): Promise<void> {
    await commands.executeCommand("setContext", "superoffice.isAuthenticated", isAuthenticated);
  }

  private fireSessionChangeEvent(removedSession?: SuperOfficeAuthenticationSession): void {
    if (removedSession) {
      this._onDidChangeSessions.fire({ added: [], removed: [removedSession], changed: [] });
    }
  }

  /**
   * Prompt the user to select an environment
   * @returns the selected environment
   */
  private async selectEnvironment(): Promise<string> {
    const environment = await window.showQuickPick(["sod", "online"], {
      placeHolder: "Select an environment",
      canPickMany: false,
    });

    if (!environment) {
      throw new SignInCancelledError();
    }

    return environment;
  }

  private createSessionObject(
    claims: IdTokenClaims,
    tokenInformation: Token,
  ): SuperOfficeAuthenticationSession {
    return {
      id: uuid(),
      contextIdentifier: claims.contextIdentifier,
      accessToken: tokenInformation.access_token,
      refreshToken: tokenInformation.refresh_token,
      webApiUri: claims.webApiUri,
      expiresAt: computeExpiresAt(Date.now(), tokenInformation.expires_in),
      account: { label: claims.contextIdentifier, id: claims.contextIdentifier },
      scopes: [],
    };
  }

  /**
   * Reads the `.suo` file. Without an open workspace there is no tenant to restore, so that
   * counts as signed out rather than as an error.
   * @returns The `.suo` file, or `undefined` when there is none or no workspace is open.
   */
  private async readSuoFileIfAny(): Promise<SuoFile | undefined> {
    if (!workspace.workspaceFolders?.length) {
      return undefined;
    }
    return this.fileSystemService.readSuoFile();
  }

  /**
   * Gives the signed-in session without checking expiry.
   * @returns The session, or `undefined` when signed out.
   */
  public getCurrentSession(): SuperOfficeAuthenticationSession | undefined {
    return this.currentSession;
  }

  /**
   * Dispose the registered services
   */
  public dispose(): void {
    this.clearExpiryTimer();
    this._disposable.dispose();
  }
}
