import { beforeAll, describe, expect, it } from "vite-plus/test";
import { AstUtils } from "langium";
import type { LangiumSharedServices } from "langium/lsp";
import { isStruct, isThisExpression } from "../src/generated/ast.js";
import { checkThisPlacement, structOfThis } from "../src/type-system/this-expression.js";
import { createMemoryWorkspace, parseInWorkspace } from "./helpers/memory-workspace.js";

describe("type-system/this-expression", () => {
  let shared: LangiumSharedServices;

  beforeAll(async () => {
    ({ shared } = await createMemoryWorkspace());
  });

  async function firstThis(source: string) {
    const document = await parseInWorkspace(shared, source);
    const node = AstUtils.streamAst(document.parseResult.value).find(isThisExpression);
    if (!node) throw new Error("Expected this.");
    return { node, root: document.parseResult.value };
  }

  it("finds the struct whose method holds this", async () => {
    const { node, root } = await firstThis("struct Car { Car self() { return this; } };");
    expect(structOfThis(node)).toBe(root.elements.find(isStruct));
  });

  it("reports this outside a struct", async () => {
    const { node } = await firstThis("this;");
    const found: string[] = [];
    checkThisPlacement(node, (_severity, message) => found.push(message));
    expect(found).toEqual(["'this' can only be used inside a struct."]);
  });

  it("accepts this inside a struct", async () => {
    const { node } = await firstThis("struct Car { Car self() { return this; } };");
    const found: string[] = [];
    checkThisPlacement(node, (_severity, message) => found.push(message));
    expect(found).toEqual([]);
  });
});
