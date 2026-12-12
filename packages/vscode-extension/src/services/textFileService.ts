import { FileSystemError, Uri, workspace } from "vscode";
import { errorMessage } from "../shared/errors";
import type { Logger } from "../shared/logger";

/**
 * Reads and writes UTF-8 text files at any path. It knows nothing about SuperOffice; the services
 * that do (`FileSystemService`, `ScriptOriginalStore`) decide which files to use and go through it.
 */
export interface ITextFileService {
  /**
   * Reads a file as UTF-8 text.
   * @param fileUri - The file to read.
   * @returns The content, or `undefined` when the file cannot be read, for example because it does not exist.
   */
  readFile(fileUri: Uri): Promise<string | undefined>;

  /**
   * Writes UTF-8 text to a file, replacing its content. Missing parent folders are created.
   * @param fileUri - The file to write.
   * @param content - The text to write.
   * @returns Resolves once the file is written.
   * @throws FileSystemError when the file cannot be written.
   */
  writeFile(fileUri: Uri, content: string): Promise<void>;

  /**
   * Checks whether a file or folder exists.
   * @param uri - The file or folder.
   * @returns `true` if it exists.
   */
  exists(uri: Uri): Promise<boolean>;
}

/**
 * The only code that calls `workspace.fs`, so file access has one place to look at and one to fake.
 */
export class TextFileService implements ITextFileService {
  constructor(private readonly log: Logger) {}

  public async readFile(fileUri: Uri): Promise<string | undefined> {
    try {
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
    // createDirectory creates every missing folder and succeeds when the folder already exists.
    await workspace.fs.createDirectory(Uri.joinPath(fileUri, ".."));
    await workspace.fs.writeFile(fileUri, Buffer.from(content, "utf8"));
  }

  public async exists(uri: Uri): Promise<boolean> {
    try {
      await workspace.fs.stat(uri);
      return true;
    } catch {
      return false;
    }
  }
}
