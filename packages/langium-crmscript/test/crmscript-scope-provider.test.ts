import { beforeAll, describe, expect, it } from "vite-plus/test";
import type { LangiumSharedServices } from "langium/lsp";
import {
  isClass,
  isEnum,
  isEnumMember,
  isFunctionDeclaration,
  isGlobals,
  isMemberCall,
  isMethodMember,
  isParameter,
  isReturnStatement,
  type NamedElement,
} from "../src/generated/ast.js";
import { createMemoryWorkspace, parseInWorkspace } from "./helpers/memory-workspace.js";

describe("CrmscriptScopeProvider", () => {
  let shared: LangiumSharedServices;

  beforeAll(async () => {
    ({ shared } = await createMemoryWorkspace());
  });

  async function returnedElement(source: string): Promise<NamedElement | undefined> {
    const document = await parseInWorkspace(shared, source);
    const declaration = document.parseResult.value.types.find(isFunctionDeclaration);
    const statement = declaration?.body.statements[0];
    if (!isReturnStatement(statement) || !isMemberCall(statement.value)) {
      throw new Error("Expected a function that returns a name.");
    }
    return statement.value.element?.ref;
  }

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

  it("resolves the member after a built-in enum's name to that enum's member", async () => {
    const document = await parseInWorkspace(shared, "NSActivityStatus.Completed;");
    const [call] = document.parseResult.value.statements;
    if (!isMemberCall(call)) throw new Error("Expected a member call.");
    const member = call.element?.ref;
    expect(isEnumMember(member) && member.name).toBe("Completed");
    expect(isEnum(member?.$container) && member.$container.name).toBe("NSActivityStatus");
  });

  it("reports a member the enum does not have", async () => {
    expect(await errors("Integer n = NSActivityStatus.NoSuchMember;")).toEqual([
      "Could not resolve reference to NamedElement named 'NoSuchMember'.",
    ]);
  });

  it("resolves a parameter used in its function's body", async () => {
    const element = await returnedElement("Integer f(Integer a) { return a; }");
    expect(isParameter(element) && element.name).toBe("a");
  });

  it("does not resolve a parameter after its function", async () => {
    expect(await errors("Integer f(Integer a) { return a; } a = 1;")).toEqual([
      "Could not resolve reference to NamedElement named 'a'.",
    ]);
  });

  it("resolves a parameter before a global variable of the same name", async () => {
    const element = await returnedElement("Integer a; String f(String a) { return a; }");
    expect(isParameter(element)).toBe(true);
  });

  it("resolves a method called on a parameter", async () => {
    expect(await errors("Integer f(String a) { return a.toInteger(); }")).toEqual([]);
  });

  it("does not resolve a variable declared in another script", async () => {
    await parseInWorkspace(shared, "Integer declaredElsewhere;");
    expect(await errors("declaredElsewhere = 1;")).toEqual([
      "Could not resolve reference to NamedElement named 'declaredElsewhere'.",
    ]);
  });

  it("does not resolve a function declared in another script", async () => {
    await parseInWorkspace(shared, "Integer definedElsewhere() { return 1; }");
    expect(await errors("Integer i = definedElsewhere();")).toEqual([
      "Could not resolve reference to NamedElement named 'definedElsewhere'.",
    ]);
  });

  it("resolves a script's own top-level variable and function inside a function body", async () => {
    expect(
      await errors("Integer total; Integer g() { return total; } Integer f() { return g(); }"),
    ).toEqual([]);
  });

  async function calledParameterTypes(source: string): Promise<string[]> {
    const document = await parseInWorkspace(shared, source);
    const call = document.parseResult.value.statements.at(-1);
    if (!isMemberCall(call)) throw new Error("Expected a member call.");
    const target = call.element?.ref;
    if (!isMethodMember(target) && !isGlobals(target)) throw new Error("Expected a function.");
    return target.parameters.map((parameter) => parameter.type.$refText);
  }

  it("resolves a call to the overload with as many parameters as it has arguments", async () => {
    expect(await calledParameterTypes("Integer i; i.toHex();")).toEqual([]);
    expect(await calledParameterTypes("Integer i; i.toHex(2);")).toEqual(["Integer"]);
  });

  it("resolves a call to the overload whose parameter types fit its arguments", async () => {
    expect(await calledParameterTypes('assertEquals("a", "b");')).toEqual(["String", "String"]);
  });

  it("resolves a call that fits no overload to the first overload", async () => {
    expect(await calledParameterTypes("Integer i; i.toHex(true);")).toEqual([]);
  });
});
