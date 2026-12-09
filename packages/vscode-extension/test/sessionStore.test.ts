import { describe, expect, it } from "vite-plus/test";
import type { Event, SecretStorage, SecretStorageChangeEvent } from "vscode";
import { SessionStore } from "../src/services/sessionStore";
import type { SuperOfficeAuthenticationSession } from "../src/shared/auth/session";
import type { Logger } from "../src/shared/logger";

const KEY = "publisher.sessions";

function session(id: string, contextIdentifier: string): SuperOfficeAuthenticationSession {
  return {
    id,
    accessToken: "token",
    account: { id: contextIdentifier, label: contextIdentifier },
    scopes: [],
    contextIdentifier,
    webApiUri: `https://sod.superoffice.com/${contextIdentifier}/api/`,
    expiresAt: 1000,
  };
}

/** Secret storage in memory. */
class FakeSecrets implements SecretStorage {
  public readonly values = new Map<string, string>();
  public readonly onDidChange: Event<SecretStorageChangeEvent> = () => ({ dispose: () => {} });

  public async keys(): Promise<string[]> {
    return [...this.values.keys()];
  }

  public async get(key: string): Promise<string | undefined> {
    return this.values.get(key);
  }

  public async store(key: string, value: string): Promise<void> {
    this.values.set(key, value);
  }

  public async delete(key: string): Promise<void> {
    this.values.delete(key);
  }
}

/** A logger that keeps its warnings. */
class FakeLog implements Logger {
  public readonly warnings: string[] = [];

  public warn(message: string): void {
    this.warnings.push(message);
  }

  public error(): void {}
}

/**
 * Creates a store over secret storage that already holds a value.
 * @param stored - The stored value, or `undefined` for none.
 * @returns The store, its secret storage and its log.
 */
function setup(stored?: string): { store: SessionStore; secrets: FakeSecrets; log: FakeLog } {
  const secrets = new FakeSecrets();
  if (stored !== undefined) {
    secrets.values.set(KEY, stored);
  }
  const log = new FakeLog();
  return { store: new SessionStore(secrets, KEY, log), secrets, log };
}

describe("SessionStore", () => {
  it("finds the stored session for a tenant", async () => {
    const { store } = setup(JSON.stringify([session("a", "Cust1"), session("b", "Cust2")]));
    expect((await store.find("Cust2"))?.id).toBe("b");
    expect(await store.find("Cust3")).toBeUndefined();
  });

  it("replaces every stored session with the new one", async () => {
    const { store, secrets } = setup(JSON.stringify([session("a", "Cust1")]));
    await store.replaceAll(session("b", "Cust2"));
    expect(JSON.parse(secrets.values.get(KEY) ?? "")).toEqual([session("b", "Cust2")]);
  });

  it("removes a session and gives it back", async () => {
    const { store, secrets } = setup(
      JSON.stringify([session("a", "Cust1"), session("b", "Cust2")]),
    );
    expect((await store.remove("a"))?.id).toBe("a");
    expect(JSON.parse(secrets.values.get(KEY) ?? "")).toEqual([session("b", "Cust2")]);
    expect(await store.remove("a")).toBeUndefined();
  });

  it("warns about stored data it cannot read and counts it as no sessions", async () => {
    const { store, log } = setup("not json");
    expect(await store.find("Cust1")).toBeUndefined();
    expect(log.warnings).toHaveLength(1);
  });
});
