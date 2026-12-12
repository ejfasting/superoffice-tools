import { describe, expect, it } from "vite-plus/test";
import { URI, UriUtils } from "langium";
import {
  createMemoryWorkspace,
  MEMORY_WORKSPACE_ROOT as ROOT,
} from "./helpers/memory-workspace.js";

function file(path: string) {
  return { isFile: true, isDirectory: false, uri: UriUtils.joinPath(ROOT, path) };
}

describe("CrmscriptWorkspaceManager", () => {
  it("includes CRMScript files from the workspace", async () => {
    const { shared } = await createMemoryWorkspace();

    expect(shared.workspace.WorkspaceManager.shouldIncludeEntry(file("main.crmscript"))).toBe(true);
  });

  it("leaves out definition files from the workspace", async () => {
    const { shared } = await createMemoryWorkspace();

    expect(
      shared.workspace.WorkspaceManager.shouldIncludeEntry(file("classes.crmscript-definition")),
    ).toBe(false);
  });

  it("still loads the built-in library", async () => {
    const { shared } = await createMemoryWorkspace();

    expect(
      shared.workspace.LangiumDocuments.hasDocument(
        URI.parse("builtins:///library.crmscript-definition"),
      ),
    ).toBe(true);
  });
});
