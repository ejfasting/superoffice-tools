import {
  authentication,
  AuthenticationProvider,
  AuthenticationProviderAuthenticationSessionsChangeEvent,
  commands,
  Disposable,
  EventEmitter,
  ExtensionContext,
  window,
} from "vscode";
import { IFileSystemService } from "../services/fileSystemService";
import { IAuthenticationService } from "../services/authenticationService";
import { v4 as uuid } from "uuid";
import { Token } from "../services/authenticationService.types";
import { SuperOfficeAuthenticationSession, UserClaims } from "./authenticationProvider.types";
import { SuoFile } from "../services/fileSystemService.types";
import { SessionGuard } from "../services/sessionGuard";
import { computeExpiresAt, expiryTimerDelay, isExpired } from "./sessionExpiry";

/** Shown when the user is signed out because the access token expired or was rejected. */
const SESSION_ENDED_MESSAGE = "Your SuperOffice session has expired. Sign in again to continue.";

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

  get onDidChangeSessions() {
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
   * Find a session by its context identifier
   * @returns the found session or null if not found
   */
  private async retrieveSessionData(): Promise<SuperOfficeAuthenticationSession[] | null> {
    const sessionData = await this.context.secrets.get(
      `${this.packagePublisher.toLowerCase()}.sessions`,
    );
    return sessionData ? JSON.parse(sessionData) : null;
  }

  /**
   * Read .suo-file from the local workspace to get the context identifier for the session
   * @returns the .suo-file or undefined if not found
   */
  private async retrieveSuoFile(): Promise<SuoFile | undefined> {
    return await this.fileSystemService.readSuoFile();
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
   * Get the existing sessions
   * @param scopes
   * @returns
   */
  public async getSessions(_scopes?: string[]): Promise<SuperOfficeAuthenticationSession[]> {
    try {
      if (this.currentSession) {
        if (!this.isSessionExpired(this.currentSession)) {
          return [this.currentSession];
        }
        await this.removeSession(this.currentSession.id);
        return [];
      }

      const suoFile = await this.retrieveSuoFile();
      if (!suoFile) return [];

      const sessions = await this.retrieveSessionData();
      if (!sessions) return [];

      const session = this.findSessionByIdentifier(sessions, suoFile.contextIdentifier);
      if (!session || this.isSessionExpired(session)) {
        if (session) await this.removeSession(session.id);
        return [];
      }

      await this.setSession(session);
      return [session];
    } catch (error) {
      console.error("Failed to retrieve or parse sessions:", error);
      return [];
    }
  }

  /**
   * Create a new auth session
   * @param scopes
   * @returns
   */
  public async createSession(_scopes: string[]): Promise<SuperOfficeAuthenticationSession> {
    const environment = await this.selectEnvironment();

    const tokenInformation = (await this.authenticationService.login(environment)) as Token;
    const userClaims = this.authenticationService.getClaimsFromToken(
      tokenInformation.id_token,
    ) as UserClaims;

    const session = this.createSessionObject(userClaims, tokenInformation);

    await this.storeSessionData(session);
    await this.setSession(session);

    return session;
  }

  private async storeSessionData(session: SuperOfficeAuthenticationSession): Promise<void> {
    await this.context.secrets.store(
      `${this.packagePublisher.toLowerCase()}.sessions`,
      JSON.stringify([session]),
    );
    await this.fileSystemService.writeSuoFile(
      JSON.stringify({ contextIdentifier: session.contextIdentifier }),
    );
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
        void window.showInformationMessage(SESSION_ENDED_MESSAGE);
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
    const allSessions = await this.context.secrets.get(
      `${this.packagePublisher.toLowerCase()}.sessions`,
    );
    return allSessions ? JSON.parse(allSessions) : [];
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
    await this.context.secrets.store(
      `${this.packagePublisher.toLowerCase()}.sessions`,
      JSON.stringify(sessions),
    );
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
      throw new Error("Environment selection was canceled by the user.");
    }

    return environment;
  }

  private createSessionObject(
    claims: UserClaims,
    tokenInformation: Token,
  ): SuperOfficeAuthenticationSession {
    return {
      id: uuid(),
      contextIdentifier: claims["http://schemes.superoffice.net/identity/ctx"],
      accessToken: tokenInformation.access_token!,
      refreshToken: tokenInformation.refresh_token,
      webApiUri: claims["http://schemes.superoffice.net/identity/webapi_url"],
      expiresAt: computeExpiresAt(Date.now(), tokenInformation.expires_in),
      claims: claims,
      account: {
        label: claims["http://schemes.superoffice.net/identity/ctx"],
        id: claims["http://schemes.superoffice.net/identity/ctx"],
      },
      scopes: [],
    };
  }

  public getCurrentSession(): SuperOfficeAuthenticationSession | undefined {
    return this.currentSession;
  }

  /**
   * Dispose the registered services
   */
  public async dispose() {
    this.clearExpiryTimer();
    this._disposable.dispose();
  }
}
