import { beforeAll, describe, expect, it } from "vite-plus/test";
import type { AstNode } from "langium";
import type { LangiumSharedServices } from "langium/lsp";
import { BuiltinClasses } from "../src/builtin/builtin-classes.js";
import {
  isFunctionDeclaration,
  isReturnStatement,
  isVariableDeclaration,
  type FunctionDeclaration,
  type ImplementationModel,
  type VariableDeclaration,
} from "../src/generated/ast.js";
import {
  isClassType,
  typeToString,
  type TypeDescription,
} from "../src/type-system/descriptions.js";
import { inferType } from "../src/type-system/infer.js";
import { createMemoryWorkspace, parseInWorkspace } from "./helpers/memory-workspace.js";

describe("type-system/infer", () => {
  let shared: LangiumSharedServices;
  let builtinClasses: BuiltinClasses;

  beforeAll(async () => {
    ({ shared } = await createMemoryWorkspace());
    builtinClasses = new BuiltinClasses(shared.workspace.IndexManager);
  });

  function infer(node: AstNode | undefined): TypeDescription {
    return inferType(node, {
      cache: new Map(),
      classNamed: (name) => builtinClasses.classNamed(name),
    });
  }

  async function parse(source: string): Promise<ImplementationModel> {
    return (await parseInWorkspace(shared, source)).parseResult.value;
  }

  async function inferStatement(source: string): Promise<string> {
    const statement = (await parse(source)).elements.at(-1);
    return typeToString(infer(statement));
  }

  async function parseFunction(source: string): Promise<FunctionDeclaration> {
    const [declaration] = (await parse(source)).elements;
    if (!isFunctionDeclaration(declaration)) throw new Error("Expected a function declaration.");
    return declaration;
  }

  async function parseVariable(source: string): Promise<VariableDeclaration> {
    const [declaration] = (await parse(source)).elements;
    if (!isVariableDeclaration(declaration)) throw new Error("Expected a variable declaration.");
    return declaration;
  }

  it("infers literals as their built-in classes", async () => {
    expect(await inferStatement('"hello";')).toBe("String");
    expect(await inferStatement("1;")).toBe("Integer");
    expect(await inferStatement("1.5;")).toBe("Float");
    expect(await inferStatement("true;")).toBe("Bool");
  });

  it("infers a number literal with an L suffix as Long", async () => {
    expect(await inferStatement("5L;")).toBe("Long");
  });

  it("keeps Long through unary, postfix and arithmetic", async () => {
    expect(await inferStatement("-5L;")).toBe("Long");
    expect(await inferStatement("Long n; n++;")).toBe("Long");
    expect(await inferStatement("5L + 2L;")).toBe("Long");
  });

  it("infers arithmetic on Bytes as Byte", async () => {
    expect(await inferStatement("Byte a; Byte b; a + b;")).toBe("Byte");
  });

  it("infers arithmetic on operands of different types as an error", async () => {
    expect(await inferStatement("1.5 * 2;")).toBe("error");
    expect(await inferStatement('"a" - 1;')).toBe("error");
  });

  it("infers a method call on a built-in class variable as the method's return type", async () => {
    expect(await inferStatement("Time t; t.toString();")).toBe("String");
  });

  it("infers a whole-valued decimal literal as Float", async () => {
    expect(await inferStatement("2.0;")).toBe("Float");
  });

  it("infers a literal and a declaration of the same type as the same class", async () => {
    const [declaration] = (await parse('String s = "a";')).elements;
    const literal = infer(isVariableDeclaration(declaration) ? declaration.value : undefined);
    const declared = infer(declaration);

    expect(
      isClassType(literal) && isClassType(declared) && literal.literal === declared.literal,
    ).toBe(true);
  });

  it("infers a built-in enum member as Integer", async () => {
    expect(await inferStatement("NSActivityStatus.Completed;")).toBe("Integer");
  });

  it("infers nil as the nil type", async () => {
    expect(await inferStatement("nil;")).toBe("nil");
  });

  it("infers comparisons and logical operators as Bool", async () => {
    expect(await inferStatement("1 < 2;")).toBe("Bool");
    expect(await inferStatement("true && false;")).toBe("Bool");
    expect(await inferStatement("true || false;")).toBe("Bool");
  });

  it("keeps an operand's error as the result of the operation", async () => {
    expect(await inferStatement('1 + ("a" - 1);')).toBe("error");
  });

  it("infers adding two Strings as String", async () => {
    expect(await inferStatement('"a" + "b";')).toBe("String");
    expect(await inferStatement('String s; s + "b";')).toBe("String");
  });

  it("infers arithmetic on Floats as Float", async () => {
    expect(await inferStatement("1.5 * 2.0;")).toBe("Float");
    expect(await inferStatement("Float f; f - 1.5;")).toBe("Float");
  });

  it("infers arithmetic on Integers as Integer", async () => {
    expect(await inferStatement("1 + 2;")).toBe("Integer");
  });

  it("infers a comparison of arithmetic results as Bool", async () => {
    expect(await inferStatement("1 + 2 < 3;")).toBe("Bool");
    expect(await inferStatement("Integer a; Integer b; a + b == 3;")).toBe("Bool");
  });

  it("infers the remainder like other arithmetic", async () => {
    expect(await inferStatement("7 % 2;")).toBe("Integer");
    expect(await inferStatement("7.5 % 2.0;")).toBe("Float");
  });

  it("keeps the operand's numeric class for postfix increment and decrement", async () => {
    expect(await inferStatement("Integer i; i++;")).toBe("Integer");
    expect(await inferStatement("Float f; f--;")).toBe("Float");
  });

  it("infers a compound assignment as the type of its left side", async () => {
    expect(await inferStatement("Float f; f += 1.5;")).toBe("Float");
    expect(await inferStatement('String s; s += "a";')).toBe("String");
  });

  it("infers unary bang as Bool", async () => {
    expect(await inferStatement("!true;")).toBe("Bool");
  });

  it("keeps the operand's numeric class for unary minus", async () => {
    expect(await inferStatement("-1;")).toBe("Integer");
    expect(await inferStatement("-1.5;")).toBe("Float");
  });

  it("uses declared parameter types when inferring function signatures", async () => {
    const declaration = await parseFunction("Integer count(String text, Bool strict) { }");

    expect(typeToString(infer(declaration))).toBe("(text: String, strict: Bool) => Integer");
  });

  it("infers a parameter as its declared class", async () => {
    const declaration = await parseFunction("Integer count(String text) { }");

    expect(typeToString(infer(declaration.parameters[0]))).toBe("String");
  });

  it("infers a typed variable declaration as its declared class", async () => {
    const type = infer(await parseVariable("Integer x = 1;"));

    expect(isClassType(type)).toBe(true);
    expect(typeToString(type)).toBe("Integer");
  });

  it("infers a typed array declaration as an array of its class", async () => {
    const type = infer(await parseVariable("String[] names;"));

    expect(isClassType(type) && type.dimensions).toBe(1);
    expect(typeToString(type)).toBe("String[]");
  });

  it("infers a two-dimensional array declaration with two dimensions", async () => {
    expect(typeToString(infer(await parseVariable("String[][] grid;")))).toBe("String[][]");
  });

  it("infers a sized array declaration like an unsized one", async () => {
    expect(typeToString(infer(await parseVariable("String[5] a;")))).toBe("String[]");
    expect(typeToString(infer(await parseVariable("String[5][5] g;")))).toBe("String[][]");
  });

  it("infers a constructor call without arguments as its class", async () => {
    const declaration = await parseVariable("Integer i = Integer();");

    expect(typeToString(infer(declaration.value))).toBe("Integer");
  });

  it("keeps the array markers of a built-in method's return type", async () => {
    expect(await inferStatement('String s; s.split(",");')).toBe("String[]");
  });

  it("infers a global function call as the function's return type", async () => {
    expect(await inferStatement("getCurrentDateTime();")).toBe("DateTime");
    expect(await inferStatement("getCurrentDateTime().toString();")).toBe("String");
  });

  it("infers an array element as the array's class with one dimension fewer", async () => {
    expect(await inferStatement("String[] p; p[0];")).toBe("String");
    expect(await inferStatement("String[][] m; m[0];")).toBe("String[]");
    expect(await inferStatement("String[][] m; m[0][1];")).toBe("String");
  });

  it("does not infer a class for an index into something that is not an array", async () => {
    expect(await inferStatement("String s; s[0];")).toBe("error");
  });

  it("keeps the array markers of a function's return type", async () => {
    const declaration = await parseFunction("Integer[] numbers() { }");
    expect(typeToString(infer(declaration))).toBe("() => Integer[]");
  });

  it("keeps both array markers of a two-dimensional return type", async () => {
    const declaration = await parseFunction("String[][] grid() { }");
    expect(typeToString(infer(declaration))).toBe("() => String[][]");
  });

  it("keeps the array markers of a function's parameters", async () => {
    const declaration = await parseFunction("Void f(String[] row, String[][] rows) { }");
    expect(typeToString(infer(declaration))).toBe("(row: String[], rows: String[][]) => Void");
  });

  it("infers a bare return statement as Void", async () => {
    const declaration = await parseFunction("Void stop() { return; }");
    const [statement] = declaration.body.elements;

    expect(isReturnStatement(statement)).toBe(true);
    expect(typeToString(infer(statement))).toBe("Void");
  });

  it("infers a call's type from the overload its arguments fit", async () => {
    const declarations = "NSChatAgent agent; NSChatTopicAgent one; NSChatTopicAgent[] many;";
    expect(await inferStatement(`${declarations} agent.UpdateChatTopicUserAgent(1, many);`)).toBe(
      "NSChatTopicAgent[]",
    );
    expect(
      await inferStatement(`${declarations} agent.UpdateChatTopicUserAgent(1, "u", one);`),
    ).toBe("NSChatTopicAgent");
  });

  it("leaves nothing cached for a node whose inference throws", () => {
    const cache = new Map<AstNode, TypeDescription>();
    const failingReference = {
      get ref(): never {
        throw new Error("Cyclic reference.");
      },
    };
    const call: AstNode = { $type: "MemberCall" };
    Object.assign(call, { element: failingReference, explicitOperationCall: false });

    expect(() =>
      inferType(call, { cache, classNamed: (name) => builtinClasses.classNamed(name) }),
    ).toThrow("Cyclic reference.");
    expect(cache.has(call)).toBe(false);
  });
});
