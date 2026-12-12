import {
  CancellationToken,
  Disposable,
  Event,
  EventEmitter,
  TextDocumentContentProvider,
  Uri,
} from "vscode";
import type { IConflictSnapshotStore } from "../services/conflictSnapshotStore";
import { REMOTE_SCHEME } from "../shared/explorer/conflictDiff";

/**
 * The URI of a file's conflict snapshot, for the left side of a conflict diff.
 * @param file - The local file.
 * @returns The same path under the `superoffice-remote` scheme.
 */
export function remoteUriOf(file: Uri): Uri {
  return file.with({ scheme: REMOTE_SCHEME });
}

/**
 * Serves conflict snapshots under the `superoffice-remote` scheme, read-only, so VS Code can diff
 * them against the local files. It holds no content itself: it asks the snapshot store.
 */
export class RemoteVersionProvider implements TextDocumentContentProvider, Disposable {
  private readonly _onDidChange = new EventEmitter<Uri>();
  private readonly storeListener: Disposable;
  public readonly onDidChange: Event<Uri> = this._onDidChange.event;

  /**
   * @param snapshots - Keeps the snapshots and tells when one is refreshed.
   */
  constructor(private readonly snapshots: IConflictSnapshotStore) {
    this.storeListener = snapshots.onDidChangeSnapshot((file) =>
      this._onDidChange.fire(remoteUriOf(file)),
    );
  }

  public provideTextDocumentContent(uri: Uri, _token: CancellationToken): string {
    return this.snapshots.getSnapshot(uri) ?? "";
  }

  public dispose(): void {
    this.storeListener.dispose();
    this._onDidChange.dispose();
  }
}
