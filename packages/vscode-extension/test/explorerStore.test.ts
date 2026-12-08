import { describe, expect, it } from "vite-plus/test";
import type { CRMScriptEntity } from "@superoffice/webapi";
import { ExplorerStore } from "../src/services/explorerStore";
import type { IHttpService } from "../src/services/httpService";
import type { EndpointGroup } from "../src/shared/apiEndpoints";
import type { ExplorerState, ExtraTable, ScriptInfo } from "../src/shared/explorerData";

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

  fetchAllScripts(): Promise<ScriptInfo[]> {
    const call = deferred<ScriptInfo[]>();
    this.scriptCalls.push(call);
    return call.promise;
  }

  getExtraTables(): Promise<ExtraTable[]> {
    const call = deferred<ExtraTable[]>();
    this.tableCalls.push(call);
    return call.promise;
  }

  getScriptEntity(): Promise<CRMScriptEntity> {
    return Promise.reject(new Error("not used"));
  }
}

function script(primaryKey: number, name: string, path = ""): ScriptInfo {
  return { primaryKey, name, path, includeId: "", ejscriptId: "", columns: {} };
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
    http.scriptCalls[0]?.reject(new Error("Not signed in to SuperOffice."));
    http.tableCalls[0]?.resolve([TABLE]);
    await load;

    expect(store.state).toEqual({
      scripts: { status: "error", message: "Not signed in to SuperOffice." },
      extraTables: { status: "loaded", data: [TABLE] },
      endpoints: { status: "loaded", data: GROUPS },
    });
  });

  it("shows an error when the endpoints cannot be read", async () => {
    const http = new FakeHttpService();
    const store = new ExplorerStore(http, () => Promise.reject(new Error("ENOENT")));

    const load = store.load();
    http.scriptCalls[0]?.resolve([]);
    http.tableCalls[0]?.resolve([]);
    await load;

    expect(store.state.endpoints).toEqual({ status: "error", message: "ENOENT" });
    expect(store.state.scripts).toEqual({ status: "loaded", data: [] });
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

    expect(store.allScripts().map((s) => s.name)).toEqual(["New"]);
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
