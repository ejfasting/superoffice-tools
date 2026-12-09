import { Uri, workspace } from "vscode";
import { posix } from "path";
import { CRMScriptEntity, ScriptType } from "@superoffice/webapi";
import type { ITextFileService } from "./textFileService";
import type { Logger } from "../shared/logger";
import { parseSuoFile } from "../shared/auth/session";
import { scriptFilePath } from "../shared/explorer/scriptFilePath";
import type { SuoFile } from "../shared/auth/session";

/** Where the workspace's `.suo` file lives, relative to the workspace root. */
const SUO_FILE_PATH = "./.superoffice/.suo";

/** Reads and writes the extension's files in the first workspace folder. */
export interface IFileSystemService {
  /**
   * Reads the workspace's `.suo` file.
   * @returns The file, or `undefined` when it is missing or not valid.
   * @throws Error when no workspace is open.
   */
  readSuoFile(): Promise<SuoFile | undefined>;

  /**
   * Writes the workspace's `.suo` file, creating the `.superoffice` folder if needed.
   * @param suoFile - The content to write.
   * @returns Resolves once the file is written.
   * @throws Error when no workspace is open or the file cannot be written.
   */
  writeSuoFile(suoFile: SuoFile): Promise<void>;

  /**
   * Writes a script's source code to `<folderPath>/<includeId>.<extension>` in the workspace.
   * @param crmscriptEntity - The script, with its source code.
   * @param folderPath - The script's folder in SuperOffice, used as the folder in the workspace.
   * @returns The written file.
   * @throws UnsafeScriptPathError when the folder path or include ID would leave the workspace
   * folder, or Error when the script has no include ID or an unknown type, no workspace is open,
   * or the file cannot be written.
   */
  writeScriptToFile(crmscriptEntity: CRMScriptEntity, folderPath: string): Promise<Uri>;
}

/**
 * Reads and writes the extension's files in the first workspace folder: the `.suo` file and
 * downloaded scripts.
 */
export class FileSystemService implements IFileSystemService {
  constructor(
    private readonly textFiles: ITextFileService,
    private readonly log: Logger,
  ) {}

  public async readSuoFile(): Promise<SuoFile | undefined> {
    const content = await this.textFiles.readFile(this.getFileUriInWorkspace(SUO_FILE_PATH));
    if (content === undefined) {
      return undefined;
    }
    const suoFile = parseSuoFile(content);
    if (!suoFile) {
      this.log.warn(".superoffice/.suo is not valid, so the workspace counts as signed out.");
    }
    return suoFile;
  }

  public async writeSuoFile(suoFile: SuoFile): Promise<void> {
    await this.textFiles.writeFile(
      this.getFileUriInWorkspace(SUO_FILE_PATH),
      JSON.stringify(suoFile),
    );
  }

  public async writeScriptToFile(
    crmscriptEntity: CRMScriptEntity,
    folderPath: string,
  ): Promise<Uri> {
    const fileType = fileTypeOf(crmscriptEntity);
    if (!crmscriptEntity.includeId || !fileType) {
      throw new Error("The script has no include ID or is not a CRMScript or TypeScript script.");
    }

    const filePath = scriptFilePath(folderPath, crmscriptEntity.includeId, fileType);
    const fileUri = this.getFileUriInWorkspace(filePath);
    await this.textFiles.writeFile(fileUri, crmscriptEntity.sourceCode ?? "");
    return fileUri;
  }

  private getFileUriInWorkspace(relativePath: string): Uri {
    const workspaceFolder = workspace.workspaceFolders?.[0];
    if (!workspaceFolder) {
      throw new Error("No workspace is open. Open a folder first.");
    }
    return workspaceFolder.uri.with({
      path: posix.join(workspaceFolder.uri.path, relativePath),
    });
  }
}

function fileTypeOf(scriptEntity: CRMScriptEntity): string | undefined {
  if (scriptEntity.scriptType === ScriptType.CRMScript) {
    return ".crmscript";
  }
  if (scriptEntity.scriptType === ScriptType.JavaScript) {
    return ".tsfso";
  }
  return undefined;
}
