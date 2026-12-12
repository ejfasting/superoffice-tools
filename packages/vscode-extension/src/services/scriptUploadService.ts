import type { CRMScriptEntity } from "@superoffice/webapi";
import type { ChangedScript, IChangeTracker } from "./changeTracker";
import type { IHttpService } from "./httpService";
import type { ITextFileService } from "./textFileService";
import { NotSignedInError } from "../shared/auth/sessionGuard";
import { errorSentence, httpStatusOf } from "../shared/errors";
import {
  CRMSCRIPT_FILE_EXTENSION,
  scriptTypeOfFile,
  TYPESCRIPT_FILE_EXTENSION,
} from "../shared/explorer/scriptFilePath";
import type { ScriptFileType } from "../shared/explorer/scriptFilePath";
import type { ScriptLink } from "../shared/explorer/scriptIndex";
import { uploadTargetOf } from "../shared/explorer/scriptUpload";
import { scriptSourceOf } from "../shared/superoffice/scriptSource";
import { validationProblemOf } from "../shared/superoffice/scriptValidation";
import type { ScriptValidationProblem } from "../shared/superoffice/scriptValidation";

/** Thrown when a changed script's index entry does not say where in SuperOffice it came from. */
export class ScriptNotLinkedError extends Error {
  /**
   * @param scriptName - The file name.
   */
  constructor(scriptName: string) {
    super(
      `${scriptName} was downloaded before upload was supported. Download it again to upload it; this replaces your local changes.`,
    );
    this.name = "ScriptNotLinkedError";
  }
}

/** Thrown when a changed file's extension does not say which kind of script it holds. */
export class UnsupportedScriptFileError extends Error {
  /**
   * @param scriptName - The file name.
   */
  constructor(scriptName: string) {
    super(
      `${scriptName} cannot be uploaded. Only ${CRMSCRIPT_FILE_EXTENSION} and ${TYPESCRIPT_FILE_EXTENSION} files can be uploaded.`,
    );
    this.name = "UnsupportedScriptFileError";
  }
}

/** Thrown when a changed script came from another tenant than the one signed in. */
export class WrongTenantError extends Error {
  /**
   * @param scriptName - The file name.
   * @param linkedTenant - The tenant the script was downloaded from.
   * @param currentTenant - The tenant signed in now.
   */
  constructor(
    scriptName: string,
    public readonly linkedTenant: string,
    currentTenant: string,
  ) {
    super(
      `${scriptName} was downloaded from ${linkedTenant}, but you are signed in to ${currentTenant}. Sign in to ${linkedTenant} to upload it.`,
    );
    this.name = "WrongTenantError";
  }
}

/** Thrown when the script changed in SuperOffice after it was downloaded. */
export class ScriptConflictError extends Error {
  /**
   * @param scriptName - The file name.
   * @param serverSource - The script's code in SuperOffice now.
   */
  constructor(
    scriptName: string,
    public readonly serverSource: string,
  ) {
    super(`${scriptName} changed in SuperOffice after you downloaded it.`);
    this.name = "ScriptConflictError";
  }
}

/** Thrown by Force Upload when the script changed in SuperOffice again since the conflict diff. */
export class ScriptChangedAgainError extends Error {
  /**
   * @param scriptName - The file name.
   * @param serverSource - The script's code in SuperOffice now, the new conflict snapshot.
   */
  constructor(
    scriptName: string,
    public readonly serverSource: string,
  ) {
    super(`${scriptName} changed again in SuperOffice. Review the diff and try again.`);
    this.name = "ScriptChangedAgainError";
  }
}

/** Thrown when the script no longer exists in SuperOffice. */
export class ScriptDeletedError extends Error {
  /**
   * @param scriptName - The file name.
   */
  constructor(scriptName: string) {
    super(`${scriptName} no longer exists in SuperOffice.`);
    this.name = "ScriptDeletedError";
  }
}

/** Thrown when SuperOffice rejected the uploaded TypeScript and kept the code it had. */
export class ScriptValidationError extends Error {
  /** The line with the error, counted from 1, or `undefined` when SuperOffice gave none. */
  public readonly line: number | undefined;

  /**
   * @param scriptName - The file name.
   * @param problem - SuperOffice's error message and line.
   */
  constructor(scriptName: string, problem: ScriptValidationProblem) {
    const where = problem.line === undefined ? "" : ` on line ${problem.line}`;
    super(
      `${scriptName} was not uploaded. SuperOffice found an error${where}: ${errorSentence(problem.message)}`,
    );
    this.name = "ScriptValidationError";
    this.line = problem.line;
  }
}

/** Where a changed script goes, and which kind of script it is. */
export interface UploadDestination {
  readonly link: ScriptLink;
  /** From the file's extension; decides the field that holds the code. */
  readonly scriptType: ScriptFileType;
}

/** Uploads the local code of changed scripts to SuperOffice. */
export interface IScriptUploadService {
  /**
   * Checks that a changed script can be uploaded to the signed-in tenant, before asking the user.
   * @param script - The changed script.
   * @returns Where the script goes, and its type.
   * @throws ScriptNotLinkedError, WrongTenantError, NotSignedInError or UnsupportedScriptFileError
   * when it cannot be uploaded.
   */
  checkTarget(script: ChangedScript): UploadDestination;

  /**
   * Uploads the script's file as it is on disk, unless the script changed in SuperOffice since it
   * was downloaded. On success the code SuperOffice returns becomes the stored version, so the
   * script leaves the Changes tab.
   * @param script - The changed script.
   * @returns Resolves once the code is uploaded and stored.
   * @throws The errors of {@link IScriptUploadService.checkTarget}, ScriptConflictError,
   * ScriptDeletedError, ScriptValidationError (the stored version is kept), TenantChangedError
   * (the tenant changed after the check; nothing was sent), or the HTTP and file errors.
   */
  upload(script: ChangedScript): Promise<void>;

