import type { CRMScriptEntity } from "@superoffice/webapi";
import { Uri, window, workspace } from "vscode";
import type { IFileSystemService } from "./fileSystemService";
import type { IHttpService } from "./httpService";
import type { IScmService } from "./scmService";
import { NotSignedInError } from "../shared/auth/sessionGuard";
import { errorSentence } from "../shared/errors";
import type { ScriptInfo } from "../shared/explorer/explorerData";
import { scriptSourceOf } from "../shared/superoffice/scriptSource";

/** Outcome of downloading several scripts. */
export interface DownloadResults {
  readonly downloadedCount: number;
  readonly errors: readonly string[];
}

/** Downloads scripts from SuperOffice into the workspace. */
export interface IScriptService {
  /**
   * Downloads a script into the workspace, tracks it in source control and opens it.
   * @param script - The script to download.
   * @returns Resolves once the script is open in an editor.
   */
  downloadScript(script: ScriptInfo): Promise<void>;

  /**
   * Downloads several scripts into the workspace without opening them. A failure does not stop the others.
   * @param scripts - The scripts to download, for example every script in a folder.
   * @returns How many were downloaded and the errors for the rest.
   */
  downloadScripts(scripts: readonly ScriptInfo[]): Promise<DownloadResults>;

  /**
   * Writes a script that was just created into the workspace, tracks it in source control and
   * opens it, as a download would, but from the entity the save returned instead of a new fetch.
   * A file that is already there is left alone.
   * @param scriptEntity - The created script, as SuperOffice returned it.
   * @param folderPath - The script's folder path, for example `#Scripts/Customer`.
   * @returns Resolves once the script is open in an editor.
   * @throws ScriptFileExistsError when the workspace already has a file at the script's path.
   */
  openNewScript(scriptEntity: CRMScriptEntity, folderPath: string): Promise<void>;
}

/** Downloads scripts from SuperOffice into the workspace and tracks them in source control. */
export class ScriptService implements IScriptService {
  constructor(
    private readonly httpService: IHttpService,
    private readonly fileSystemService: IFileSystemService,
    private readonly scriptSourceControlService: IScmService | undefined,
  ) {}

  public async downloadScript(script: ScriptInfo): Promise<void> {
    await openInEditor(await this.saveScript(script));
  }

  public async openNewScript(scriptEntity: CRMScriptEntity, folderPath: string): Promise<void> {
    const filePath = await this.fileSystemService.writeNewScriptToFile(scriptEntity, folderPath);
    await this.track(filePath, scriptEntity);
    await openInEditor(filePath);
  }

  public async downloadScripts(scripts: readonly ScriptInfo[]): Promise<DownloadResults> {
    let downloadedCount = 0;
    const errors: string[] = [];

    for (const script of scripts) {
      if (!script.ejscriptId) {
        errors.push(`${script.name} has no script ID.`);
        continue;
      }
      try {
        await this.saveScript(script);
        downloadedCount++;
      } catch (error) {
        if (error instanceof NotSignedInError) {
          // The user is signed out (possibly mid-batch), so the remaining downloads would fail too.
          errors.push(error.message);
          break;
        }
        errors.push(`${script.name}: ${errorSentence(error)}`);
      }
    }

    return { downloadedCount, errors };
  }

  private async saveScript(script: ScriptInfo): Promise<Uri> {
    const scriptEntity = await this.httpService.getScriptEntity(script.primaryKey);
    const filePath = await this.fileSystemService.writeScriptToFile(scriptEntity, script.path);
    await this.track(filePath, scriptEntity);
    return filePath;
  }

  /**
   * Keeps a written script's source code as the server version, so Source Control shows the
   * changes made after this.
   * @param filePath - The written file.
   * @param scriptEntity - The script, with its source code.
   * @returns Resolves once the version is stored.
   */
  private async track(filePath: Uri, scriptEntity: CRMScriptEntity): Promise<void> {
    await this.scriptSourceControlService?.trackScript(filePath, scriptSourceOf(scriptEntity));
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
