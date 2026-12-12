import { Uri, workspace } from "vscode";
import { posix } from "path";
import { CRMScriptEntity, ScriptType } from "@superoffice/webapi";
import type { ITextFileService } from "./textFileService";
import type { Logger } from "../shared/logger";
import { parseSuoFile } from "../shared/auth/session";
import {
  CRMSCRIPT_FILE_EXTENSION,
  scriptFilePath,
  TYPESCRIPT_FILE_EXTENSION,
} from "../shared/explorer/scriptFilePath";
import { scriptSourceOf } from "../shared/superoffice/scriptSource";
import type { SuoFile } from "../shared/auth/session";

/** Thrown when a new script's file would replace a file that is already in the workspace. */
export class ScriptFileExistsError extends Error {
  constructor(relativePath: string) {
    super(`A file already exists at ${relativePath}.`);
    this.name = "ScriptFileExistsError";
  }
}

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

  /**
   * Writes a script that was just created, like {@link IFileSystemService.writeScriptToFile}, but
   * never replaces a file that is already there, such as a local script with the same include ID.
   * @param crmscriptEntity - The script, with its source code.
   * @param folderPath - The script's folder in SuperOffice, used as the folder in the workspace.
   * @returns The written file.
   * @throws ScriptFileExistsError when the file already exists, or the errors of `writeScriptToFile`.
   */
  writeNewScriptToFile(crmscriptEntity: CRMScriptEntity, folderPath: string): Promise<Uri>;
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
    const fileUri = this.getFileUriInWorkspace(scriptFilePathOf(crmscriptEntity, folderPath));
    await this.textFiles.writeFile(fileUri, scriptSourceOf(crmscriptEntity));
    return fileUri;
  }

  public async writeNewScriptToFile(
    crmscriptEntity: CRMScriptEntity,
    folderPath: string,
  ): Promise<Uri> {
    const filePath = scriptFilePathOf(crmscriptEntity, folderPath);
    if (await this.textFiles.exists(this.getFileUriInWorkspace(filePath))) {
      throw new ScriptFileExistsError(filePath);
    }
    return this.writeScriptToFile(crmscriptEntity, folderPath);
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

/**
 * The workspace-relative path of a script's file.
 * @param scriptEntity - The script.
 * @param folderPath - The script's folder in SuperOffice.
 * @returns The path, for example `#Scripts/Customer/onSave.crmscript`.
 * @throws UnsafeScriptPathError when the path would leave the workspace folder, or Error when the
 * script has no include ID or an unknown type.
 */
function scriptFilePathOf(scriptEntity: CRMScriptEntity, folderPath: string): string {
  const fileType = fileTypeOf(scriptEntity);
  if (!scriptEntity.includeId || !fileType) {
    throw new Error("The script has no include ID or is not a CRMScript or TypeScript script.");
  }
  return scriptFilePath(folderPath, scriptEntity.includeId, fileType);
}

function fileTypeOf(scriptEntity: CRMScriptEntity): string | undefined {
  if (scriptEntity.scriptType === ScriptType.CRMScript) {
    return CRMSCRIPT_FILE_EXTENSION;
  }
  if (scriptEntity.scriptType === ScriptType.JavaScript) {
    return TYPESCRIPT_FILE_EXTENSION;
  }
  return undefined;
}
