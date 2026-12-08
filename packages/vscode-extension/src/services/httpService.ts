import type { CRMScriptEntity, WebApi } from "@superoffice/webapi";
import { webApi } from "../extension";
import type { ExtraTable, ScriptInfo } from "../shared/explorerData";
import { groupExtraTables, toScriptInfos } from "./archiveMappers";
import { fetchAllPages } from "./paging";
import { runWithSession, SessionGuard } from "./sessionGuard";

const SCRIPT_PAGE_SIZE = 200;
const EXTRA_TABLE_PAGE_SIZE = 500;

export interface IHttpService {
  fetchAllScripts(): Promise<ScriptInfo[]>;
  getScriptEntity(scriptId: number): Promise<CRMScriptEntity>;
  getExtraTables(): Promise<ExtraTable[]>;
}

/**
 * Calls the SuperOffice WebAPI for the signed-in user. When the session has expired or the server
 * rejects the token, the user is signed out and the call fails with a `SessionExpiredError`.
 */
export class HttpService implements IHttpService {
  constructor(private readonly sessionGuard: SessionGuard) {}

  /**
   * Fetches every script (ID, name, include ID and folder path) from the `crmscripts` archive, page by page.
   * @returns All scripts the current user can see.
   */
  public async fetchAllScripts(): Promise<ScriptInfo[]> {
    const rows = await fetchAllPages(
      (page, pageSize) =>
        this.request((api) =>
          api.getArchiveAgent().getArchiveListByColumns2Async({
            providerName: "crmscripts",
            columns: "PrimaryKey,ejscriptId,includeId,name,path",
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

  /**
   * Fetches the full script entity, including the source code.
   * @param scriptId - The script's primary key.
   * @returns The script entity.
   */
  public async getScriptEntity(scriptId: number): Promise<CRMScriptEntity> {
    return this.request((api) => api.getCRMScriptAgent().getCRMScriptEntityAsync(scriptId));
  }

  /**
   * Fetches every extra table field from the `dynamic` archive, page by page, grouped by table.
   * @returns All extra tables with their fields.
   */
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
    return runWithSession(this.sessionGuard, () => call(requireWebApi()));
  }
}

function requireWebApi(): WebApi {
  if (!webApi) {
    throw new Error("Not signed in to SuperOffice.");
  }
  return webApi;
}
