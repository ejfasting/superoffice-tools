import { Uri, window, workspace } from "vscode";
import { IFileSystemService } from "./fileSystemService";
import { IHttpService } from "./httpService";
import { IScmService } from "./scmService";
import { NotSignedInError } from "./sessionGuard";
import type { ScriptInfo } from "../shared/explorerData";

/** Outcome of downloading several scripts. */
export interface DownloadResults {
  readonly downloadedCount: number;
  readonly errors: readonly string[];
}

export interface IScriptService {
  downloadScript(script: ScriptInfo): Promise<void>;
  downloadScripts(scripts: readonly ScriptInfo[]): Promise<DownloadResults>;
}

export class ScriptService implements IScriptService {
  constructor(
    private readonly httpService: IHttpService,
    private readonly fileSystemService: IFileSystemService,
    private readonly scriptSourceControlService: IScmService,
  ) {}

  /**
   * Downloads a script into the workspace, tracks it in source control and opens it.
   * @param script - The script to download.
   * @returns Resolves once the script is open in an editor.
   */
  public async downloadScript(script: ScriptInfo): Promise<void> {
    const filePath = await this.saveScript(script);
    const document = await workspace.openTextDocument(filePath);
    await window.showTextDocument(document);
  }

  /**
   * Downloads several scripts into the workspace without opening them. A failure does not stop the others.
   * @param scripts - The scripts to download, for example every script in a folder.
   * @returns How many were downloaded and the errors for the rest.
   */
  public async downloadScripts(scripts: readonly ScriptInfo[]): Promise<DownloadResults> {
    let downloadedCount = 0;
    const errors: string[] = [];

    for (const script of scripts) {
      if (!script.ejscriptId) {
        errors.push(`Missing script info for ${script.name}`);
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
        const message = `Failed to download ${script.name}: ${String(error)}`;
        console.error(message);
        errors.push(message);
      }
    }

    return { downloadedCount, errors };
  }

  private async saveScript(script: ScriptInfo): Promise<Uri> {
    const scriptEntity = await this.httpService.getScriptEntity(script.primaryKey);
    const filePath = await this.fileSystemService.writeScriptToFile(scriptEntity, script.path);
    await this.scriptSourceControlService.trackScript(filePath, scriptEntity.sourceCode ?? "");
    return filePath;
  }
}
