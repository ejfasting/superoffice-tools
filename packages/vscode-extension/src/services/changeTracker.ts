import { Disposable, Event, EventEmitter, FileSystemWatcher, Uri, workspace } from "vscode";
import { toChangedScriptItem } from "../shared/explorer/changedScripts";
import type { ChangedScriptItem } from "../shared/explorer/changedScripts";
import { SCRIPT_FILE_GLOB } from "../shared/explorer/scriptFilePath";
import { indexKeyOf } from "../shared/explorer/scriptIndex";
import type { ScriptLink } from "../shared/explorer/scriptIndex";
import type { IScriptOriginalStore } from "./scriptOriginalStore";
import type { ITextFileService } from "./textFileService";

/** How long to wait after a file event before comparing again, so a burst of events counts once. */
const REFRESH_DELAY_MS = 300;

/** A downloaded script whose local file differs from the SuperOffice version stored at download. */
export interface ChangedScript extends ChangedScriptItem {
  /** The local file. */
  readonly fileUri: Uri;
  /** Where the script came from in SuperOffice, or `undefined` when its index entry does not say. */
  readonly link: ScriptLink | undefined;
}

/** A tracked file's stored SuperOffice version and where the script came from. */
interface TrackedVersion {
  readonly content: string;
  readonly link: ScriptLink | undefined;
}

/**
 * What the diff provider needs from whoever keeps the SuperOffice versions of downloaded scripts.
 * A role, not a service: {@link ChangeTracker} fills it for `OriginalVersionProvider`.
 */
export interface OriginalContentSource {
  /** Fires with the downloaded file whose stored version changed. */
  readonly onDidChangeOriginal: Event<Uri>;

  /**
   * Gives the SuperOffice version stored for a downloaded file.
   * @param file - The downloaded file, or its `superoffice-original` URI.
   * @returns The stored source code, or `undefined` when the file is not tracked.
   */
  getOriginalContent(file: Uri): string | undefined;
}

/** Tracks downloaded scripts and which of them were changed locally, for the explorer's Changes tab. */
export interface IChangeTracker {
  /** Fires after the list of changed scripts has been computed again. */
  readonly onDidChangeChanges: Event<void>;

  /**
   * Lists the downloaded scripts whose local file differs from the stored SuperOffice version.
   * @returns The changed scripts, sorted by path; empty before the first comparison.
   */
  getChangedScripts(): readonly ChangedScript[];

  /**
   * Finds a changed script by its workspace-relative path.
   * @param path - The path, as {@link ChangedScriptItem.path} gives it.
   * @returns The script, or `undefined` when no changed script has that path.
   */
  findChangedScript(path: string): ChangedScript | undefined;

  /**
   * Finds a downloaded file and where it came from, whether or not it is changed now, for example
   * after the user made it equal to the stored version again while merging a conflict.
   * @param file - The downloaded file.
   * @returns The script in the same shape as a changed one, or `undefined` when the file is not
   * tracked.
   */
  findTrackedScript(file: Uri): ChangedScript | undefined;

  /**
   * Gives the SuperOffice version stored for a downloaded file.
   * @param file - The downloaded file.
   * @returns The stored source code, or `undefined` when the file is not tracked.
   */
  getOriginalContent(file: Uri): string | undefined;

  /**
   * Loads the stored versions from disk and compares them with the local files. Called once on
   * activation.
   * @returns Resolves once the first list of changed scripts is ready.
   */
  initialize(): Promise<void>;

  /**
   * Stores a script's SuperOffice version, in memory and on disk, so later local edits show as
   * changes. Called right after a script is downloaded and written.
   * @param file - The downloaded file.
   * @param originalContent - The script's source code in SuperOffice.
   * @param link - Where the script came from, or `undefined` when that is not known.
   * @returns Resolves once the version is stored.
   * @throws FileSystemError when the version cannot be written.
   */
  trackScript(file: Uri, originalContent: string, link: ScriptLink | undefined): Promise<void>;

  /**
   * Overwrites the local file with its stored SuperOffice version, like `git checkout -- <file>`.
   * @param file - The downloaded file.
   * @returns Resolves once the file is written; nothing happens for a file that is not tracked.
   * @throws FileSystemError when the file cannot be written.
   */
  discardChanges(file: Uri): Promise<void>;
}

/**
 * Keeps the SuperOffice version of each downloaded script in memory (stored on disk by
 * {@link IScriptOriginalStore}), watches the script files, and works out which differ from it.
 */
export class ChangeTracker implements IChangeTracker, OriginalContentSource, Disposable {
  /** The stored versions, keyed by {@link fileKey}. */
  private readonly originals = new Map<string, TrackedVersion>();
  private changedScripts: readonly ChangedScript[] = [];
  private readonly watcher: FileSystemWatcher;
  private readonly disposables: Disposable[] = [];
  private refreshTimer: ReturnType<typeof setTimeout> | undefined;
  /** Counts started refreshes, so a slower, older one does not publish over a newer one. */
  private refreshGeneration = 0;
  private readonly _onDidChangeChanges = new EventEmitter<void>();
  private readonly _onDidChangeOriginal = new EventEmitter<Uri>();

