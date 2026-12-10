import { Domain, WebApi } from "@superoffice/webapi";
import type { CRMScriptEntity } from "@superoffice/webapi";
import type { ExtraTable, ScriptFolder, ScriptInfo } from "../shared/explorer/explorerData";
import { groupExtraTables, toScriptInfos } from "../shared/superoffice/archiveMappers";
import { fetchAllPages } from "../shared/superoffice/paging";
import { toScriptFolders } from "../shared/superoffice/scriptFolders";
import type { ApiSession } from "../shared/auth/session";
import { NotSignedInError, runWithSession } from "../shared/auth/sessionGuard";
import type { SessionGuard } from "../shared/auth/sessionGuard";

const SCRIPT_PAGE_SIZE = 200;
const EXTRA_TABLE_PAGE_SIZE = 500;

/** Calls the SuperOffice WebAPI for the signed-in user. */
export interface IHttpService {
  /**
   * Fetches every script (ID, name, include ID, folder ID and folder path) from the `crmscripts` archive, page by page.
   * @returns All scripts the current user can see.
   */
  fetchAllScripts(): Promise<ScriptInfo[]>;

  /**
   * Fetches every script folder from the `Scripts` hierarchy domain, including empty folders.
   * @returns All script folders, as a flat list.
   */
  getScriptFolders(): Promise<ScriptFolder[]>;

  /**
   * Fetches the full script entity, including the source code.
   * @param scriptId - The script's primary key.
   * @returns The script entity.
   */
  getScriptEntity(scriptId: number): Promise<CRMScriptEntity>;

  /**
   * Fetches every extra table field from the `dynamic` archive, page by page, grouped by table.
   * @returns All extra tables with their fields.
   */
  getExtraTables(): Promise<ExtraTable[]>;
}

/**
 * Calls the SuperOffice WebAPI for the signed-in user. When the session has expired or the server
 * rejects the token, the user is signed out and the call fails with a `SessionExpiredError`.
 */
export class HttpService implements IHttpService {
  /**
   * The client for the session it was made for; made again when the session changes.
   * `@superoffice/webapi` keeps the token in static options that every `new WebApi()` replaces,
   * so the extension must only ever have one client: this one.
   */
  private client: { readonly session: ApiSession; readonly api: WebApi } | undefined;

  /**
   * @param sessionGuard - Checks expiry and signs the user out.
   * @param currentSession - Gives the signed-in session, or `undefined` when signed out.
   */
  constructor(
    private readonly sessionGuard: SessionGuard,
    private readonly currentSession: () => ApiSession | undefined,
  ) {}

  public async fetchAllScripts(): Promise<ScriptInfo[]> {
    const rows = await fetchAllPages(
      (page, pageSize) =>
        this.request((api) =>
          api.getArchiveAgent().getArchiveListByColumns2Async({
            providerName: "crmscripts",
            columns: "PrimaryKey,ejscriptId,includeId,name,path,hierarchyId",
            entities: "ejscript",
            sortOrder: "",
            restrictions: "ejscriptid > 0",
            pageSize,
            page,
          }),
        ),
      SCRIPT_PAGE_SIZE,
    );
    return toScriptInfos(rows);
  }

  public async getScriptFolders(): Promise<ScriptFolder[]> {
    const folders = await this.request((api) =>
      api.getListAgent().getAllInDomainAsync(Domain.Scripts, true),
    );
    return toScriptFolders(folders);
  }

  public async getScriptEntity(scriptId: number): Promise<CRMScriptEntity> {
    return this.request((api) => api.getCRMScriptAgent().getCRMScriptEntityAsync(scriptId));
  }

  public async getExtraTables(): Promise<ExtraTable[]> {
    const rows = await fetchAllPages(
      (page, pageSize) =>
        this.request((api) =>
          api.getArchiveAgent().getArchiveListByColumns2Async({
            providerName: "dynamic",
            columns:
              "extra_tables.id,extra_tables.table_name,extra_tables.(extra_fields->extra_table).field_name,extra_tables.(extra_fields->extra_table).type,extra_tables.(extra_fields->extra_table).description",
            entities: "extra_tables",
            sortOrder: "",
            restrictions: "extra_tables.id > 0",
            pageSize,
            page,
          }),
        ),
      EXTRA_TABLE_PAGE_SIZE,
    );
    return groupExtraTables(rows);
  }

  private request<T>(call: (api: WebApi) => Promise<T>): Promise<T> {
    return runWithSession(this.sessionGuard, () => call(this.webApi()));
  }

  private webApi(): WebApi {
    const session = this.currentSession();
    if (!session) {
      this.client = undefined;
      throw new NotSignedInError();
    }
    if (this.client?.session !== session) {
      const api = new WebApi(session.webApiUri);
      api.authenticateWithToken(session.accessToken);
      this.client = { session, api };
    }
    return this.client.api;
  }
}
