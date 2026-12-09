import {
  Disposable,
  EventEmitter,
  FileChangeEvent,
  FileStat,
  FileSystemError,
  FileSystemProvider,
  FileType,
} from "vscode";
import { builtins } from "crmscript-language";

/**
 * Serves the CRMScript built-ins definition as one read-only file, so the language server and
 * "Go to Definition" can open it.
 */
export class DslLibraryFileSystemProvider implements FileSystemProvider {
  stat(): FileStat {
    const date = Date.now();
    return {
      ctime: date,
      mtime: date,
      size: Buffer.from(builtins).length,
      type: FileType.File,
    };
  }

  readFile(): Uint8Array {
    return new Uint8Array(Buffer.from(builtins));
  }

  // The members below only satisfy the interface: the file never changes and cannot be written.

  private readonly didChangeFile = new EventEmitter<FileChangeEvent[]>();
  onDidChangeFile = this.didChangeFile.event;

  watch(): Disposable {
    return {
      dispose: (): void => {},
    };
  }

  readDirectory(): [] {
    throw FileSystemError.NoPermissions();
  }

  createDirectory(): void {
    throw FileSystemError.NoPermissions();
  }

  writeFile(): void {
    throw FileSystemError.NoPermissions();
  }

  delete(): void {
    throw FileSystemError.NoPermissions();
  }

  rename(): void {
    throw FileSystemError.NoPermissions();
  }
}
