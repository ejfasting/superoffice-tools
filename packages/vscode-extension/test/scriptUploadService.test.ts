import type { CRMScriptEntity, ScriptType } from "@superoffice/webapi";
import type { Uri } from "vscode";
import { describe, expect, it } from "vite-plus/test";
import type { ChangedScript, IChangeTracker } from "../src/services/changeTracker";
import type { IHttpService } from "../src/services/httpService";
import {
  ScriptChangedAgainError,
  ScriptConflictError,
  ScriptDeletedError,
  ScriptNotLinkedError,
  ScriptUploadService,
  ScriptValidationError,
  UnsupportedScriptFileError,
  WrongTenantError,
} from "../src/services/scriptUploadService";
import type { ITextFileService } from "../src/services/textFileService";
import { NotSignedInError, TenantChangedError } from "../src/shared/auth/sessionGuard";
import type { ExtraTable, ScriptFolder, ScriptInfo } from "../src/shared/explorer/explorerData";
import type { ScriptFileType } from "../src/shared/explorer/scriptFilePath";
import type { ScriptLink } from "../src/shared/explorer/scriptIndex";

// The library's ESM build does not load in tests, so its enum values are written out. `as` is safe:
// these are the enum's string values.
const JAVASCRIPT = "JavaScript" as ScriptType;

// The service only passes the file on to the fakes, which never read it, so any object will do.
const FILE = { path: "/w/a.tsfso" } as unknown as Uri;
const LINK: ScriptLink = { scriptId: 9, tenant: "Cust1" };

/**
 * Builds a changed script.
 * @param link - Where it came from, or `undefined` when not linked.
 * @param name - The file name, whose extension gives the script type.
 * @returns The script.
 */
function changed(link: ScriptLink | undefined, name = "a.tsfso"): ChangedScript {
  return { path: name, name, folder: "", linked: !!link, fileUri: FILE, link };
}

/** An HTTP service with one script on the server; it records the patches it gets. */
class FakeHttpService implements IHttpService {
  serverSource = "stored";
  fetchError: unknown;
  patchError: unknown;
  saved: CRMScriptEntity | undefined;
  readonly patches: { scriptType: ScriptFileType; source: string }[] = [];
  /** The tenant each request was meant for, in order. */
  readonly expectedTenants: (string | undefined)[] = [];

  async getScriptEntity(_scriptId: number, expectedTenant?: string): Promise<CRMScriptEntity> {
    this.expectedTenants.push(expectedTenant);
    if (this.fetchError !== undefined) {
      throw this.fetchError;
    }
    return { scriptType: JAVASCRIPT, sourceCode: this.serverSource };
  }

  async patchScriptSource(
    _scriptId: number,
    scriptType: ScriptFileType,
    source: string,
    expectedTenant: string,
  ): Promise<CRMScriptEntity> {
    this.expectedTenants.push(expectedTenant);
    if (this.patchError !== undefined) {
      throw this.patchError;
    }
    this.patches.push({ scriptType, source });
    return this.saved ?? { scriptType: JAVASCRIPT, sourceCode: `${source} (saved)` };
  }

  fetchAllScripts(): Promise<ScriptInfo[]> {
    throw new Error("Not used.");
  }
  getScriptFolders(): Promise<ScriptFolder[]> {
    throw new Error("Not used.");
  }
  createDefaultScriptEntity(): Promise<CRMScriptEntity> {
    throw new Error("Not used.");
  }
  saveScriptEntity(): Promise<CRMScriptEntity> {
    throw new Error("Not used.");
  }
  patchScriptEntity(): Promise<CRMScriptEntity> {
    throw new Error("Not used.");
  }
  getExtraTables(): Promise<ExtraTable[]> {
    throw new Error("Not used.");
  }
}

/** A change tracker with one stored version; it records what is tracked. */
class FakeChangeTracker implements IChangeTracker {
  readonly tracked: { content: string; link: ScriptLink | undefined }[] = [];
  readonly onDidChangeChanges = (): { dispose(): void } => ({ dispose: () => undefined });

  getChangedScripts(): readonly ChangedScript[] {
    return [];
  }
  findChangedScript(): ChangedScript | undefined {
    return undefined;
  }
  findTrackedScript(): ChangedScript | undefined {
    return undefined;
  }
  getOriginalContent(): string | undefined {
    return "stored";
  }
  async initialize(): Promise<void> {}
  async trackScript(_file: Uri, content: string, link: ScriptLink | undefined): Promise<void> {
    this.tracked.push({ content, link });
  }
  async discardChanges(): Promise<void> {}
}

/** Text files where the changed script holds `local`. */
class FakeTextFiles implements ITextFileService {
  content: string | undefined = "local";
  async readFile(): Promise<string | undefined> {
    return this.content;
  }
  async writeFile(): Promise<void> {}
  async exists(): Promise<boolean> {
    return true;
  }
}

/**
 * Builds the service with fresh fakes.
 * @param tenant - The signed-in tenant, or `undefined` when signed out.
 * @returns The service and its fakes.
 */
function setup(tenant: string | undefined) {
  const http = new FakeHttpService();
  const tracker = new FakeChangeTracker();
  const files = new FakeTextFiles();
  const service = new ScriptUploadService(http, tracker, files, () => tenant);
  return { http, tracker, files, service };
}

