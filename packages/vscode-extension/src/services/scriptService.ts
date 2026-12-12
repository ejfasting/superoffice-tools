import type { CRMScriptEntity } from "@superoffice/webapi";
import { CancellationToken, Progress, Uri, window, workspace } from "vscode";
import type { IFileSystemService } from "./fileSystemService";
import type { IHttpService } from "./httpService";
import type { IChangeTracker } from "./changeTracker";
import { NotSignedInError } from "../shared/auth/sessionGuard";
import { errorSentence } from "../shared/errors";
import type { ScriptInfo } from "../shared/explorer/explorerData";
import { scriptLinkOf, tenantIfUnchanged } from "../shared/explorer/scriptIndex";
import { scriptSourceOf } from "../shared/superoffice/scriptSource";

/** Outcome of downloading several scripts. */
export interface DownloadResults {
  readonly downloadedCount: number;
  readonly errors: readonly string[];
  /** `true` when the caller cancelled before every script was tried. */
  readonly cancelled: boolean;
}

/** One step of downloading several scripts, reported before and after each script. */
export interface DownloadProgress {
  readonly script: ScriptInfo;
  /** The script's place in the download, counted from 1. */
  readonly position: number;
  readonly total: number;
  /** `false` when the script is about to be downloaded, `true` once it is downloaded or failed. */
  readonly finished: boolean;
}

/** Why one script of a batch was not downloaded. */
interface BatchDownloadError {
  readonly message: string;
  /** `true` when the remaining scripts would fail the same way, for example after signing out. */
  readonly stopsBatch: boolean;
}

/** Downloads scripts from SuperOffice into the workspace. */
export interface IScriptService {
  /**
   * Downloads a script into the workspace, tracks its changes and opens it.
   * @param script - The script to download.
   * @returns Resolves once the script is open in an editor.
   */
  downloadScript(script: ScriptInfo): Promise<void>;

  /**
   * Downloads several scripts into the workspace without opening them. A failure does not stop the others.
   * Scripts already written stay when the download is cancelled.
   * @param scripts - The scripts to download, for example every script in a folder.
   * @param progress - Told when each script starts and finishes.
   * @param token - Checked before each script; a script already being downloaded is finished.
   * @returns How many were downloaded, the errors for the rest, and whether it was cancelled.
   */
  downloadScripts(
    scripts: readonly ScriptInfo[],
    progress?: Progress<DownloadProgress>,
    token?: CancellationToken,
  ): Promise<DownloadResults>;

  /**
   * Writes a script that was just created into the workspace, tracks its changes and
   * opens it, as a download would, but from the entity the save returned instead of a new fetch.
   * A file that is already there is left alone.
   * @param scriptEntity - The created script, as SuperOffice returned it.
   * @param folderPath - The script's folder path, for example `#Scripts/Customer`.
   * @returns Resolves once the script is open in an editor.
   * @throws ScriptFileExistsError when the workspace already has a file at the script's path.
   */
  openNewScript(scriptEntity: CRMScriptEntity, folderPath: string): Promise<void>;
}

/** Downloads scripts from SuperOffice into the workspace and tracks their changes. */
export class ScriptService implements IScriptService {
  /**
   * @param httpService - Fetches the scripts.
   * @param fileSystemService - Writes the scripts into the workspace.
   * @param changeTracker - Stores the downloaded versions, or `undefined` when no folder is open.
   * @param currentTenant - Gives the signed-in tenant (`contextIdentifier`), or `undefined` when
   * signed out; recorded with each download so an upload knows where it goes.
   */
  constructor(
    private readonly httpService: IHttpService,
    private readonly fileSystemService: IFileSystemService,
    private readonly changeTracker: IChangeTracker | undefined,
    private readonly currentTenant: () => string | undefined,
  ) {}

  public async downloadScript(script: ScriptInfo): Promise<void> {
    await openInEditor(await this.saveScript(script));
  }

  public async openNewScript(scriptEntity: CRMScriptEntity, folderPath: string): Promise<void> {
    const tenantBefore = this.currentTenant();
    const filePath = await this.fileSystemService.writeNewScriptToFile(scriptEntity, folderPath);
    await this.track(filePath, scriptEntity, tenantBefore);
    await openInEditor(filePath);
  }

  public async downloadScripts(
    scripts: readonly ScriptInfo[],
    progress?: Progress<DownloadProgress>,
    token?: CancellationToken,
  ): Promise<DownloadResults> {
    let downloadedCount = 0;
    const errors: string[] = [];

    for (const [index, script] of scripts.entries()) {
      if (token?.isCancellationRequested) {
        return { downloadedCount, errors, cancelled: true };
      }
      const step = { script, position: index + 1, total: scripts.length };
      progress?.report({ ...step, finished: false });
      const error = await this.tryDownload(script);
      if (error === undefined) {
        downloadedCount++;
      } else {
        errors.push(error.message);
      }
      progress?.report({ ...step, finished: true });
      if (error?.stopsBatch) {
        break;
      }
    }

    return { downloadedCount, errors, cancelled: false };
  }

  /**
   * Downloads one script of a batch without opening it.
   * @param script - The script to download.
   * @returns `undefined` when it was downloaded, otherwise the error text and whether the rest of
   * the batch would fail too.
   */
  private async tryDownload(script: ScriptInfo): Promise<BatchDownloadError | undefined> {
    if (!script.ejscriptId) {
      return { message: `${script.name} has no script ID.`, stopsBatch: false };
    }
    try {
      await this.saveScript(script);
      return undefined;
    } catch (error) {
      if (error instanceof NotSignedInError) {
        // The user is signed out (possibly mid-batch), so the remaining downloads would fail too.
        return { message: error.message, stopsBatch: true };
      }
      return { message: `${script.name}: ${errorSentence(error)}`, stopsBatch: false };
    }
  }

  private async saveScript(script: ScriptInfo): Promise<Uri> {
    const tenantBefore = this.currentTenant();
    const scriptEntity = await this.httpService.getScriptEntity(script.primaryKey);
    const filePath = await this.fileSystemService.writeScriptToFile(scriptEntity, script.path);
    await this.track(filePath, scriptEntity, tenantBefore);
    return filePath;
  }

  /**
   * Keeps a written script's source code as the server version, so the Changes tab shows the
   * changes made after this, with the script's ID and tenant.
   * @param filePath - The written file.
   * @param scriptEntity - The script, with its source code.
   * @param tenantBefore - The tenant signed in before the script was fetched. When it is not the
   * one signed in now, the script may come from either, so it is tracked as not linked.
   * @returns Resolves once the version is stored.
   */
  private async track(
    filePath: Uri,
    scriptEntity: CRMScriptEntity,
    tenantBefore: string | undefined,
  ): Promise<void> {
    const tenant = tenantIfUnchanged(tenantBefore, this.currentTenant());
    const link = scriptLinkOf(scriptEntity, tenant);
    await this.changeTracker?.trackScript(filePath, scriptSourceOf(scriptEntity), link);
  }
}

/**
 * Opens a file in an editor.
 * @param file - The file.
 * @returns Resolves once the file is shown.
 */
async function openInEditor(file: Uri): Promise<void> {
  const document = await workspace.openTextDocument(file);
  await window.showTextDocument(document);
}
