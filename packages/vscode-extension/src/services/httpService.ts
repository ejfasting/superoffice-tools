import { Domain, WebApi } from "@superoffice/webapi";
import type { CRMScriptEntity } from "@superoffice/webapi";
import { Create_CRMScriptEntity_From } from "@superoffice/webapi/Converters.js";
import { WebApiBase, WebApiPatchOp } from "@superoffice/webapi/WebApiBase.js";
import type { WebApiPatchOperation } from "@superoffice/webapi/WebApiBase.js";
import type { ExtraTable, ScriptFolder, ScriptInfo } from "../shared/explorer/explorerData";
import { groupExtraTables, toScriptInfos } from "../shared/superoffice/archiveMappers";
import { fetchAllPages } from "../shared/superoffice/paging";
import { toScriptFolders } from "../shared/superoffice/scriptFolders";
import type { ScriptFieldChanges } from "../shared/scriptDetails/scriptForm";
import type { ScriptFileType } from "../shared/explorer/scriptFilePath";
import { sourceFieldOf } from "../shared/superoffice/scriptSource";
import type { ScriptSourceField } from "../shared/superoffice/scriptSource";
import { validationBodyOf } from "../shared/superoffice/scriptValidation";
import type { ApiSession } from "../shared/auth/session";
import { NotSignedInError, runWithSession, TenantChangedError } from "../shared/auth/sessionGuard";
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
   * @param expectedTenant - When given, the tenant the request is meant for: if the signed-in
   * session belongs to another when the request is made, nothing is sent.
   * @returns The script entity.
   * @throws TenantChangedError when the session's tenant is not `expectedTenant`.
   */
  getScriptEntity(scriptId: number, expectedTenant?: string): Promise<CRMScriptEntity>;

  /**
   * Gets a new script entity with the server's default values, for creating a script.
   * @returns The default entity, not yet saved.
   */
  createDefaultScriptEntity(): Promise<CRMScriptEntity>;

  /**
   * Saves a whole script entity. Used to create a script; an existing script is changed with
   * {@link IHttpService.patchScriptEntity}, which leaves the fields it does not name untouched.
   * @param entity - The entity to save.
   * @returns The saved entity, with its new ID.
   */
  saveScriptEntity(entity: CRMScriptEntity): Promise<CRMScriptEntity>;

  /**
   * Changes only the given fields of a script; the others, such as the source code, keep their
   * values on the server.
   * @param scriptId - The script's primary key.
   * @param changes - The fields to change, with their new values.
   * @returns The script entity after the change.
   */
  patchScriptEntity(scriptId: number, changes: ScriptFieldChanges): Promise<CRMScriptEntity>;

  /**
   * Replaces a script's code, in `source` for CRMScript or `sourceCode` for TypeScript, and leaves
   * the other fields. Invalid TypeScript is not an error here: SuperOffice may answer it with an
   * error status, so the returned entity's `validationResult` must be checked instead.
   * @param scriptId - The script's primary key.
   * @param scriptType - The script type, which decides the field.
   * @param source - The new code.
   * @param expectedTenant - The tenant the code is meant for: if the signed-in session belongs to
   * another when the request is made, nothing is sent.
   * @returns The script entity after the save, with its validation result.
   * @throws TenantChangedError when the session's tenant is not `expectedTenant`.
   */
  patchScriptSource(
    scriptId: number,
    scriptType: ScriptFileType,
    source: string,
    expectedTenant: string,
  ): Promise<CRMScriptEntity>;

  /**
   * Fetches every extra table field from the `dynamic` archive, page by page, grouped by table.
   * @returns All extra tables with their fields.
   */
  getExtraTables(): Promise<ExtraTable[]>;
}

/** The signed-in session, with its tenant, as the HTTP service needs it. */
export interface TenantSession extends ApiSession {
  /** The tenant, for example `Cust12345`. */
  readonly contextIdentifier: string;
}

/** The library clients made for one session. */
interface SessionClients {
  readonly session: TenantSession;
  readonly api: WebApi;
  readonly scripts: CRMScriptRestApi;
}

/**
 * Calls the SuperOffice WebAPI for the signed-in user. When the session has expired or the server
 * rejects the token, the user is signed out and the call fails with a `SessionExpiredError`.
 */
export class HttpService implements IHttpService {
  /**
   * The clients for the session they were made for; made again when the session changes.
   * `@superoffice/webapi` keeps the token in static options that every `new WebApi()` replaces,
   * so the extension must only ever have one `WebApi` client: this one.
   */
  private client: SessionClients | undefined;

  /**
   * @param sessionGuard - Checks expiry and signs the user out.
   * @param currentSession - Gives the signed-in session, or `undefined` when signed out.
   */
  constructor(
    private readonly sessionGuard: SessionGuard,
    private readonly currentSession: () => TenantSession | undefined,
  ) {}

