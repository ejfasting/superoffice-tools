import type { EndpointGroup } from "../shared/webapiTester/apiEndpoints";
import { EXPLORER_IDLE, EXPLORER_LOADING } from "../shared/explorer/explorerData";
import type {
  ExplorerState,
  ExtraTable,
  ScriptFolder,
  ScriptFolderEntry,
  ScriptInfo,
  ScriptTreeEntry,
} from "../shared/explorer/explorerData";
import { errorSentence } from "../shared/errors";
import { buildScriptTree, findFolderById, scriptsInFolder } from "../shared/explorer/scriptTree";
import type { IHttpService } from "./httpService";

/** Something that can be disposed. Matches `vscode.Disposable`, without depending on `vscode`. */
export interface DisposableLike {
  dispose(): void;
}

/** Listener for {@link ExplorerStore.onDidChange}. */
export type ExplorerStateListener = (state: ExplorerState) => void;

/** Loads the WebAPI endpoints for the API tab. */
export type EndpointLoader = () => Promise<readonly EndpointGroup[]>;

/** Holds what the explorer shows, and tells listeners when it changes. */
export interface IExplorerStore {
  /** What the explorer shows now. */
  readonly state: ExplorerState;

  /**
   * Subscribes to state changes.
   * @param listener - Called with the new state after every change.
   * @returns A disposable that unsubscribes the listener.
   */
  onDidChange(listener: ExplorerStateListener): DisposableLike;

  /**
   * Fetches scripts, extra tables and endpoints. Each part updates the state on its own, so one
   * failure does not hide the others.
   * @returns Resolves when every fetch has finished.
   */
  load(): Promise<void>;

  /**
   * Forgets all data, for example after signing out.
   */
  clear(): void;

  /**
   * Finds a loaded script by its primary key.
   * @param primaryKey - The script's primary key.
   * @returns The script, or `undefined` if it is not loaded.
   */
  findScript(primaryKey: number): ScriptInfo | undefined;

  /**
   * Lists the scripts the tree shows inside a folder or any of its subfolders.
   * @param folderPath - Path of the folder in the tree, for example `#Scripts/Customer/Hooks`.
   * @returns The scripts below that folder, or none when the tree has no such folder.
   */
  scriptsInFolder(folderPath: string): ScriptInfo[];

  /**
   * Finds a folder of the script tree by its SuperOffice ID.
   * @param hierarchyId - The folder's ID; -1 is the `#Scripts` root.
   * @returns The folder, or `undefined` when the tree has none with that ID.
   */
  findFolder(hierarchyId: number): ScriptFolderEntry | undefined;

  /**
   * Finds a loaded extra table by name.
   * @param name - The table name.
   * @returns The table, or `undefined` if it is not loaded.
   */
  findExtraTable(name: string): ExtraTable | undefined;
}

/**
 * Holds the scripts and extra tables fetched from SuperOffice and the WebAPI endpoints, and tells
 * listeners when they change. The explorer webview renders this state; commands look scripts up
 * here by primary key. It does not import `vscode`, so it can be unit tested.
 */
export class ExplorerStore implements IExplorerStore, DisposableLike {
  private readonly listeners = new Set<ExplorerStateListener>();

  private currentState: ExplorerState = EXPLORER_IDLE;
  private scripts: readonly ScriptInfo[] = [];
  private scriptTree: readonly ScriptTreeEntry[] = [];
  private extraTables: readonly ExtraTable[] = [];
  /** Increases on every load or clear, so a slow load cannot overwrite a newer one. */
  private generation = 0;

  /**
   * @param httpService - Fetches scripts, script folders and extra tables.
   * @param loadEndpoints - Loads the WebAPI endpoints.
   */
  constructor(
    private readonly httpService: IHttpService,
    private readonly loadEndpoints: EndpointLoader,
  ) {}

  get state(): ExplorerState {
    return this.currentState;
  }

  public onDidChange(listener: ExplorerStateListener): DisposableLike {
    this.listeners.add(listener);
    return { dispose: () => this.listeners.delete(listener) };
  }

  public async load(): Promise<void> {
    const generation = ++this.generation;
    this.setState(EXPLORER_LOADING);

    await Promise.all([
      this.loadPart(generation, "scripts", this.fetchScripts(), ([folders, scripts]) => {
        this.scripts = scripts;
        this.scriptTree = buildScriptTree(folders, scripts);
        return { scripts: { status: "loaded", data: this.scriptTree } };
      }),
      this.loadPart(generation, "extraTables", this.httpService.getExtraTables(), (tables) => {
        this.extraTables = tables;
        return { extraTables: { status: "loaded", data: tables } };
      }),
      this.loadPart(generation, "endpoints", this.loadEndpoints(), (groups) => ({
        endpoints: { status: "loaded", data: groups },
      })),
    ]);
  }

  public clear(): void {
    this.generation++;
    this.scripts = [];
    this.scriptTree = [];
    this.extraTables = [];
    this.setState(EXPLORER_IDLE);
  }

  public findScript(primaryKey: number): ScriptInfo | undefined {
    return this.scripts.find((script) => script.primaryKey === primaryKey);
  }

  public scriptsInFolder(folderPath: string): ScriptInfo[] {
    return scriptsInFolder(this.scriptTree, folderPath);
  }

  public findFolder(hierarchyId: number): ScriptFolderEntry | undefined {
    return findFolderById(this.scriptTree, hierarchyId);
  }

  public findExtraTable(name: string): ExtraTable | undefined {
    return this.extraTables.find((table) => table.name === name);
  }

  public dispose(): void {
    this.listeners.clear();
  }

  /**
   * Fetches the folders and the scripts that the Scripts tab needs together.
   * @returns The folders and the scripts; fails when either fetch fails.
   */
  private fetchScripts(): Promise<[ScriptFolder[], ScriptInfo[]]> {
    return Promise.all([this.httpService.getScriptFolders(), this.httpService.fetchAllScripts()]);
  }

  /**
   * Waits for one part and puts it, or its error, in the state. Does nothing if a newer load or a
   * clear has started meanwhile, so stale data is never kept.
   * @param generation - The load this part belongs to.
   * @param key - Which part of the state shows the error if the fetch fails.
   * @param fetching - The pending fetch.
   * @param onLoaded - Keeps what lookups need and returns the state change. Only called for the current load.
   */
  private async loadPart<T>(
    generation: number,
    key: keyof ExplorerState,
    fetching: Promise<T>,
    onLoaded: (data: T) => Partial<ExplorerState>,
  ): Promise<void> {
    let data: T;
    try {
      data = await fetching;
    } catch (error) {
      if (generation === this.generation) {
        this.setState({
          ...this.currentState,
          [key]: { status: "error", message: errorSentence(error) },
        });
      }
      return;
    }
    if (generation === this.generation) {
      this.setState({ ...this.currentState, ...onLoaded(data) });
    }
  }

  private setState(state: ExplorerState): void {
    this.currentState = state;
    this.listeners.forEach((listener) => listener(state));
  }
}