describe("ScriptUploadService.checkTarget", () => {
  it("gives the link and file type of a script from the signed-in tenant", () => {
    expect(setup("Cust1").service.checkTarget(changed(LINK))).toEqual({
      link: LINK,
      scriptType: "JavaScript",
    });
  });

  it("refuses an unlinked script, another tenant's script, and a signed-out user", () => {
    expect(() => setup("Cust1").service.checkTarget(changed(undefined))).toThrow(
      ScriptNotLinkedError,
    );
    expect(() => setup("Cust2").service.checkTarget(changed(LINK))).toThrow(WrongTenantError);
    expect(() => setup(undefined).service.checkTarget(changed(LINK))).toThrow(NotSignedInError);
  });
});

describe("ScriptUploadService.upload", () => {
  it("uploads the file and stores the code SuperOffice returns", async () => {
    const { http, tracker, service } = setup("Cust1");
    await service.upload(changed(LINK));
    expect(http.patches).toEqual([{ scriptType: "JavaScript", source: "local" }]);
    expect(tracker.tracked).toEqual([{ content: "local (saved)", link: LINK }]);
  });

  it("sends the fetch and the patch only to the checked tenant", async () => {
    const { http, service } = setup("Cust1");
    await service.upload(changed(LINK));
    expect(http.expectedTenants).toEqual(["Cust1", "Cust1"]);
  });

  it("stops without patching when the tenant changes before the fetch", async () => {
    const { http, tracker, service } = setup("Cust1");
    http.fetchError = new TenantChangedError();
    await expect(service.upload(changed(LINK))).rejects.toBeInstanceOf(TenantChangedError);
    expect(http.patches).toEqual([]);
    expect(tracker.tracked).toEqual([]);
  });

  it("stores nothing when the tenant changes before the patch", async () => {
    const { http, tracker, service } = setup("Cust1");
    http.patchError = new TenantChangedError();
    await expect(service.upload(changed(LINK))).rejects.toBeInstanceOf(TenantChangedError);
    expect(tracker.tracked).toEqual([]);
  });

  it("stops on a conflict, with the server's code, and uploads nothing", async () => {
    const { http, service } = setup("Cust1");
    http.serverSource = "changed in SuperOffice";
    const error = await service.upload(changed(LINK)).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ScriptConflictError);
    expect(error instanceof ScriptConflictError && error.serverSource).toBe(
      "changed in SuperOffice",
    );
    expect(http.patches).toEqual([]);
  });

  it("reports a script deleted in SuperOffice", async () => {
    const { http, service } = setup("Cust1");
    http.fetchError = { response: { status: 404 } };
    await expect(service.upload(changed(LINK))).rejects.toBeInstanceOf(ScriptDeletedError);
  });

  it("keeps the stored version when SuperOffice rejects TypeScript", async () => {
    const { http, tracker, service } = setup("Cust1");
    http.saved = {
      scriptType: JAVASCRIPT,
      validationResult: { valid: false, errorInformation: { errorMessage: "Bad", lineNumber: 3 } },
    };
    const error = await service.upload(changed(LINK)).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ScriptValidationError);
    expect(error instanceof ScriptValidationError && error.line).toBe(3);
    expect(tracker.tracked).toEqual([]);
  });

  it("sends a .crmscript file as CRMScript, without checking its validation result", async () => {
    const { http, tracker, service } = setup("Cust1");
    http.saved = { source: "saved", validationResult: { valid: false } };
    await service.upload(changed(LINK, "a.crmscript"));
    expect(http.patches).toEqual([{ scriptType: "CRMScript", source: "local" }]);
    expect(tracker.tracked).toHaveLength(1);
  });

  it("refuses a file whose extension gives no script type", async () => {
    const { http, service } = setup("Cust1");
    await expect(service.upload(changed(LINK, "a.txt"))).rejects.toBeInstanceOf(
      UnsupportedScriptFileError,
    );
    expect(http.patches).toEqual([]);
  });

  it("fails when the local file cannot be read", async () => {
    const { files, service } = setup("Cust1");
    files.content = undefined;
    await expect(service.upload(changed(LINK))).rejects.toThrow("could not be read");
  });
});

describe("ScriptUploadService.forceUpload", () => {
  it("overwrites the code the user saw in the conflict diff", async () => {
    const { http, tracker, service } = setup("Cust1");
    http.serverSource = "changed in SuperOffice";
    await service.forceUpload(changed(LINK), "changed in SuperOffice");
    expect(http.patches).toEqual([{ scriptType: "JavaScript", source: "local" }]);
    expect(tracker.tracked).toEqual([{ content: "local (saved)", link: LINK }]);
  });

  it("refuses when SuperOffice changed again, with the new code", async () => {
    const { http, service } = setup("Cust1");
    http.serverSource = "changed twice";
    const error = await service
      .forceUpload(changed(LINK), "changed once")
      .catch((caught: unknown) => caught);
    expect(error instanceof ScriptChangedAgainError && error.serverSource).toBe("changed twice");
    expect(http.patches).toEqual([]);
  });

  it("stops without patching when the tenant changes before the fetch", async () => {
    const { http, service } = setup("Cust1");
    http.fetchError = new TenantChangedError();
    await expect(service.forceUpload(changed(LINK), "stored")).rejects.toBeInstanceOf(
      TenantChangedError,
    );
    expect(http.patches).toEqual([]);
  });

  it("still checks the tenant", async () => {
    const { service } = setup("Cust2");
    await expect(service.forceUpload(changed(LINK), "stored")).rejects.toBeInstanceOf(
      WrongTenantError,
    );
  });
});