  public async fetchAllScripts(): Promise<ScriptInfo[]> {
    const rows = await fetchAllPages(
      (page, pageSize) =>
        this.request(({ api }) =>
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
    const folders = await this.request(({ api }) =>
      api.getListAgent().getAllInDomainAsync(Domain.Scripts, true),
    );
    return toScriptFolders(folders);
  }

  public async getScriptEntity(
    scriptId: number,
    expectedTenant?: string,
  ): Promise<CRMScriptEntity> {
    return this.request(
      ({ api }) => api.getCRMScriptAgent().getCRMScriptEntityAsync(scriptId),
      expectedTenant,
    );
  }

  public async createDefaultScriptEntity(): Promise<CRMScriptEntity> {
    return this.request(({ api }) => api.getCRMScriptAgent().createDefaultCRMScriptEntityAsync());
  }

  public async saveScriptEntity(entity: CRMScriptEntity): Promise<CRMScriptEntity> {
    return this.request(({ api }) => api.getCRMScriptAgent().saveCRMScriptEntityAsync(entity));
  }

  public async patchScriptEntity(
    scriptId: number,
    changes: ScriptFieldChanges,
  ): Promise<CRMScriptEntity> {
    return this.request(({ scripts }) => scripts.patchByIdAsync(scriptId, changes));
  }

  public async patchScriptSource(
    scriptId: number,
    scriptType: ScriptFileType,
    source: string,
    expectedTenant: string,
  ): Promise<CRMScriptEntity> {
    return this.request(
      ({ scripts }) => scripts.patchSourceAsync(scriptId, sourceFieldOf(scriptType), source),
      expectedTenant,
    );
  }

  public async getExtraTables(): Promise<ExtraTable[]> {
    const rows = await fetchAllPages(
      (page, pageSize) =>
        this.request(({ api }) =>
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

  private request<T>(
    call: (clients: SessionClients) => Promise<T>,
    expectedTenant?: string,
  ): Promise<T> {
    return runWithSession(this.sessionGuard, () => call(this.clients(expectedTenant)));
  }

  private clients(expectedTenant?: string): SessionClients {
    const session = this.currentSession();
    if (!session) {
      this.client = undefined;
      throw new NotSignedInError();
    }
    // Checked when the request is made, after `runWithSession`'s await, so a tenant switch
    // since the caller's own check cannot send the request to the other tenant.
    if (expectedTenant !== undefined && session.contextIdentifier !== expectedTenant) {
      throw new TenantChangedError();
    }
    if (this.client?.session !== session) {
      const api = new WebApi(session.webApiUri);
      api.authenticateWithToken(session.accessToken);
      // Made after the token is set: it copies the library's shared options, token included.
      this.client = { session, api, scripts: new CRMScriptRestApi(session.webApiUri) };
    }
    return this.client;
  }
}

/**
 * `PATCH /api/v1/CRMScript/{id}`, which `@superoffice/webapi` does not offer yet. Written like the
 * library's own REST clients (`ContactRestApi`); replace it with the library's once it has one.
 * It takes the token and other settings from the library's shared options when it is made, so it
 * must be made again whenever a new `WebApi` client is.
 */
class CRMScriptRestApi extends WebApiBase {
  /**
   * @param webApiUri - The tenant's WebAPI address.
   */
  constructor(webApiUri: string) {
    const options = WebApiBase.FigureOutOptions(webApiUri);
    options.basePath = "v1/CRMScript/";
    super(options);
  }

  /**
   * Replaces the given fields of a script, with JSON Patch operations, and leaves the others.
   * @param scriptId - The script's primary key.
   * @param changes - The fields to change; fields that are `undefined` are left out.
   * @returns The script entity after the change.
   */
  public async patchByIdAsync(
    scriptId: number,
    changes: ScriptFieldChanges | Partial<Record<ScriptSourceField, string>>,
  ): Promise<CRMScriptEntity> {
    const operations: WebApiPatchOperation[] = Object.entries(changes)
      .filter(([, value]) => value !== undefined)
      .map(([field, value]) => ({ op: WebApiPatchOp.replace, path: `/${field}`, value }));
    const config = WebApiBase.GetAxiosRequestConfig(undefined, this._options);
    const response = await this._axios.patch<unknown>(String(scriptId), operations, config);
    return Create_CRMScriptEntity_From(response.data);
  }

  /**
   * Replaces a script's code. An error response that carries the script with its validation result
   * (invalid TypeScript) is read as the answer, whatever its status.
   * @param scriptId - The script's primary key.
   * @param field - The field that holds the code for the script's type.
   * @param source - The new code.
   * @returns The script entity after the save, with its validation result.
   */
  public async patchSourceAsync(
    scriptId: number,
    field: ScriptSourceField,
    source: string,
  ): Promise<CRMScriptEntity> {
    try {
      return await this.patchByIdAsync(scriptId, { [field]: source });
    } catch (error) {
      const body = validationBodyOf(error);
      if (body === undefined) {
        throw error;
      }
      return Create_CRMScriptEntity_From(body);
    }
  }
}
