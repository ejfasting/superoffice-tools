import { beforeAll, describe, expect, it } from "vite-plus/test";
import type { LangiumSharedServices } from "langium/lsp";
import { createMemoryWorkspace, parseInWorkspace } from "./helpers/memory-workspace.js";

describe("CrmscriptValidator", () => {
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

  it("reports assigning a value of a different basic type", async () => {
    expect(await errors('Integer i; i = "x";')).toEqual([
      "BinaryExpression: Type 'String' is not assignable to type 'Integer'.",
    ]);
  });

  it("reports assigning an Integer to a Float", async () => {
    expect(await errors("Float f; f = 2;")).toEqual([
      "BinaryExpression: Type 'Integer' is not assignable to type 'Float'.",
    ]);
  });

  it("accepts assigning a whole-valued decimal literal to a Float", async () => {
    expect(await errors("Float f; f = 2.0;")).toEqual([]);
  });

  it("accepts assigning a negated Long literal to a Long", async () => {
    expect(await errors("Long n; n = -5L;")).toEqual([]);
  });

  it("accepts assigning a value of the same type", async () => {
    expect(await errors('String s; s = "a"; Float f; f = 2.5;')).toEqual([]);
  });

  it("accepts assigning nil to a class", async () => {
    expect(await errors("Company c; c = nil;")).toEqual([]);
  });

  it("does not check operators other than assignment", async () => {
    expect(await errors("String s; s + 1; Company c; Ticket t; c == t;")).toEqual([]);
  });
});
