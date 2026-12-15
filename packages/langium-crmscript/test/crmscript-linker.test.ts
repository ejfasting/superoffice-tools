import { beforeAll, describe, expect, it, vi } from "vite-plus/test";
import { StreamScope, UriUtils, type AstNodeDescription } from "langium";
import type { LangiumSharedServices } from "langium/lsp";
import {
  isFunctionDeclaration,
  isGlobals,
  isMemberCall,
  isMethodMember,
  isVariableDeclaration,
} from "../src/generated/ast.js";
import {
  createMemoryWorkspace,
  MEMORY_WORKSPACE_ROOT,
  parseInWorkspace,
} from "./helpers/memory-workspace.js";

describe("CrmscriptLinker", () => {
  let shared: LangiumSharedServices;

  beforeAll(async () => {
    ({ shared } = await createMemoryWorkspace());
  });

  async function calledParameterTypes(source: string): Promise<string[]> {
    const document = await parseInWorkspace(shared, source);
    const call = document.parseResult.value.elements.at(-1);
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
    const calls = document.parseResult.value.elements.filter(isMemberCall);
    expect(calls.map((call) => call.element?.ref)).toEqual([
      expect.objectContaining({ name: "print" }),
      expect.objectContaining({ name: "print" }),
    ]);
  });

  it("links a call that fits no overload to the first overload", async () => {
    expect(await calledParameterTypes("Integer i; i.toHex(true);")).toEqual([]);
  });

  it("chooses only among the overloads the scope offers", async () => {
    const { shared } = await createMemoryWorkspace();
    const uri = UriUtils.joinPath(MEMORY_WORKSPACE_ROOT, "any.crmscript");
    const scopeProvider = shared.ServiceRegistry.getServices(uri).references.ScopeProvider;
    const defaultScope = scopeProvider.getScope.bind(scopeProvider);
    const takesString = (description: AstNodeDescription): boolean =>
      isFunctionDeclaration(description.node) &&
      description.node.parameters[0]?.type.$refText === "String";
    vi.spyOn(scopeProvider, "getScope").mockImplementation(
      (context) =>
        new StreamScope(
          defaultScope(context)
            .getAllElements()
            .filter((d) => !takesString(d)),
        ),
    );
    const source =
      'Integer twice(Integer v) { return v; } String twice(String v) { return v; } Integer n = twice("a");';

    const document = await parseInWorkspace(shared, source, { validation: true });

    const declaration = document.parseResult.value.elements.at(-1);
    const call = isVariableDeclaration(declaration) ? declaration.value : undefined;
    const target = isMemberCall(call) ? call.element.ref : undefined;
    expect(isFunctionDeclaration(target) && target.parameters[0].type.$refText).toBe("Integer");
    expect(document.diagnostics?.map((d) => d.message)).toEqual([
      "A value of type 'String' cannot be used where a value of type 'Integer' is expected.",
    ]);
  });

  it("links a call to a struct's name to the function of that name", async () => {
    const source = 'struct Car { }; Car Car(String b) { Car c; return c; } Car("Volvo");';
    const document = await parseInWorkspace(shared, source);
    const call = document.parseResult.value.elements.at(-1);
    if (!isMemberCall(call)) throw new Error("Expected a member call.");
    expect(isFunctionDeclaration(call.element?.ref)).toBe(true);
  });
});
