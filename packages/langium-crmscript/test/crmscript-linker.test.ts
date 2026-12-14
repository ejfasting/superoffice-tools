import { beforeAll, describe, expect, it } from "vite-plus/test";
import type { LangiumSharedServices } from "langium/lsp";
import { isGlobals, isMemberCall, isMethodMember } from "../src/generated/ast.js";
import { createMemoryWorkspace, parseInWorkspace } from "./helpers/memory-workspace.js";

describe("CrmscriptLinker", () => {
  let shared: LangiumSharedServices;

  beforeAll(async () => {
    ({ shared } = await createMemoryWorkspace());
  });

  async function calledParameterTypes(source: string): Promise<string[]> {
    const document = await parseInWorkspace(shared, source);
    const call = document.parseResult.value.statements.at(-1);
    if (!isMemberCall(call)) throw new Error("Expected a member call.");
    const target = call.element?.ref;
    if (!isMethodMember(target) && !isGlobals(target)) throw new Error("Expected a function.");
    return target.parameters.map((parameter) => parameter.type.$refText);
  }

  it("links a call to the overload with as many parameters as it has arguments", async () => {
    expect(await calledParameterTypes("Integer i; i.toHex();")).toEqual([]);
    expect(await calledParameterTypes("Integer i; i.toHex(2);")).toEqual(["Integer"]);
  });

  it("links a call to the overload whose parameter types fit its arguments", async () => {
    expect(await calledParameterTypes('assertEquals("a", "b");')).toEqual(["String", "String"]);
  });

  it("links print to the global function", async () => {
    const document = await parseInWorkspace(shared, 'String s; print(s); print("a" + s);');
    const calls = document.parseResult.value.statements.filter(isMemberCall);
    expect(calls.map((call) => call.element?.ref)).toEqual([
      expect.objectContaining({ name: "print" }),
      expect.objectContaining({ name: "print" }),
    ]);
  });

  it("links a call that fits no overload to the first overload", async () => {
    expect(await calledParameterTypes("Integer i; i.toHex(true);")).toEqual([]);
  });
});
