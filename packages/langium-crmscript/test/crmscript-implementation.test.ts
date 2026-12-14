import { beforeAll, describe, expect, it } from "vite-plus/test";
import type { AstNode, LangiumDocument } from "langium";
import type { LangiumSharedServices } from "langium/lsp";
import {
  isBinaryExpression,
  isBooleanExpression,
  isIndexExpression,
  isMemberCall,
  isNumberExpression,
  isPostfixExpression,
  isStringExpression,
  isUnaryExpression,
  type ImplementationModel,
} from "../src/generated/ast.js";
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
    return grouped(document.parseResult.value.statements[0]);
  }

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
});
