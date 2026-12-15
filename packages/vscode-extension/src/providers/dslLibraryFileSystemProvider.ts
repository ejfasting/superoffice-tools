import {
  Disposable,
  EventEmitter,
  FileChangeEvent,
  FileStat,
  FileSystemError,
  FileSystemProvider,
  FileType,
  Uri,
} from "vscode";
import { BUILTIN_DOCUMENTS } from "crmscript-language";

/**
 * Serves each CRMScript built-in definition document as a read-only file at its URI, so the
 * language server and "Go to Definition" can open it.
 */
export class DslLibraryFileSystemProvider implements FileSystemProvider {
  stat(uri: Uri): FileStat {
    const date = Date.now();
    return {
      ctime: date,
      mtime: date,
      size: Buffer.byteLength(builtinText(uri)),
      type: FileType.File,
    };
  }

  readFile(uri: Uri): Uint8Array {
    return new Uint8Array(Buffer.from(builtinText(uri)));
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

function builtinText(uri: Uri): string {
  const document = BUILTIN_DOCUMENTS.find((builtin) => builtin.uri.path === uri.path);
  if (!document) {
    throw FileSystemError.FileNotFound(uri);
  }
  return document.text;
}
