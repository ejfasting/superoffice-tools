import { beforeAll, describe, expect, it, vi } from "vite-plus/test";
import { EmptyFileSystem, type AstNode, type LangiumDocument } from "langium";
import type { LangiumSharedServices } from "langium/lsp";
import {
  isBinaryExpression,
  isBooleanExpression,
  isBlock,
  isBreakStatement,
  isContinueStatement,
  isForStatement,
  isForeachStatement,
  isIfStatement,
  isWhileStatement,
  isIndexExpression,
  isMemberCall,
  isNumberExpression,
  isPostfixExpression,
  isStringExpression,
  isStruct,
  isThisExpression,
  isThrowStatement,
  isTryCatchStatement,
  isUnaryExpression,
  isVariableDeclaration,
  type IfStatement,
  type ImplementationModel,
} from "../src/generated/ast.js";
import { createCrmscriptServices } from "../src/crmscript-module.js";
import { createMemoryWorkspace, parseInWorkspace } from "./helpers/memory-workspace.js";

describe("crmscript-implementation grammar", () => {
  let shared: LangiumSharedServices;

  beforeAll(async () => {
    ({ shared } = await createMemoryWorkspace());
  });

  function syntaxErrors(document: LangiumDocument<ImplementationModel>): string[] {
    const { lexerErrors, parserErrors } = document.parseResult;
    return [...lexerErrors, ...parserErrors].map((error) => error.message);
  }

  // Writes an expression with every operator and its operands in parentheses, to show grouping.
  function grouped(node: AstNode | undefined): string {
    if (isBinaryExpression(node)) {
      return `(${grouped(node.left)} ${node.operator} ${grouped(node.right)})`;
    }
    if (isUnaryExpression(node)) return `(${node.operator}${grouped(node.value)})`;
    if (isPostfixExpression(node)) return `(${grouped(node.value)}${node.operator})`;
    if (isIndexExpression(node)) return `${grouped(node.receiver)}[${grouped(node.index)}]`;
    if (isNumberExpression(node)) return node.value;
    if (isStringExpression(node)) return JSON.stringify(node.value);
    if (isBooleanExpression(node)) return String(node.value);
    if (isMemberCall(node)) {
      const prefix = node.previous ? `${grouped(node.previous)}.` : "";
      return `${prefix}${node.element?.$refText ?? ""}${node.explicitOperationCall ? "()" : ""}`;
    }
    throw new Error(`Unexpected node ${node?.$type}.`);
  }

  async function parseGrouped(source: string): Promise<string> {
    const document = await parseInWorkspace(shared, source);
    expect(syntaxErrors(document)).toEqual([]);
    return grouped(document.parseResult.value.elements[0]);
  }

  it("accepts a language level directive", async () => {
    const document = await parseInWorkspace(shared, "#setLanguageLevel 4;\nInteger i = 1;");
    expect(syntaxErrors(document)).toEqual([]);
    expect(document.parseResult.value.languageLevels.map((directive) => directive.level)).toEqual([
      "4",
    ]);
  });

  it("rejects comparisons chained without parentheses", async () => {
    for (const source of ["a < b == c < d;", "a == b != c;", "a < b < c;"]) {
      const document = await parseInWorkspace(shared, source);
      expect(syntaxErrors(document), source).not.toEqual([]);
    }
  });

  it("compares the results of parenthesised comparisons", async () => {
    expect(await parseGrouped("(a < b) == (c < d);")).toBe("((a < b) == (c < d))");
    expect(await parseGrouped("a == b && c < d;")).toBe("((a == b) && (c < d))");
  });

  it("binds multiplication tighter than addition, and addition tighter than comparison", async () => {
    expect(await parseGrouped("1 + 2 * 3 < 4;")).toBe("((1 + (2 * 3)) < 4)");
  });

  it("binds comparison tighter than &&, and && tighter than ||", async () => {
    expect(await parseGrouped("a < 1 || b && c;")).toBe("((a < 1) || (b && c))");
  });

  it("groups operators of the same level from left to right", async () => {
    expect(await parseGrouped("1 - 2 - 3;")).toBe("((1 - 2) - 3)");
    expect(await parseGrouped("8 / 4 % 3;")).toBe("((8 / 4) % 3)");
  });

  it("groups assignments from right to left", async () => {
    expect(await parseGrouped("a = b += 1;")).toBe("(a = (b += 1))");
    expect(await parseGrouped("a -= b = 1;")).toBe("(a -= (b = 1))");
  });

  it("applies a unary operator to its operand only", async () => {
    expect(await parseGrouped("-1 + 2.5;")).toBe("((-1) + 2.5)");
  });

  it("applies a unary operator to a whole member call", async () => {
    expect(await parseGrouped("!s.isEmpty();")).toBe("(!s.isEmpty())");
  });

  it("binds postfix increment and decrement tighter than a unary operator", async () => {
    expect(await parseGrouped("-i++;")).toBe("(-(i++))");
    expect(await parseGrouped("!i--;")).toBe("(!(i--))");
  });

  it("indexes an array, an array element and a call result", async () => {
    expect(await parseGrouped("p[0];")).toBe("p[0]");
    expect(await parseGrouped("m[i][j + 1];")).toBe("m[i][(j + 1)]");
    expect(await parseGrouped('s.split(",")[0];')).toBe("s.split()[0]");
  });

  it("calls a member on an array element", async () => {
    expect(await parseGrouped("p[0].toUpper();")).toBe("p[0].toUpper()");
  });

  it("calls a member on the result of a call", async () => {
    expect(await parseGrouped("a.b().c();")).toBe("a.b().c()");
  });

  it("does not accept a call on the result of a call", async () => {
    const document = await parseInWorkspace(shared, "f()();");
    expect(syntaxErrors(document)).not.toEqual([]);
  });

  it("assigns to an array element", async () => {
    expect(await parseGrouped('p[0] = "a";')).toBe('(p[0] = "a")');
  });

  it("accepts an increment as the step of a for loop", async () => {
    const document = await parseInWorkspace(shared, "for (Integer i = 0; i < 3; i++) { }");
    expect(syntaxErrors(document)).toEqual([]);
  });

  it("accepts an assignment, a declaration or nothing as the start of a for loop", async () => {
    for (const start of ["i = 0", "Integer i = 0", "Integer i", "a[0] = 1", ""]) {
      const document = await parseInWorkspace(shared, `for (${start}; i < 3; i++) { }`);
      expect(syntaxErrors(document)).toEqual([]);
    }
  });

  it("accepts a size in an array declaration", async () => {
    for (const source of ["String[5] s;", "String[5][5] t;", "String[5][] t;"]) {
      const document = await parseInWorkspace(shared, source);
      expect(syntaxErrors(document)).toEqual([]);
      expect(isVariableDeclaration(document.parseResult.value.elements[0])).toBe(true);
    }
  });

  it("accepts a sized array declaration as the start of a for loop", async () => {
    const document = await parseInWorkspace(shared, "for (Integer[3] a; ; ) {}");
    expect(syntaxErrors(document)).toEqual([]);
  });

  it("accepts a foreach loop over a collection", async () => {
    const document = await parseInWorkspace(shared, "foreach (String s in a) { }");
    expect(syntaxErrors(document)).toEqual([]);
    expect(isForeachStatement(document.parseResult.value.elements[0])).toBe(true);
  });

  it("rejects an initializer on a foreach loop's variable", async () => {
    const document = await parseInWorkspace(shared, 'foreach (String s = "x" in a) { }');
    expect(syntaxErrors(document)).not.toEqual([]);
  });

  it("rejects an array as a foreach loop's variable", async () => {
    const document = await parseInWorkspace(shared, "foreach (String[] r in a) { }");
    expect(syntaxErrors(document)).not.toEqual([]);
  });

  it("rejects a foreach loop without a braced body", async () => {
    const document = await parseInWorkspace(shared, "foreach (String s in a) print(s);");
    expect(syntaxErrors(document)).not.toEqual([]);
  });

  it("accepts a try with a catch", async () => {
    const document = await parseInWorkspace(shared, "try { a; } catch { b; }");
    expect(syntaxErrors(document)).toEqual([]);
    expect(isTryCatchStatement(document.parseResult.value.elements[0])).toBe(true);
  });

  it("rejects a try without a catch", async () => {
    const document = await parseInWorkspace(shared, "try { a; }");
    expect(syntaxErrors(document)).not.toEqual([]);
  });

  it("rejects a catch with a parameter", async () => {
    const document = await parseInWorkspace(shared, "try { a; } catch (String e) { b; }");
    expect(syntaxErrors(document)).not.toEqual([]);
  });

  it("rejects a try or catch without braces", async () => {
    expect(syntaxErrors(await parseInWorkspace(shared, "try a; catch { b; }"))).not.toEqual([]);
    expect(syntaxErrors(await parseInWorkspace(shared, "try { a; } catch b;"))).not.toEqual([]);
  });

  it("accepts a throw of an expression", async () => {
    const document = await parseInWorkspace(shared, 'throw "a" + b;');
    expect(syntaxErrors(document)).toEqual([]);
    expect(isThrowStatement(document.parseResult.value.elements[0])).toBe(true);
  });

  it("rejects a throw without a value", async () => {
    const document = await parseInWorkspace(shared, "throw;");
    expect(syntaxErrors(document)).not.toEqual([]);
  });

  it("accepts a struct with fields and methods", async () => {
    const source = "struct Car { String brand; Void print() { printLine(this.brand); } };";
    const document = await parseInWorkspace(shared, source);
    expect(syntaxErrors(document)).toEqual([]);
    const struct = document.parseResult.value.elements[0];
    expect(isStruct(struct) && struct.members.length).toBe(2);
  });

  it("accepts a struct declared inside a block", async () => {
    const source = 'try { struct Abc { String t; }; throw "x"; } catch { printLine(error); }';
    expect(syntaxErrors(await parseInWorkspace(shared, source))).toEqual([]);
  });

  it("parses this, in any case, as an expression that cannot be called", async () => {
    const document = await parseInWorkspace(shared, "This.brand;");
    expect(syntaxErrors(document)).toEqual([]);
    const call = document.parseResult.value.elements[0];
    expect(isMemberCall(call) && isThisExpression(call.previous)).toBe(true);
    expect(syntaxErrors(await parseInWorkspace(shared, "this();"))).not.toEqual([]);
  });

  it("accepts an empty struct", async () => {
    const document = await parseInWorkspace(shared, "struct Empty { };");
    expect(syntaxErrors(document)).toEqual([]);
    expect(isStruct(document.parseResult.value.elements[0])).toBe(true);
  });

  it("rejects a struct without its closing semicolon", async () => {
    const document = await parseInWorkspace(shared, "struct Car { String brand; }");
    expect(syntaxErrors(document)).not.toEqual([]);
  });

  it("accepts keywords regardless of case", async () => {
    const source =
      "Struct S { String a; }; If (TRUE) { x = NIL; } Else { While (False) { BREAK; } }";
    expect(syntaxErrors(await parseInWorkspace(shared, source))).toEqual([]);
  });

  it("still parses an index with a number as an expression", async () => {
    expect(await parseGrouped("a[5] = x;")).toBe("(a[5] = x)");
    expect(await parseGrouped("g[1][2] = x;")).toBe("(g[1][2] = x)");
  });

  it("does not accept and or or as operators", async () => {
    const andDocument = await parseInWorkspace(shared, "true and false;");
    const orDocument = await parseInWorkspace(shared, "true or false;");
    expect(syntaxErrors(andDocument)).not.toEqual([]);
    expect(syntaxErrors(orDocument)).not.toEqual([]);
  });

  it("accepts a Long literal with an L suffix", async () => {
    expect(await parseGrouped("576460752303423488L;")).toBe("576460752303423488L");
  });

  it("does not accept an exponent in a number literal", async () => {
    const document = await parseInWorkspace(shared, "1e3;");
    expect(syntaxErrors(document)).not.toEqual([]);
  });

  it("ends a string at its closing quote, not at an escaped one", async () => {
    expect(await parseGrouped('"a\\"b" + "c";')).toBe('("a\\"b" + "c")');
    expect(await parseGrouped("'it\\'s' + 'c';")).toBe(`("it's" + "c")`);
    expect(await parseGrouped('"a\\\\" + "c";')).toBe('("a\\\\" + "c")');
  });

  async function parseIf(source: string): Promise<IfStatement> {
    const document = await parseInWorkspace(shared, source);
    expect(syntaxErrors(document)).toEqual([]);
    const statement = document.parseResult.value.elements[0];
    if (!isIfStatement(statement)) {
      throw new Error("Expected an if statement.");
    }
    return statement;
  }

  it("accepts a single statement without braces as an if and an else branch", async () => {
    const statement = await parseIf("if (a) b = 1; else b = 2;");
    expect(grouped(statement.thenBranch)).toBe("(b = 1)");
    expect(grouped(statement.elseBranch)).toBe("(b = 2)");
  });

  it("accepts a braced branch next to an unbraced one", async () => {
    const unbracedElse = await parseIf("if (a) { b = 1; } else b = 2;");
    const unbracedThen = await parseIf("if (a) b = 1; else { b = 2; }");
    expect(isBlock(unbracedElse.thenBranch)).toBe(true);
    expect(isBlock(unbracedThen.elseBranch)).toBe(true);
  });

  it("reads else if as an else whose branch is an if", async () => {
    const statement = await parseIf("if (a) b = 1; else if (c) b = 2; else b = 3;");
    const elseIf = statement.elseBranch;
    expect(isIfStatement(elseIf) && grouped(elseIf.condition)).toBe("c");
    expect(isIfStatement(elseIf) && grouped(elseIf.elseBranch)).toBe("(b = 3)");
  });

  it("binds a dangling else to the nearest if", async () => {
    const outer = await parseIf("if (a) if (c) b = 1; else b = 2;");
    const inner = outer.thenBranch;
    expect(outer.elseBranch).toBeUndefined();
    expect(isIfStatement(inner) && grouped(inner.elseBranch)).toBe("(b = 2)");
  });

  it("accepts a declaration as an unbraced branch", async () => {
    const document = await parseInWorkspace(shared, "if (a) Integer i = 1; else String s;");
    expect(syntaxErrors(document)).toEqual([]);
    const [statement] = document.parseResult.value.elements;
    expect(isIfStatement(statement) && isVariableDeclaration(statement.thenBranch)).toBe(true);
    expect(isIfStatement(statement) && isVariableDeclaration(statement.elseBranch)).toBe(true);
  });

  it("accepts break and continue as statements in loops", async () => {
    const document = await parseInWorkspace(
      shared,
      "while (a) { if (b) break; continue; } for (;;) { break; }",
    );
    expect(syntaxErrors(document)).toEqual([]);
    const [loop, forLoop] = document.parseResult.value.elements;
    expect(isWhileStatement(loop) && isForStatement(forLoop)).toBe(true);
    const [branch, next] = isWhileStatement(loop) ? loop.body.elements : [];
    expect(isIfStatement(branch) && isBreakStatement(branch.thenBranch)).toBe(true);
    expect(isContinueStatement(next)).toBe(true);
  });

  it("accepts break and continue outside a loop", async () => {
    const document = await parseInWorkspace(shared, "break; continue;");
    expect(syntaxErrors(document)).toEqual([]);
    const [breakStatement, continueStatement] = document.parseResult.value.elements;
    expect(isBreakStatement(breakStatement)).toBe(true);
    expect(isContinueStatement(continueStatement)).toBe(true);
  });

  it("does not report break as an unresolved name", async () => {
    const document = await parseInWorkspace(shared, "while (true) { break; }", {
      validation: true,
    });
    const messages = (document.diagnostics ?? []).map((d) => d.message);
    expect(messages).toEqual([]);
  });

  // The parser reports an ambiguity only when it first predicts on input that reaches it, so each
  // sample is parsed by a parser of its own.
  it("parses if and else branches without reporting an ambiguity", async () => {
    const samples = [
      "if (a) { b = 1; } else { b = 2; }",
      "if (a) b = 1; else if (c) b = 2; else b = 3;",
      "if (a) if (c) b = 1; else b = 2;",
      "{ if (a) if (c) b = 1; else b = 2; else b = 3; }",
      "Integer f() { if (a) return 1; return 2; }",
      "if (a) Integer i = 1; else if (c) String s; else b = 2;",
    ];
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    try {
      for (const sample of samples) {
        const { Implementation } = await createCrmscriptServices(EmptyFileSystem);
        Implementation.parser.LangiumParser.parse(sample);
      }
      expect(log).not.toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
  });

  it("parses the start of a for loop without reporting an ambiguity", async () => {
    const samples = [
      "for (i = 0; i < 3; i++) {}",
      "for (Integer i = 0; i < 3; i++) {}",
      "for (Integer[] a; ; ) {}",
      "for (a[0] = 1; ; ) {}",
      "for (;;) {}",
    ];
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    try {
      for (const sample of samples) {
        const { Implementation } = await createCrmscriptServices(EmptyFileSystem);
        Implementation.parser.LangiumParser.parse(sample);
      }
      expect(log).not.toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
  });

  it("parses foreach and for loops without reporting an ambiguity", async () => {
    const samples = [
      'foreach (String s in t.split(",")) {}',
      "foreach (String s in grid[1]) {}",
      "for (Integer i = 0; i < 3; i++) {}",
    ];
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    try {
      for (const sample of samples) {
        const { Implementation } = await createCrmscriptServices(EmptyFileSystem);
        Implementation.parser.LangiumParser.parse(sample);
      }
      expect(log).not.toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
  });

  it("parses sized array declarations and numeric indexes without reporting an ambiguity", async () => {
    const samples = [
      "String[5] s;",
      "String[5][5] t;",
      "String[5][] u;",
      "a[5] = x;",
      "g[1][2] = x;",
      "a[5];",
      "for (Integer[3] a; ; ) {}",
      "for (a[3] = 1; ; ) {}",
      "if (c) String[5] s;",
      "if (c) a[5] = 1;",
    ];
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    try {
      for (const sample of samples) {
        const { Implementation } = await createCrmscriptServices(EmptyFileSystem);
        Implementation.parser.LangiumParser.parse(sample);
      }
      expect(log).not.toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
  });

  it("parses struct declarations without reporting an ambiguity", async () => {
    const samples = [
      "struct Car { String brand; String[] parts; Void print() { } };",
      "if (true) { struct A { Integer a = 1; }; A a; }",
    ];
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    try {
      for (const sample of samples) {
        const { Implementation } = await createCrmscriptServices(EmptyFileSystem);
        Implementation.parser.LangiumParser.parse(sample);
      }
      expect(log).not.toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
  });

  it("parses comparisons without reporting an ambiguity", async () => {
    const samples = ["(a < b) == (c < d);", "a <= b && c != d || e > f;", "a + b >= c;"];
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    try {
      for (const sample of samples) {
        const { Implementation } = await createCrmscriptServices(EmptyFileSystem);
        Implementation.parser.LangiumParser.parse(sample);
      }
      expect(log).not.toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
  });
});
