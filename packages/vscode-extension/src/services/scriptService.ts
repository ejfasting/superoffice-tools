import { Uri, window, workspace } from "vscode";
import type { IFileSystemService } from "./fileSystemService";
import type { IHttpService } from "./httpService";
import type { IScmService } from "./scmService";
import { NotSignedInError } from "../shared/auth/sessionGuard";
import { errorSentence } from "../shared/errors";
import type { ScriptInfo } from "../shared/explorer/explorerData";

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
}

/** Downloads scripts from SuperOffice into the workspace and tracks them in source control. */
export class ScriptService implements IScriptService {
  constructor(
    private readonly httpService: IHttpService,
    private readonly fileSystemService: IFileSystemService,
    private readonly scriptSourceControlService: IScmService | undefined,
  ) {}

  public async downloadScript(script: ScriptInfo): Promise<void> {
    const filePath = await this.saveScript(script);
    const document = await workspace.openTextDocument(filePath);
    await window.showTextDocument(document);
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
    await this.scriptSourceControlService?.trackScript(filePath, scriptEntity.sourceCode ?? "");
    return filePath;
  }
}
