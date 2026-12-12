import {
  CancellationToken,
  Disposable,
  Event,
  EventEmitter,
  TextDocumentContentProvider,
  Uri,
} from "vscode";
import type { OriginalContentSource } from "../services/changeTracker";

/** URI scheme for the SuperOffice version of a downloaded script, shown on the left of a diff. */
export const ORIGINAL_SCHEME = "superoffice-original";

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
    return this.source.getOriginalContent(uri) ?? "";
  }

  public dispose(): void {
    this.sourceListener.dispose();
    this._onDidChange.dispose();
  }
}
