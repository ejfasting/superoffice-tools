import { FileSystemError, FileType, Uri, workspace } from "vscode";
import { errorMessage } from "../shared/errors";
import { pathsBelowFolder } from "../shared/explorer/scriptFilePath";
import type { Logger } from "../shared/logger";

/**
 * Thrown for a path inside the workspace folder that goes through a symbolic link. The folder can
 * come from a cloned repository, so a link there could make a read or write reach any other file.
 */
export class SymlinkInPathError extends Error {
  constructor() {
    super(
      "The file's path goes through a symbolic link, and links inside the workspace folder are not followed. Replace the link with the folder or file itself.",
    );
    this.name = "SymlinkInPathError";
  }
}

/**
 * Reads and writes UTF-8 text files at any path. It knows nothing about SuperOffice; the services
 * that do (`FileSystemService`, `ScriptOriginalStore`) decide which files to use and go through it.
 * A path inside the workspace folder that goes through a symbolic link is refused.
 */
export interface ITextFileService {
  /**
   * Gives `undefined` when the file cannot be read, for example because it does not exist or its
   * path goes through a symbolic link.
   */
  readFile(fileUri: Uri): Promise<string | undefined>;

  /**
   * Replaces the file's content and creates missing parent folders.
   * @throws SymlinkInPathError, or FileSystemError when the file cannot be written.
   */
  writeFile(fileUri: Uri, content: string): Promise<void>;

  /** @throws SymlinkInPathError */
  exists(uri: Uri): Promise<boolean>;
}

/**
 * The only code that calls `workspace.fs`, so file access has one place to look at and one to fake.
 */
export class TextFileService implements ITextFileService {
  constructor(
    private readonly log: Logger,
    private readonly workspaceRoot: Uri | undefined,
  ) {}

  public async readFile(fileUri: Uri): Promise<string | undefined> {
    try {
      await this.refuseSymlinks(fileUri);
      const fileData = await workspace.fs.readFile(fileUri);
      return Buffer.from(fileData).toString("utf8");
    } catch (error) {
      // Callers treat an unreadable file as "nothing stored yet". A missing file is the normal
      // case; any other reason, such as a permission error, is worth a line in the log.
      if (!(error instanceof FileSystemError && error.code === "FileNotFound")) {
        this.log.warn(`Could not read ${fileUri.fsPath}: ${errorMessage(error)}`);
      }
      return undefined;
    }
  }

  public async writeFile(fileUri: Uri, content: string): Promise<void> {
    await this.refuseSymlinks(fileUri);
    // createDirectory creates every missing folder and succeeds when the folder already exists.
    await workspace.fs.createDirectory(Uri.joinPath(fileUri, ".."));
    await workspace.fs.writeFile(fileUri, Buffer.from(content, "utf8"));
  }

  public async exists(uri: Uri): Promise<boolean> {
    await this.refuseSymlinks(uri);
    try {
      await workspace.fs.stat(uri);
      return true;
    } catch {
      // Callers only ask whether they can use the path; any reason it cannot be read counts as absent.
      return false;
    }
  }

  private async refuseSymlinks(uri: Uri): Promise<void> {
    const root = this.workspaceRoot;
    if (!root || uri.scheme !== root.scheme || uri.authority !== root.authority) {
      return;
    }
    for (const path of pathsBelowFolder(root.path, uri.path) ?? []) {
      const type = await this.typeOf(uri.with({ path }));
      // Below a missing segment there is nothing yet, so nothing that could be a link.
      if (type === undefined) {
        return;
      }
      if (type & FileType.SymbolicLink) {
        throw new SymlinkInPathError();
      }
    }
  }

  private async typeOf(uri: Uri): Promise<FileType | undefined> {
    try {
      return (await workspace.fs.stat(uri)).type;
    } catch (error) {
      if (error instanceof FileSystemError && error.code === "FileNotFound") {
        return undefined;
      }
      throw error;
    }
  }
}
