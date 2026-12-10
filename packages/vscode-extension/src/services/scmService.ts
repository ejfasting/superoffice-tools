import { createHash } from "crypto";
import { posix } from "path";
import {
  Disposable,
  FileSystemWatcher,
  scm,
  SourceControl,
  SourceControlResourceGroup,
  SourceControlResourceState,
  Uri,
  window,
  workspace,
} from "vscode";
import { ScmTextDocumentContentProvider } from "../providers/scmTextDocumentContentProvider";
import { isSafeIndexEntry } from "../shared/explorer/scriptFilePath";
import type { Logger } from "../shared/logger";
import { isRecord, parseJson, parseStringRecord } from "../shared/unknownValue";
import type { ITextFileService } from "./textFileService";

/** Tracks downloaded scripts in the SuperOffice source control view. */
export interface IScmService {
  /**
   * Restores tracked originals from disk on extension activation.
   * Reads index.json to find all tracked paths, resolves the SHA1 object for each,
   * and repopulates the in-memory OriginalContentProvider map.
   */
  initialize(): Promise<void>;

  /**
   * Stores the server-side original for a script both in memory and on disk.
   *
   * On disk this writes two things (mirroring Git):
   *   1. A content-addressable object file at .superoffice/objects/<sha1>
   *      (skipped if an identical object already exists — free deduplication).
   *   2. An updated .superoffice/index.json entry mapping the file's
   *      workspace-relative path to its SHA1 hash.
   *
   * Called immediately after a script is downloaded and written to disk.
   * @param localUri - The downloaded script's file.
   * @param originalContent - The script's source code on the server.
   */
  trackScript(localUri: Uri, originalContent: string): Promise<void>;

  /**
   * Overwrites the local file with the original server content captured at download
   * time, discarding any local edits — analogous to `git checkout -- <file>`.
   * @param localUri - The downloaded script's file.
   * @throws FileSystemError when the file cannot be written.
   */
  discardChanges(localUri: Uri): Promise<void>;

  /**
   * Opens a local file in the editor.
   * @param localUri - The file to open.
   */
  openFile(localUri: Uri): Promise<void>;
}

/**
 * Registers a custom Source Control provider for SuperOffice scripts.
 * Surfaces locally modified scripts in VS Code's Source Control panel (SCM view).
 * Clicking a changed file opens a diff between the local version and the server
 * version captured at download time.
 *
 * Persistence mirrors Git's object store:
 *   .superoffice/objects/<sha1>  — deduplicated content blobs
 *   .superoffice/index.json      — maps workspace-relative path → sha1
 */
export class ScmService implements IScmService, Disposable {
  private readonly _sourceControl: SourceControl;
  private readonly _changesGroup: SourceControlResourceGroup;
  private readonly _watcher: FileSystemWatcher;
  private readonly _disposables: Disposable[] = [];
  private readonly _workspaceRoot: Uri;
  private _debounceTimer: ReturnType<typeof setTimeout> | undefined;

  /**
   * URI of the index file that maps workspace-relative paths to SHA1 hashes.
   * @returns The index file's URI.
   */
  private get _indexUri(): Uri {
    return this._workspaceRoot.with({
      path: `${this._workspaceRoot.path}/.superoffice/index.json`,
    });
  }

  /**
   * URI of a content object identified by its SHA1 hash.
   * @param sha1 - The content's hash.
   * @returns The object file's URI.
   */
  private _objectUri(sha1: string): Uri {
    return this._workspaceRoot.with({
      path: `${this._workspaceRoot.path}/.superoffice/objects/${sha1}`,
    });
  }

  /**
   * Creates the source control for the given workspace folder and starts watching its scripts.
   * @param textFiles - Reads and writes the tracked files.
   * @param scmTextDocumentContentProvider - Holds the server versions of the tracked scripts.
   * @param workspaceRoot - The workspace folder that holds the downloaded scripts.
   * @param log - Records tracked scripts that cannot be restored.
   */
  constructor(
    private readonly textFiles: ITextFileService,
    private readonly scmTextDocumentContentProvider: ScmTextDocumentContentProvider,
    workspaceRoot: Uri,
    private readonly log: Logger,
  ) {
    this._workspaceRoot = workspaceRoot;

    this._sourceControl = scm.createSourceControl(
      "superoffice",
      "SuperOffice Scripts",
      workspaceRoot,
    );

    this._changesGroup = this._sourceControl.createResourceGroup("changes", "Changes");
    this._changesGroup.hideWhenEmpty = true;

    // Watch for changes to script files in the workspace
    this._watcher = workspace.createFileSystemWatcher("**/*.{tsfso,crmscript}");
    this._disposables.push(
      this._watcher.onDidChange(() => this._scheduleRefresh()),
      this._watcher.onDidCreate(() => this._scheduleRefresh()),
      this._watcher.onDidDelete(() => this._scheduleRefresh()),
      this._watcher,
    );
  }

