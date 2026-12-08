import type { EndpointGroup } from "../shared/apiEndpoints";
import type { ExplorerState, ExtraTable, LoadState, ScriptInfo } from "../shared/explorerData";
import { errorMessage } from "../shared/errors";
import { buildScriptTree } from "../shared/scriptTree";
import type { IHttpService } from "./httpService";

/** Something that can be disposed. Matches `vscode.Disposable`, without depending on `vscode`. */
export interface DisposableLike {
  dispose(): void;
}

/** Listener for {@link ExplorerStore.onDidChange}. */
export type ExplorerStateListener = (state: ExplorerState) => void;

/** Loads the WebAPI endpoints for the API tab. */
export type EndpointLoader = () => Promise<readonly EndpointGroup[]>;

/** The data a part of the state holds once loaded, for example the script tree for `scripts`. */
type LoadedData<K extends keyof ExplorerState> =
  ExplorerState[K] extends LoadState<infer T> ? T : never;

const IDLE: ExplorerState = {
  scripts: { status: "idle" },
  extraTables: { status: "idle" },
  endpoints: { status: "idle" },
};

const LOADING: ExplorerState = {
  scripts: { status: "loading" },
  extraTables: { status: "loading" },
  endpoints: { status: "loading" },
};

/**
 * Holds the scripts and extra tables fetched from SuperOffice and the WebAPI endpoints, and tells
 * listeners when they change. The explorer webview renders this state; commands look scripts up
 * here by primary key. It does not import `vscode`, so it can be unit tested.
 */
export class ExplorerStore implements DisposableLike {
  private readonly listeners = new Set<ExplorerStateListener>();

  private currentState: ExplorerState = IDLE;
  private scripts: readonly ScriptInfo[] = [];
  private extraTables: readonly ExtraTable[] = [];
  /** Increases on every load or clear, so a slow load cannot overwrite a newer one. */
  private generation = 0;

  /**
   * @param httpService - Fetches scripts and extra tables.
   * @param loadEndpoints - Loads the WebAPI endpoints.
   */
  constructor(
    private readonly httpService: IHttpService,
    private readonly loadEndpoints: EndpointLoader,
  ) {}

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
   * Fetches scripts, extra tables and endpoints. Each part updates the state on its own, so one
   * failure does not hide the others.
   * @returns Resolves when every fetch has finished.
   */
  public async load(): Promise<void> {
    const generation = ++this.generation;
    this.setState(LOADING);

    await Promise.all([
      this.loadPart(generation, "scripts", this.httpService.fetchAllScripts(), (scripts) => {
        this.scripts = scripts;
        return buildScriptTree(scripts);
      }),
      this.loadPart(generation, "extraTables", this.httpService.getExtraTables(), (tables) => {
        this.extraTables = tables;
        return tables;
      }),
      this.loadPart(generation, "endpoints", this.loadEndpoints(), (groups) => groups),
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

  /**
   * Waits for one part and puts it, or its error, in the state. Does nothing if a newer load or a
   * clear has started meanwhile, so stale data is never kept.
   * @param generation - The load this part belongs to.
   * @param key - Which part of the state.
   * @param fetching - The pending fetch.
   * @param commit - Keeps what lookups need and gives the data for the state. Only called for the current load.
   */
  private async loadPart<K extends keyof ExplorerState, T>(
    generation: number,
    key: K,
    fetching: Promise<T>,
    commit: (data: T) => LoadedData<K>,
  ): Promise<void> {
    let fetched:
      | { readonly ok: true; readonly data: T }
      | { readonly ok: false; readonly error: unknown };
    try {
      fetched = { ok: true, data: await fetching };
    } catch (error) {
      fetched = { ok: false, error };
    }
    if (generation !== this.generation) {
      return;
    }
    const part: LoadState<LoadedData<K>> = fetched.ok
      ? { status: "loaded", data: commit(fetched.data) }
      : { status: "error", message: errorMessage(fetched.error) };
    this.setState({ ...this.currentState, [key]: part });
  }

  private setState(state: ExplorerState): void {
    this.currentState = state;
    this.listeners.forEach((listener) => listener(state));
  }
}
