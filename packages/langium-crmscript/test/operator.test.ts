import { describe, expect, it } from "vite-plus/test";
import {
  createClassType,
  createErrorType,
  createFunctionType,
  createNilType,
} from "../src/type-system/descriptions.js";
import {
  canBeIndexed,
  isLegalCondition,
  isLegalIndex,
  isLegalOperation,
} from "../src/type-system/operator.js";
import { createFakeClass, createFakeStruct } from "./helpers/fake-class.js";

describe("type-system/operator", () => {
  const integer = createClassType(createFakeClass("Integer"));
  const float = createClassType(createFakeClass("Float"));
  const long = createClassType(createFakeClass("Long"));
  const byte = createClassType(createFakeClass("Byte"));
  const string = createClassType(createFakeClass("String"));
  const bool = createClassType(createFakeClass("Bool"));
  const dateTimeClass = createFakeClass("DateTime");
  const dateTime = createClassType(dateTimeClass);
  const generic = createClassType(createFakeClass("Generic"));
  const companyClass = createFakeClass("Company");
  const company = createClassType(companyClass);
  const integerArray = createClassType(integer.literal, 1);
  const nil = createNilType();
  const unknown = createErrorType("unknown");
  const home = createClassType(createFakeStruct("Home"));

  it("allows arithmetic on two operands of the same number class", () => {
    for (const number of [integer, float, long, byte]) {
      expect(isLegalOperation("*", number, number)).toBe(true);
    }
  });

  it("refuses arithmetic on two different number classes", () => {
    expect(isLegalOperation("+", integer, float)).toBe(false);
    expect(isLegalOperation("-", long, integer)).toBe(false);
  });

  it("allows joining two Strings with + and +=", () => {
    expect(isLegalOperation("+", string, string)).toBe(true);
    expect(isLegalOperation("+=", string, string)).toBe(true);
  });

  it("refuses joining a String and a number", () => {
    expect(isLegalOperation("+", string, integer)).toBe(false);
    expect(isLegalOperation("+=", string, integer)).toBe(false);
  });

  it("refuses other arithmetic on Strings", () => {
    expect(isLegalOperation("-", string, string)).toBe(false);
  });

  it("allows unary and postfix arithmetic only on numbers", () => {
    expect(isLegalOperation("-", float)).toBe(true);
    expect(isLegalOperation("++", integer)).toBe(true);
    expect(isLegalOperation("++", string)).toBe(false);
    expect(isLegalOperation("+", string)).toBe(false);
  });

  it("allows logical operators only on Bools", () => {
    expect(isLegalOperation("&&", bool, bool)).toBe(true);
    expect(isLegalOperation("||", bool, integer)).toBe(false);
    expect(isLegalOperation("!", integer)).toBe(false);
  });

  it("allows comparing two values of the same class", () => {
    expect(isLegalOperation("<", integer, integer)).toBe(true);
    expect(isLegalOperation("==", company, createClassType(companyClass))).toBe(true);
  });

  it("refuses comparing values of different classes", () => {
    expect(isLegalOperation("==", integer, string)).toBe(false);
    expect(isLegalOperation("!=", integer, integerArray)).toBe(false);
  });

  it("allows comparing arrays only for equality", () => {
    const otherIntegerArray = createClassType(integer.literal, 1);
    expect(isLegalOperation("==", integerArray, otherIntegerArray)).toBe(true);
    expect(isLegalOperation("<", integerArray, otherIntegerArray)).toBe(false);
  });

  it("refuses every operator on Date, DateTime and Time", () => {
    expect(isLegalOperation("-", dateTime, dateTime)).toBe(false);
    expect(isLegalOperation("<", dateTime, createClassType(dateTimeClass))).toBe(false);
  });

  it("allows comparing a class with nil only for equality", () => {
    expect(isLegalOperation("==", company, nil)).toBe(true);
    expect(isLegalOperation("!=", nil, company)).toBe(true);
    expect(isLegalOperation("<", company, nil)).toBe(false);
  });

  it("refuses comparing a Date, DateTime or Time with nil", () => {
    expect(isLegalOperation("==", dateTime, nil)).toBe(false);
  });

  it("refuses operators and indexing on a function that is not called", () => {
    const count = createFunctionType(integer, []);
    expect(isLegalOperation("+", count, integer)).toBe(false);
    expect(canBeIndexed(count)).toBe(false);
  });

  it("refuses arithmetic and logic on a struct, even one named like a built-in class", () => {
    const integerStruct = createClassType(createFakeStruct("Integer"));
    const boolStruct = createClassType(createFakeStruct("Bool"));

    expect(isLegalOperation("+", integerStruct, integerStruct)).toBe(false);
    expect(isLegalOperation("++", integerStruct)).toBe(false);
    expect(isLegalOperation("&&", boolStruct, boolStruct)).toBe(false);
  });

  it("refuses comparing a struct with a struct of its type or with nil", () => {
    expect(isLegalOperation("==", home, home)).toBe(false);
    expect(isLegalOperation("!=", home, home)).toBe(false);
    expect(isLegalOperation("==", home, nil)).toBe(false);
    expect(isLegalOperation("==", nil, home)).toBe(false);
  });

  it("refuses arithmetic on nil", () => {
    expect(isLegalOperation("+", nil, integer)).toBe(false);
  });

  it("does not judge an operand of unknown type or a Generic", () => {
    expect(isLegalOperation("-", unknown, string)).toBe(true);
    expect(isLegalOperation("+", generic, integer)).toBe(true);
  });

  it("leaves assignment to the assignment check", () => {
    expect(isLegalOperation("=", integer, string)).toBe(true);
  });

  it("indexes only arrays", () => {
    expect(canBeIndexed(integerArray)).toBe(true);
    expect(canBeIndexed(integer)).toBe(false);
    expect(canBeIndexed(unknown)).toBe(true);
  });

  it("takes only an Integer as an index", () => {
    expect(isLegalIndex(integer)).toBe(true);
    expect(isLegalIndex(string)).toBe(false);
    expect(isLegalIndex(long)).toBe(false);
  });

  it("takes a Bool as a condition", () => {
    expect(isLegalCondition(bool)).toBe(true);
  });

  it("refuses an Integer as a condition", () => {
    expect(isLegalCondition(integer)).toBe(false);
  });

  it("refuses an array of Bools as a condition", () => {
    expect(isLegalCondition(createClassType(bool.literal, 1))).toBe(false);
  });

  it("refuses nil as a condition", () => {
    expect(isLegalCondition(nil)).toBe(false);
  });

  it("does not judge a Generic condition", () => {
    expect(isLegalCondition(generic)).toBe(true);
  });

  it("does not judge a condition of unknown type", () => {
    expect(isLegalCondition(unknown)).toBe(true);
  });
});