  public readonly onDidChangeChanges: Event<void> = this._onDidChangeChanges.event;
  public readonly onDidChangeOriginal: Event<Uri> = this._onDidChangeOriginal.event;

  /**
   * Starts watching the script files in the workspace folder.
   * @param textFiles - Reads the local files and writes them back on discard.
   * @param store - Keeps the stored versions on disk.
   * @param workspaceRoot - The workspace folder that holds the downloaded scripts.
   */
  constructor(
    private readonly textFiles: ITextFileService,
    private readonly store: IScriptOriginalStore,
    private readonly workspaceRoot: Uri,
  ) {
    this.watcher = workspace.createFileSystemWatcher(SCRIPT_FILE_GLOB);
    this.disposables.push(
      this.watcher.onDidChange(() => this.scheduleRefresh()),
      this.watcher.onDidCreate(() => this.scheduleRefresh()),
      this.watcher.onDidDelete(() => this.scheduleRefresh()),
      this.watcher,
      this._onDidChangeChanges,
      this._onDidChangeOriginal,
    );
  }

  public getChangedScripts(): readonly ChangedScript[] {
    return this.changedScripts;
  }

  public findChangedScript(path: string): ChangedScript | undefined {
    return this.changedScripts.find((script) => script.path === path);
  }

  public findTrackedScript(file: Uri): ChangedScript | undefined {
    const key = fileKey(file);
    const tracked = this.originals.get(key);
    return tracked && this.toScript(Uri.parse(key), tracked.link);
  }

  public getOriginalContent(file: Uri): string | undefined {
    return this.originals.get(fileKey(file))?.content;
  }

  public async initialize(): Promise<void> {
    for (const { file, content, link } of await this.store.readAll()) {
      this.originals.set(fileKey(file), { content, link });
      // A diff restored with the window may already be open, showing nothing until told.
      this._onDidChangeOriginal.fire(file);
    }
    await this.refresh();
  }

  public async trackScript(
    file: Uri,
    originalContent: string,
    link: ScriptLink | undefined,
  ): Promise<void> {
    this.originals.set(fileKey(file), { content: originalContent, link });
    this._onDidChangeOriginal.fire(file);
    await this.store.save(file, originalContent, link);
    // The download also wrote the file, so the watcher's event joins this one refresh.
    this.scheduleRefresh();
  }

  public async discardChanges(file: Uri): Promise<void> {
    const original = this.getOriginalContent(file);
    if (original === undefined) {
      return;
    }
    await this.textFiles.writeFile(file, original);
    this.scheduleRefresh();
  }

  public dispose(): void {
    if (this.refreshTimer) {
      clearTimeout(this.refreshTimer);
    }
    this.disposables.forEach((disposable) => disposable.dispose());
  }

  private scheduleRefresh(): void {
    if (this.refreshTimer) {
      clearTimeout(this.refreshTimer);
    }
    this.refreshTimer = setTimeout(() => void this.refresh(), REFRESH_DELAY_MS);
  }

  /**
   * Describes a tracked file as the Changes tab and the upload commands see it.
   * @param fileUri - The file, as a local file.
   * @param link - Where the script came from, or `undefined` when its index entry does not say.
   * @returns The script.
   */
  private toScript(fileUri: Uri, link: ScriptLink | undefined): ChangedScript {
    const relativePath = indexKeyOf(this.workspaceRoot.path, fileUri.path);
    return { ...toChangedScriptItem(relativePath, link !== undefined), fileUri, link };
  }

  /** Compares every tracked file with its stored version and publishes the changed ones. */
  private async refresh(): Promise<void> {
    const generation = ++this.refreshGeneration;
    const changed: ChangedScript[] = [];
    for (const [key, { content, link }] of this.originals) {
      const fileUri = Uri.parse(key);
      const local = await this.textFiles.readFile(fileUri);
      // A file deleted locally is not listed: there is nothing to diff or discard into.
      if (local === undefined || local === content) {
        continue;
      }
      changed.push(this.toScript(fileUri, link));
    }
    if (generation !== this.refreshGeneration) {
      return;
    }
    this.changedScripts = changed.sort((a, b) => a.path.localeCompare(b.path));
    this._onDidChangeChanges.fire();
  }
}

/**
 * The key of a downloaded file in the map of stored versions: its URI as a local file, so the
 * `superoffice-original` URI of the same path finds it too.
 * @param file - The downloaded file, or its `superoffice-original` URI.
 * @returns The key.
 */
function fileKey(file: Uri): string {
  return file.with({ scheme: "file" }).toString();
}