  public async initialize(): Promise<void> {
    const index = await this._readIndex();
    const entries = Object.entries(index);

    if (entries.length === 0) {
      return;
    }

    for (const [relativePath, sha1] of entries) {
      const content = await this.textFiles.readFile(this._objectUri(sha1));
      if (content === undefined) {
        this.log.warn(
          `The server version of ${relativePath} is missing from .superoffice/objects, so it is not tracked.`,
        );
        continue;
      }
      // Join, not concatenate: a key without a leading slash must not extend the folder's own name.
      const localUri = this._workspaceRoot.with({
        path: posix.join(this._workspaceRoot.path, relativePath),
      });
      this.scmTextDocumentContentProvider.store(localUri, content);
    }

    await this._refresh();
  }

  public async trackScript(localUri: Uri, originalContent: string): Promise<void> {
    this.scmTextDocumentContentProvider.store(localUri, originalContent);
    await this._persistOriginal(localUri, originalContent);
    await this._refresh();
  }

  public async discardChanges(localUri: Uri): Promise<void> {
    const original = this.scmTextDocumentContentProvider.getOriginalContent(localUri);
    if (original === undefined) {
      return;
    }
    await this.textFiles.writeFile(localUri, original);
    await this._refresh();
  }

  public async openFile(localUri: Uri): Promise<void> {
    const document = await workspace.openTextDocument(localUri);
    await window.showTextDocument(document);
  }

  /**
   * Cleans up resources when the extension is deactivated.
   */
  public dispose(): void {
    if (this._debounceTimer) {
      clearTimeout(this._debounceTimer);
    }
    this._sourceControl.dispose();
    this._changesGroup.dispose();
    this._disposables.forEach((d) => d.dispose());
    this.scmTextDocumentContentProvider.dispose();
  }

  private _scheduleRefresh(): void {
    if (this._debounceTimer) {
      clearTimeout(this._debounceTimer);
    }
    this._debounceTimer = setTimeout(() => void this._refresh(), 300);
  }

  /**
   * Computes the SHA1 hex digest of the given string content (UTF-8).
   * @param content - The text to hash.
   * @returns The hash as 40 hex characters.
   */
  private _computeSha1(content: string): string {
    return createHash("sha1").update(content, "utf8").digest("hex");
  }

  /**
   * Reads and parses index.json, returning an empty object if it doesn't exist yet. Entries whose
   * path or hash could leave their folder are dropped, with the other invalid ones.
   * @returns The index: workspace-relative path → SHA1.
   */
  private async _readIndex(): Promise<Record<string, string>> {
    const raw = await this.textFiles.readFile(this._indexUri);
    if (raw === undefined) {
      return {};
    }
    const value = parseJson(raw);
    if (!isRecord(value)) {
      this.log.warn(".superoffice/index.json is not valid, so no downloaded scripts are tracked.");
      return {};
    }
    const index = Object.fromEntries(
      Object.entries(parseStringRecord(raw)).filter(([path, sha1]) => isSafeIndexEntry(path, sha1)),
    );
    const dropped = Object.keys(value).length - Object.keys(index).length;
    if (dropped > 0) {
      this.log.warn(
        `${dropped} entry(s) in .superoffice/index.json are not valid, so those scripts are not tracked.`,
      );
    }
    return index;
  }

  /**
   * Persists the updated index to .superoffice/index.json.
   * @param index - The index: workspace-relative path → SHA1.
   * @returns Resolves once the file is written.
   */
  private async _writeIndex(index: Record<string, string>): Promise<void> {
    await this.textFiles.writeFile(this._indexUri, JSON.stringify(index, null, 2));
  }

  /**
   * Persists a script's original content using a Git-style content-addressable store.
   * The object file is only written when the SHA1 is not yet present (deduplication).
   * @param localUri - The downloaded script's file.
   * @param content - The script's source code on the server.
   * @returns Resolves once the object and the index are written.
   */
  private async _persistOriginal(localUri: Uri, content: string): Promise<void> {
    const sha1 = this._computeSha1(content);
    const objectUri = this._objectUri(sha1);

    if (!(await this.textFiles.exists(objectUri))) {
      await this.textFiles.writeFile(objectUri, content);
    }

    const relativePath = localUri.path.slice(this._workspaceRoot.path.length);
    const index = await this._readIndex();
    index[relativePath] = sha1;
    await this._writeIndex(index);
  }

  private async _refresh(): Promise<void> {
    const trackedUris = this.scmTextDocumentContentProvider.getTrackedUris();
    const resourceStates: SourceControlResourceState[] = [];

    for (const localUri of trackedUris) {
      const originalContent = this.scmTextDocumentContentProvider.getOriginalContent(localUri);
      const localContent = await this.textFiles.readFile(localUri);

      // Only surface the file if its local content differs from the server original
      if (localContent === undefined || localContent === originalContent) {
        continue;
      }

      const originalUri = this.scmTextDocumentContentProvider.toOriginalUri(localUri);

      resourceStates.push({
        resourceUri: localUri,
        command: {
          title: "Show Changes",
          command: "vscode.diff",
          arguments: [originalUri, localUri, `${this._getFilename(localUri)} (SuperOffice)`],
        },
        decorations: {
          strikeThrough: false,
          tooltip: "Modified locally",
        },
      });
    }

    this._changesGroup.resourceStates = resourceStates;
    this._sourceControl.count = resourceStates.length;
  }

  private _getFilename(uri: Uri): string {
    return uri.path.split("/").pop() ?? uri.path;
  }
}
