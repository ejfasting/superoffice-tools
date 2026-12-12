import {
  CancellationToken,
  Disposable,
  Event,
  EventEmitter,
  TextDocumentContentProvider,
  Uri,
} from "vscode";

/** URI scheme for the SuperOffice version of a downloaded script, shown on the left of a diff. */
export const ORIGINAL_SCHEME = "superoffice-original";

/** What the provider needs from whoever keeps the SuperOffice versions of downloaded scripts. */
export interface OriginalContentSource {
  /** Fires with the downloaded file whose stored version changed. */
  readonly onDidChangeOriginal: Event<Uri>;

  /**
   * Gives the SuperOffice version stored for a downloaded file.
   * @param file - The downloaded file.
   * @returns The stored source code, or `undefined` when the file is not tracked.
   */
  getOriginalContent(file: Uri): string | undefined;
}

/**
 * The URI of a downloaded file's SuperOffice version, for the left side of a diff.
 * @param file - The downloaded file.
 * @returns The same path under the `superoffice-original` scheme.
 */
export function originalUriOf(file: Uri): Uri {
  return file.with({ scheme: ORIGINAL_SCHEME });
}

/**
 * Serves the SuperOffice versions of downloaded scripts under the `superoffice-original` scheme, so
 * VS Code can diff them against the local files. It holds no content itself: it asks the source.
 */
export class OriginalVersionProvider implements TextDocumentContentProvider, Disposable {
  private readonly _onDidChange = new EventEmitter<Uri>();
  private readonly sourceListener: Disposable;
  public readonly onDidChange: Event<Uri> = this._onDidChange.event;

  /**
   * @param source - Keeps the stored versions and tells when one changes.
   */
  constructor(private readonly source: OriginalContentSource) {
    this.sourceListener = source.onDidChangeOriginal((file) =>
      this._onDidChange.fire(originalUriOf(file)),
    );
  }

  public provideTextDocumentContent(uri: Uri, _token: CancellationToken): string {
    // Downloaded scripts are local files; see originalUriOf for the way back.
    return this.source.getOriginalContent(uri.with({ scheme: "file" })) ?? "";
  }

  public dispose(): void {
    this.sourceListener.dispose();
    this._onDidChange.dispose();
  }
}
