import {
  authentication,
  AuthenticationProvider,
  AuthenticationProviderAuthenticationSessionsChangeEvent,
  commands,
  Disposable,
  Event,
  EventEmitter,
  window,
  workspace,
} from "vscode";
import { v4 as uuid } from "uuid";
import type { IFileSystemService } from "../services/fileSystemService";
import { SignInCancelledError } from "../shared/auth/signInCancelled";
import type { IAuthenticationService } from "../services/authenticationService";
import { SESSION_EXPIRED_MESSAGE, SessionGuard } from "../shared/auth/sessionGuard";
import { showSessionExpired } from "../contributes/commands";
import { expiryTimerDelay, isExpired } from "../shared/auth/sessionExpiry";
import {
  isSuperOfficeEnvironment,
  newSession,
  parseIdTokenClaims,
  SUPEROFFICE_ENVIRONMENTS,
  type SuoFile,
  type SuperOfficeAuthenticationSession,
  type SuperOfficeEnvironment,
} from "../shared/auth/session";
import type { ISessionStore } from "../services/sessionStore";
import { errorMessage } from "../shared/errors";
import type { Logger } from "../shared/logger";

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
    private sessionStore: ISessionStore,
    private fileSystemService: IFileSystemService,
    private authenticationService: IAuthenticationService,
    private packagePublisher: string,
    private log: Logger,
  ) {
    this._disposable = authentication.registerAuthenticationProvider(
      this.packagePublisher.toLowerCase(),
      this.packagePublisher,
      this,
      { supportsMultipleAccounts: false },
    );
  }

  get onDidChangeSessions(): Event<AuthenticationProviderAuthenticationSessionsChangeEvent> {
    return this._onDidChangeSessions.event;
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
      if (!isSessionExpired(this.currentSession)) {
        return [this.currentSession];
      }
      await this.removeSession(this.currentSession.id);
      return [];
    }

    const suoFile = await this.readSuoFileIfAny();
    if (!suoFile) return [];

    const session = await this.sessionStore.find(suoFile.contextIdentifier);
    if (!session || isSessionExpired(session)) {
      if (session) await this.removeSession(session.id);
      return [];
    }

    await this.setSession(session);
    return [session];
  }

  /**
   * Signs in: runs the OAuth flow, with the tenant and environment from the folder's `.suo` file
   * when it names them (asking for the environment otherwise), and stores the new session.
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
    const suoFile = await this.fileSystemService.readSuoFile();
    const environment = suoFile?.environment ?? (await this.selectEnvironment());
    const token = await this.authenticationService.login(environment, suoFile?.contextIdentifier);
    const claims = parseIdTokenClaims(token.id_token);
    const session = newSession(claims, token, uuid(), Date.now());
    // Write the .suo file first: if it fails, the stored sessions are left as they were.
    await this.fileSystemService.writeSuoFile({
      contextIdentifier: claims.contextIdentifier,
      environment,
    });
    await this.sessionStore.replaceAll(session);
    await this.setSession(session);
    return session;
  }

  /**
   * Remove an existing session
   * @param sessionId
   */
  public async removeSession(sessionId: string): Promise<void> {
    const removedSession = await this.sessionStore.remove(sessionId);

    // Notify about the current session even if it was no longer stored, so listeners still clear
    // the explorer and close tabs.
    const current = this.currentSession?.id === sessionId ? this.currentSession : undefined;
    // Clear the session before notifying, so listeners see that the user is signed out.
    this.currentSession = undefined;
    this.clearExpiryTimer();
    const removed = removedSession ?? current;
    if (removed) {
      this._onDidChangeSessions.fire({ added: [], removed: [removed], changed: [] });
    }
    await this.updateContextKey(false);
  }

  /**
   * Signs the user out if the current session has expired.
   * @returns `true` when an expired session was signed out; `false` when the session is valid or
   * nobody is signed in.
   */
  public async signOutIfExpired(): Promise<boolean> {
    const session = this.currentSession;
    if (!session || !isSessionExpired(session)) {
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
      .then(() => showSessionExpired(SESSION_EXPIRED_MESSAGE))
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

  /**
   * Asks the user for the environment, for a folder whose `.suo` file does not name it.
   * @returns The selected environment.
   */
  private async selectEnvironment(): Promise<SuperOfficeEnvironment> {
    const environment = await window.showQuickPick([...SUPEROFFICE_ENVIRONMENTS], {
      placeHolder: "Select an environment",
    });
    if (!isSuperOfficeEnvironment(environment)) throw new SignInCancelledError();
    return environment;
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

function isSessionExpired(session: SuperOfficeAuthenticationSession): boolean {
  return isExpired(session.expiresAt, Date.now());
}