  /**
   * Uploads the script's file over a conflict the user has reviewed in the conflict diff. Only the
   * code the user saw may be overwritten: when SuperOffice has changed since, nothing is sent.
   * @param script - The changed script.
   * @param snapshot - The SuperOffice code the conflict diff shows.
   * @returns Resolves once the code is uploaded and stored.
   * @throws The errors of {@link IScriptUploadService.upload}, with ScriptChangedAgainError (carrying
   * the new code) in place of ScriptConflictError.
   */
  forceUpload(script: ChangedScript, snapshot: string): Promise<void>;
}

/** Uploads changed scripts with a conflict check, through the HTTP service. */
export class ScriptUploadService implements IScriptUploadService {
  /**
   * @param httpService - Fetches and patches the scripts.
   * @param changeTracker - Gives the stored versions and stores the uploaded one.
   * @param textFiles - Reads the local files.
   * @param currentTenant - Gives the signed-in tenant (`contextIdentifier`), or `undefined` when
   * signed out.
   */
  constructor(
    private readonly httpService: IHttpService,
    private readonly changeTracker: IChangeTracker,
    private readonly textFiles: ITextFileService,
    private readonly currentTenant: () => string | undefined,
  ) {}

  public checkTarget(script: ChangedScript): UploadDestination {
    const target = uploadTargetOf(script.link, this.currentTenant());
    switch (target.kind) {
      case "ready":
        return { link: target.link, scriptType: this.scriptTypeOf(script) };
      case "notLinked":
        throw new ScriptNotLinkedError(script.name);
      case "signedOut":
        throw new NotSignedInError();
      case "wrongTenant":
        throw new WrongTenantError(script.name, target.linkedTenant, target.currentTenant);
    }
  }

  public async upload(script: ChangedScript): Promise<void> {
    // Checked again: the user may have switched tenant while the confirmation was open.
    const destination = this.checkTarget(script);
    const local = await this.readLocal(script);
    const serverSource = await this.fetchSource(script, destination.link);
    if (serverSource !== this.changeTracker.getOriginalContent(script.fileUri)) {
      throw new ScriptConflictError(script.name, serverSource);
    }
    // No ETag or If-Match exists for scripts, so a change made between the fetch and the patch
    // is not caught. Accepted: the window is short.
    await this.send(script, destination, local);
  }

  public async forceUpload(script: ChangedScript, snapshot: string): Promise<void> {
    const destination = this.checkTarget(script);
    const local = await this.readLocal(script);
    const serverSource = await this.fetchSource(script, destination.link);
    if (serverSource !== snapshot) {
      throw new ScriptChangedAgainError(script.name, serverSource);
    }
    await this.send(script, destination, local);
  }

  /**
   * Reads the script's file as it is on disk.
   * @param script - The changed script.
   * @returns The file's content.
   * @throws Error when the file cannot be read.
   */
  private async readLocal(script: ChangedScript): Promise<string> {
    const local = await this.textFiles.readFile(script.fileUri);
    if (local === undefined) {
      throw new Error(`${script.name} could not be read. Check that the file still exists.`);
    }
    return local;
  }

  /**
   * Tells which kind of script a changed file holds.
   * @param script - The changed script.
   * @returns Its type, from the file's extension.
   * @throws UnsupportedScriptFileError for any other extension.
   */
  private scriptTypeOf(script: ChangedScript): ScriptFileType {
    const scriptType = scriptTypeOfFile(script.path);
    if (scriptType === undefined) {
      throw new UnsupportedScriptFileError(script.name);
    }
    return scriptType;
  }

  /**
   * Fetches the script's code in SuperOffice now.
   * @param script - The changed script, for its name.
   * @param link - Where the script is.
   * @returns The code.
   * @throws ScriptDeletedError when the script no longer exists.
   */
  private async fetchSource(script: ChangedScript, link: ScriptLink): Promise<string> {
    let entity: CRMScriptEntity | null;
    try {
      entity = await this.httpService.getScriptEntity(link.scriptId, link.tenant);
    } catch (error) {
      if (httpStatusOf(error) === 404) {
        throw new ScriptDeletedError(script.name);
      }
      throw error;
    }
    // The library's converter gives `null` for an empty answer, despite its type.
    if (!entity) {
      throw new ScriptDeletedError(script.name);
    }
    return scriptSourceOf(entity);
  }

  /**
   * Patches the code, checks a TypeScript script's validation result and stores what SuperOffice
   * returned as the new stored version.
   * @param script - The changed script.
   * @param destination - Where the script goes, and its type.
   * @param source - The code to upload.
   * @returns Resolves once the code is uploaded and stored.
   * @throws ScriptValidationError when SuperOffice rejected TypeScript code.
   */
  private async send(
    script: ChangedScript,
    destination: UploadDestination,
    source: string,
  ): Promise<void> {
    const { link, scriptType } = destination;
    const { scriptId, tenant } = link;
    const saved = await this.httpService.patchScriptSource(scriptId, scriptType, source, tenant);
    // Only TypeScript is checked: SuperOffice reports invalid TypeScript in the result, whatever
    // the status. Assumed, not yet confirmed: it keeps the old code then, so nothing is stored.
    const problem = scriptType === "JavaScript" ? validationProblemOf(saved) : undefined;
    if (problem) {
      throw new ScriptValidationError(script.name, problem);
    }
    await this.changeTracker.trackScript(script.fileUri, scriptSourceOf(saved), link);
  }
}
