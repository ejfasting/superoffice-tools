import { describe, expect, it } from "vite-plus/test";
import type { CRMScriptEntity } from "@superoffice/webapi";
import { ExplorerStore } from "../src/services/explorerStore";
import type { IHttpService } from "../src/services/httpService";
import type { EndpointGroup } from "../src/shared/webapiTester/apiEndpoints";
import type {
  ExplorerState,
  ExtraTable,
  ScriptFolder,
  ScriptInfo,
} from "../src/shared/explorer/explorerData";
import { folder, script } from "./helpers/scripts";

interface Deferred<T> {
  readonly promise: Promise<T>;
  resolve(value: T): void;
  reject(error: unknown): void;
}

function deferred<T>(): Deferred<T> {
  let resolve: (value: T) => void = () => undefined;
  let reject: (error: unknown) => void = () => undefined;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** An HTTP service whose responses the test settles by hand, one pair per load. */
class FakeHttpService implements IHttpService {
  readonly scriptCalls: Deferred<ScriptInfo[]>[] = [];
  readonly tableCalls: Deferred<ExtraTable[]>[] = [];
  // What every folder fetch returns; a test replaces it to return folders or fail.
  folders: () => Promise<ScriptFolder[]> = () => Promise.resolve([]);

  fetchAllScripts(): Promise<ScriptInfo[]> {
    const call = deferred<ScriptInfo[]>();
    this.scriptCalls.push(call);
    return call.promise;
  }

  getScriptFolders(): Promise<ScriptFolder[]> {
    return this.folders();
  }

  getExtraTables(): Promise<ExtraTable[]> {
    const call = deferred<ExtraTable[]>();
    this.tableCalls.push(call);
    return call.promise;
  }

  getScriptEntity(): Promise<CRMScriptEntity> {
    return Promise.reject(new Error("not used"));
  }

  createDefaultScriptEntity(): Promise<CRMScriptEntity> {
    return Promise.reject(new Error("not used"));
  }

  saveScriptEntity(): Promise<CRMScriptEntity> {
    return Promise.reject(new Error("not used"));
  }

  patchScriptEntity(): Promise<CRMScriptEntity> {
    return Promise.reject(new Error("not used"));
  }

  patchScriptSource(): Promise<CRMScriptEntity> {
    return Promise.reject(new Error("not used"));
  }
}

const TABLE: ExtraTable = { name: "y_car", fields: [] };

const GROUPS: readonly EndpointGroup[] = [
  {
    name: "Contact",
    endpoints: [{ id: "c1", method: "get", path: "/api/v1/Contact", summary: "" }],
  },
];

const loadEndpoints = (): Promise<readonly EndpointGroup[]> => Promise.resolve(GROUPS);

describe("ExplorerStore", () => {
  it("shows loading, then each part as it arrives", async () => {
    const http = new FakeHttpService();
    const store = new ExplorerStore(http, loadEndpoints);
    const states: ExplorerState[] = [];
    store.onDidChange((state) => states.push(state));

    const load = store.load();
    expect(store.state).toEqual({
      scripts: { status: "loading" },
      extraTables: { status: "loading" },
      endpoints: { status: "loading" },
    });

    http.tableCalls[0]?.resolve([TABLE]);
    http.scriptCalls[0]?.resolve([script(1, "SendMail", "Customer")]);
    await load;

    expect(store.state.extraTables).toEqual({ status: "loaded", data: [TABLE] });
    expect(store.state.scripts.status).toBe("loaded");
    expect(store.findScript(1)?.name).toBe("SendMail");
    expect(store.findExtraTable("y_car")).toBe(TABLE);
    expect(store.state.endpoints).toEqual({ status: "loaded", data: GROUPS });
    expect(states).toHaveLength(4);
  });

  it("keeps one part when the other fails", async () => {
    const http = new FakeHttpService();
    const store = new ExplorerStore(http, loadEndpoints);

    const load = store.load();
    http.scriptCalls[0]?.reject(
      new Error("You are not signed in to SuperOffice. Sign in to continue."),
    );
    http.tableCalls[0]?.resolve([TABLE]);
    await load;

    expect(store.state).toEqual({
      scripts: {
        status: "error",
        message: "You are not signed in to SuperOffice. Sign in to continue.",
      },
      extraTables: { status: "loaded", data: [TABLE] },
      endpoints: { status: "loaded", data: GROUPS },
    });
  });

  it("places scripts in the fetched folders and lists a folder's scripts from the tree", async () => {
    const http = new FakeHttpService();
    http.folders = () => Promise.resolve([folder(10, "Customer"), folder(11, "Hooks", 10)]);
    const store = new ExplorerStore(http, loadEndpoints);

    const load = store.load();
    http.scriptCalls[0]?.resolve([script(1, "SendMail", "elsewhere", 11)]);
    http.tableCalls[0]?.resolve([]);
    await load;

    expect(store.scriptsInFolder("#Scripts/Customer").map((s) => s.name)).toEqual(["SendMail"]);
  });

  it("shows the scripts error when the folders cannot be fetched", async () => {
    const http = new FakeHttpService();
    http.folders = () => Promise.reject(new Error("No access to script folders."));
    const store = new ExplorerStore(http, loadEndpoints);

    const load = store.load();
    http.scriptCalls[0]?.resolve([script(1, "SendMail")]);
    http.tableCalls[0]?.resolve([]);
    await load;

    expect(store.state.scripts).toEqual({
      status: "error",
      message: "No access to script folders.",
    });
  });

  it("ignores a load that finishes after clear", async () => {
    const http = new FakeHttpService();
    const store = new ExplorerStore(http, loadEndpoints);

    const load = store.load();
    store.clear();
    http.scriptCalls[0]?.resolve([script(1, "Old")]);
    http.tableCalls[0]?.resolve([TABLE]);
    await load;

    expect(store.state).toEqual({
      scripts: { status: "idle" },
      extraTables: { status: "idle" },
      endpoints: { status: "idle" },
    });
    expect(store.findScript(1)).toBeUndefined();
    expect(store.findExtraTable("y_car")).toBeUndefined();
  });

  it("ignores an older load that finishes after a newer one", async () => {
    const http = new FakeHttpService();
    const store = new ExplorerStore(http, loadEndpoints);

    const first = store.load();
    const second = store.load();
    http.scriptCalls[1]?.resolve([script(2, "New")]);
    http.tableCalls[1]?.resolve([]);
    await second;
    http.scriptCalls[0]?.resolve([script(1, "Old")]);
    http.tableCalls[0]?.resolve([TABLE]);
    await first;

    expect(store.findScript(2)?.name).toBe("New");
    expect(store.findScript(1)).toBeUndefined();
    expect(store.state.extraTables).toEqual({ status: "loaded", data: [] });
  });

  it("stops notifying a listener once it is disposed", () => {
    const store = new ExplorerStore(new FakeHttpService(), loadEndpoints);
    let calls = 0;
    const subscription = store.onDidChange(() => calls++);

    store.clear();
    subscription.dispose();
    store.clear();

    expect(calls).toBe(1);
  });
});
