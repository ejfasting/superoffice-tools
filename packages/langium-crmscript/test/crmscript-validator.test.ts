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

  it("reports assigning a parameter to a variable of a different type", async () => {
    expect(await errors("Integer f(String a) { Integer b; b = a; return b; }")).toEqual([
      "BinaryExpression: Type 'String' is not assignable to type 'Integer'.",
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

  it("accepts assigning an array method result to an array of the same class", async () => {
    expect(await errors('String s; String[] parts; parts = s.split(",");')).toEqual([]);
  });

  it("accepts assigning a global function's result to a variable of its return type", async () => {
    expect(await errors("DateTime d; d = getCurrentDateTime();")).toEqual([]);
  });

  it("accepts assigning an array element to a variable of the element's class", async () => {
    expect(await errors("String[] p; String x; x = p[0];")).toEqual([]);
  });

  it("reports assigning a two-dimensional array to a one-dimensional one", async () => {
    expect(await errors("String[][] grid; String[] row; row = grid;")).toEqual([
      "BinaryExpression: Type 'String[][]' is not assignable to type 'String[]'.",
    ]);
  });

  it("accepts assigning any value to a Generic", async () => {
    expect(await errors('Generic g; g = 5; g = "6";')).toEqual([]);
  });

  it("reports an initial value of a different basic type", async () => {
    expect(await errors('Integer i = "x";')).toEqual([
      "BinaryExpression: Type 'String' is not assignable to type 'Integer'.",
    ]);
  });

  it("reports an Integer as the initial value of a Long", async () => {
    expect(await errors("Long l = 5;")).toEqual([
      "BinaryExpression: Type 'Integer' is not assignable to type 'Long'.",
    ]);
  });

  it("reports a single value as the initial value of an array", async () => {
    expect(await errors('String[] a = "x";')).toEqual([
      "BinaryExpression: Type 'String' is not assignable to type 'String[]'.",
    ]);
  });

  it("reports a constructed value of another class as an initial value", async () => {
    expect(await errors('String s = Integer("5");')).toEqual([
      "BinaryExpression: Type 'Integer' is not assignable to type 'String'.",
    ]);
  });

  it("reports a wrong initial value of a for loop counter", async () => {
    expect(await errors('for (Integer k = "x"; k < 3; k++) {}')).toEqual([
      "BinaryExpression: Type 'String' is not assignable to type 'Integer'.",
    ]);
  });

  it("reports a function named without a call as an initial value", async () => {
    expect(await errors("Integer f() { return 1; } Integer i = f;")).toEqual([
      "BinaryExpression: Type '() => Integer' is not assignable to type 'Integer'.",
    ]);
  });

  it("accepts an initial value of the declared type", async () => {
    expect(await errors("Integer i = 5;")).toEqual([]);
  });

  it("accepts nil as the initial value of a class", async () => {
    expect(await errors("Company c = nil;")).toEqual([]);
  });

  it("accepts any initial value for a Generic", async () => {
    expect(await errors('Generic g = 5; Generic h = "6";')).toEqual([]);
  });

  it("accepts an array method result as the initial value of an array", async () => {
    expect(await errors('String s; String[] parts = s.split(",");')).toEqual([]);
  });

  it("accepts a call without arguments as an initial value", async () => {
    expect(await errors("DateTime d = getCurrentDateTime();")).toEqual([]);
  });

  it("reports a wrong operation in an initial value once", async () => {
    expect(await errors('Integer i = "a" - 1;')).toEqual([
      "Cannot perform operation '-' on values of type 'String' and 'Integer'.",
    ]);
  });

  it("reports a binary operator applied to operands of different types", async () => {
    expect(await errors("String s; s + 1;")).toEqual([
      "Cannot perform operation '+' on values of type 'String' and 'Integer'.",
    ]);
  });

  it("reports comparing values of different classes", async () => {
    expect(await errors("Company c; Ticket t; c == t;")).toEqual([
      "Cannot perform operation '==' on values of type 'Company' and 'Ticket'.",
    ]);
  });

  it("reports a wrong operation once, not again in the assignment", async () => {
    expect(await errors('Integer i; i = "a" - 1;')).toEqual([
      "Cannot perform operation '-' on values of type 'String' and 'Integer'.",
    ]);
  });

  it("reports a wrong operand once, not again in the enclosing operation", async () => {
    expect(await errors('String s; s = 1 + ("a" - 1);')).toEqual([
      "Cannot perform operation '-' on values of type 'String' and 'Integer'.",
    ]);
  });

  it("reports a unary operator applied to a value of the wrong type", async () => {
    expect(await errors("Integer i; Bool b; b = !i;")).toEqual([
      "Cannot perform operation '!' on value of type 'Integer'.",
    ]);
  });

  it("reports a postfix operator applied to a value of the wrong type", async () => {
    expect(await errors("String s; s++;")).toEqual([
      "Cannot perform operation '++' on value of type 'String'.",
    ]);
  });

  it("accepts arithmetic on Bytes assigned to a Byte", async () => {
    expect(await errors("Byte a; Byte b; b = a + b;")).toEqual([]);
  });

  it("reports indexing a value that is not an array", async () => {
    expect(await errors("Integer q; Integer x; x = q[0];")).toEqual([
      "Cannot index a value of type 'Integer'.",
    ]);
  });

  it("reports an array index that is not an Integer", async () => {
    expect(await errors('String[] p; String x; x = p["a"];')).toEqual([
      "An array index must be of type 'Integer', not 'String'.",
    ]);
  });

  it("reports a variable declared twice at the top level", async () => {
    expect(await errors("Integer a; String a;")).toEqual([
      "The name 'a' is already declared in this scope.",
    ]);
  });

  it("reports a variable declared twice in one block", async () => {
    expect(await errors("if (true) { Integer a; Integer a; }")).toEqual([
      "The name 'a' is already declared in this scope.",
    ]);
  });

  it("reports a variable with the name of a parameter of its function", async () => {
    expect(await errors("Integer f(Integer a) { Integer a; return a; }")).toEqual([
      "The name 'a' is already declared in this scope.",
    ]);
  });

  it("reports two parameters with the same name", async () => {
    expect(await errors("Integer f(Integer a, String a) { return 1; }")).toEqual([
      "The name 'a' is already declared in this scope.",
    ]);
  });

  it("accepts a name declared again in a nested block", async () => {
    expect(await errors("Integer a; if (true) { Integer a; }")).toEqual([]);
  });

  it("accepts the same counter name in two for loops", async () => {
    expect(
      await errors("for (Integer i = 0; i < 2; i++) { } for (Integer i = 0; i < 2; i++) { }"),
    ).toEqual([]);
  });
});
