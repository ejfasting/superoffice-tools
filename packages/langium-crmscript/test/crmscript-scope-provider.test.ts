import { beforeAll, describe, expect, it } from "vite-plus/test";
import type { LangiumSharedServices } from "langium/lsp";
import { isClass, isGlobals, isMemberCall, isMethodMember } from "../src/generated/ast.js";
import { createMemoryWorkspace, parseInWorkspace } from "./helpers/memory-workspace.js";

describe("CrmscriptScopeProvider", () => {
  let shared: LangiumSharedServices;

  beforeAll(async () => {
    ({ shared } = await createMemoryWorkspace());
  });

  async function errors(source: string): Promise<string[]> {
    const document = await parseInWorkspace(shared, source, { validation: true });
    return (document.diagnostics ?? [])
      .filter((diagnostic) => diagnostic.severity === 1)
      .map((diagnostic) =>
        typeof diagnostic.message === "string" ? diagnostic.message : diagnostic.message.value,
      );
  }

  it("resolves a method called on a variable of a built-in class to that class's method", async () => {
    const document = await parseInWorkspace(shared, "Time t; t.toString();");
    const [call] = document.parseResult.value.statements;
    if (!isMemberCall(call)) throw new Error("Expected a member call.");
    const method = call.element?.ref;
    expect(isMethodMember(method) && method.name).toBe("toString");
    expect(isClass(method?.$container) && method.$container.name).toBe("Time");
  });

  it("resolves each call in a chain on the class its predecessor returns", async () => {
    expect(await errors("Time t; t.toString().toUpper().getLength();")).toEqual([]);
  });

  it("reports a method the class does not have", async () => {
    expect(await errors("Time t; t.noSuchMethod();")).toEqual([
      "Could not resolve reference to NamedElement named 'noSuchMethod'.",
    ]);
  });

  it("resolves a call to a global function to the built-in library's declaration", async () => {
    const document = await parseInWorkspace(shared, "getCurrentDateTime();");
    const [call] = document.parseResult.value.statements;
    if (!isMemberCall(call)) throw new Error("Expected a member call.");
    const global = call.element?.ref;
    expect(isGlobals(global) && global.name).toBe("getCurrentDateTime");
  });

  it("reports a global function the library does not have", async () => {
    expect(await errors("noSuchGlobal();")).toEqual([
      "Could not resolve reference to NamedElement named 'noSuchGlobal'.",
    ]);
  });

  it("resolves a method called on an array element", async () => {
    expect(await errors("String[] p; String x; x = p[0].toUpper();")).toEqual([]);
  });

  it("reports a method called on an array", async () => {
    expect(await errors("String[] a; a.toUpper();")).toEqual([
      "Could not resolve reference to NamedElement named 'toUpper'.",
    ]);
  });
});
