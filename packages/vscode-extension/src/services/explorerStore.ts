import type { ExplorerState, ExtraTable, ScriptInfo } from "../shared/explorerData";
import { buildScriptTree } from "../shared/scriptTree";
import type { IHttpService } from "./httpService";

/** Something that can be disposed. Matches `vscode.Disposable`, without depending on `vscode`. */
export interface DisposableLike {
  dispose(): void;
}

/** Listener for {@link ExplorerStore.onDidChange}. */
export type ExplorerStateListener = (state: ExplorerState) => void;

const IDLE: ExplorerState = { scripts: { status: "idle" }, extraTables: { status: "idle" } };

/**
 * Holds the scripts and extra tables fetched from SuperOffice, and tells listeners when they change.
 * The explorer webview renders this state; commands look scripts up here by primary key.
 * It does not import `vscode`, so it can be unit tested.
 */
export class ExplorerStore implements DisposableLike {
  private readonly listeners = new Set<ExplorerStateListener>();

  private currentState: ExplorerState = IDLE;
  private scripts: readonly ScriptInfo[] = [];
  private extraTables: readonly ExtraTable[] = [];
  /** Increases on every load or clear, so a slow load cannot overwrite a newer one. */
  private generation = 0;

  constructor(private readonly httpService: IHttpService) {}

  get state(): ExplorerState {
    return this.currentState;
  }

  /**
   * Subscribes to state changes.
   * @param listener - Called with the new state after every change.
   * @returns A disposable that unsubscribes the listener.
   */
  public onDidChange(listener: ExplorerStateListener): DisposableLike {
    this.listeners.add(listener);
    return { dispose: () => this.listeners.delete(listener) };
  }

  /**
   * Fetches scripts and extra tables. Each part updates the state on its own, so one failure does not hide the other.
   * @returns Resolves when both fetches have finished.
   */
  public async load(): Promise<void> {
    const generation = ++this.generation;
    this.setState({ scripts: { status: "loading" }, extraTables: { status: "loading" } });

    await Promise.all([
      this.httpService.fetchAllScripts().then(
        (scripts) => {
          if (generation !== this.generation) {
            return;
          }
          this.scripts = scripts;
          this.setState({
            ...this.currentState,
            scripts: { status: "loaded", data: buildScriptTree(scripts) },
          });
        },
        (error: unknown) => {
          if (generation === this.generation) {
            this.setState({ ...this.currentState, scripts: errorState(error) });
          }
        },
      ),
      this.httpService.getExtraTables().then(
        (extraTables) => {
          if (generation !== this.generation) {
            return;
          }
          this.extraTables = extraTables;
          this.setState({
            ...this.currentState,
            extraTables: { status: "loaded", data: extraTables },
          });
        },
        (error: unknown) => {
          if (generation === this.generation) {
            this.setState({ ...this.currentState, extraTables: errorState(error) });
          }
        },
      ),
    ]);
  }

  /**
   * Forgets all data, for example after signing out.
   */
  public clear(): void {
    this.generation++;
    this.scripts = [];
    this.extraTables = [];
    this.setState(IDLE);
  }

  /**
   * Finds a loaded script by its primary key.
   * @param primaryKey - The script's primary key.
   * @returns The script, or `undefined` if it is not loaded.
   */
  public findScript(primaryKey: number): ScriptInfo | undefined {
    return this.scripts.find((script) => script.primaryKey === primaryKey);
  }

  /**
   * Lists all loaded scripts.
   * @returns The scripts.
   */
  public allScripts(): readonly ScriptInfo[] {
    return this.scripts;
  }

  /**
   * Finds a loaded extra table by name.
   * @param name - The table name.
   * @returns The table, or `undefined` if it is not loaded.
   */
  public findExtraTable(name: string): ExtraTable | undefined {
    return this.extraTables.find((table) => table.name === name);
  }

  public dispose(): void {
    this.listeners.clear();
  }

  private setState(state: ExplorerState): void {
    this.currentState = state;
    this.listeners.forEach((listener) => listener(state));
  }
}

function errorState(error: unknown): { readonly status: "error"; readonly message: string } {
  return { status: "error", message: error instanceof Error ? error.message : String(error) };
}
