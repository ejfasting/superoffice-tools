import { Disposable, Event, EventEmitter, Uri } from "vscode";

/**
 * Keeps, in memory only, the SuperOffice code fetched when an upload found a conflict: the
 * "conflict snapshot" the conflict diff shows, and the only version Force Upload may overwrite.
 */
export interface IConflictSnapshotStore {
  /** Fires with the local file whose snapshot was set, so an open conflict diff updates. */
  readonly onDidChangeSnapshot: Event<Uri>;

  /**
   * Gives the snapshot of a file.
   * @param file - The local file, or its `superoffice-remote` URI.
   * @returns The SuperOffice code, or `undefined` when there is none.
   */
  getSnapshot(file: Uri): string | undefined;

  /**
   * Sets or refreshes the snapshot of a file.
   * @param file - The local file.
   * @param source - The SuperOffice code just fetched.
   */
  setSnapshot(file: Uri, source: string): void;

  /**
   * Forgets the snapshot of a file, after it was overwritten. An open diff keeps what it shows.
   * @param file - The local file.
   */
  clearSnapshot(file: Uri): void;
}

/** Keeps the conflict snapshots in a map. */
export class ConflictSnapshotStore implements IConflictSnapshotStore, Disposable {
  private readonly snapshots = new Map<string, string>();
  private readonly _onDidChangeSnapshot = new EventEmitter<Uri>();
  public readonly onDidChangeSnapshot: Event<Uri> = this._onDidChangeSnapshot.event;

  public getSnapshot(file: Uri): string | undefined {
    return this.snapshots.get(snapshotKey(file));
  }

  public setSnapshot(file: Uri, source: string): void {
    this.snapshots.set(snapshotKey(file), source);
    this._onDidChangeSnapshot.fire(file);
  }

  public clearSnapshot(file: Uri): void {
    this.snapshots.delete(snapshotKey(file));
  }

  public dispose(): void {
    this._onDidChangeSnapshot.dispose();
  }
}

/**
 * The key of a file in the map: its URI as a local file, so the `superoffice-remote` URI of the
 * same path finds it too.
 * @param file - The local file, or its `superoffice-remote` URI.
 * @returns The key.
 */
function snapshotKey(file: Uri): string {
  return file.with({ scheme: "file" }).toString();
}
