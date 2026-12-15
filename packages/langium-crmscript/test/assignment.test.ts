import { describe, expect, it, vi } from "vite-plus/test";
import type { BinaryExpression } from "../src/generated/ast.js";
import {
  createClassType,
  createFunctionType,
  createNilType,
} from "../src/type-system/descriptions.js";
import { isAssignable, reportNotAssignable } from "../src/type-system/assignment.js";
import { createFakeClass, createFakeStruct } from "./helpers/fake-class.js";

function createFakeBinaryExpression(): BinaryExpression {
  return {
    $type: "BinaryExpression",
    left: {} as BinaryExpression["left"],
    operator: "=",
    right: {} as BinaryExpression["right"],
  } as BinaryExpression;
}

describe("type-system/assignment", () => {
  const integer = createClassType(createFakeClass("Integer"));
  const float = createClassType(createFakeClass("Float"));
  const string = createClassType(createFakeClass("String"));

  it("assigns a class only to the same class", () => {
    expect(isAssignable(integer, integer)).toBe(true);
    expect(isAssignable(integer, string)).toBe(false);
  });

  it("does not assign an Integer to a Float", () => {
    expect(isAssignable(integer, float)).toBe(false);
  });

  it("matches function types by signature, ignoring parameter names", () => {
    const source = createFunctionType(string, [{ name: "value", type: integer }]);
    const target = createFunctionType(string, [{ name: "id", type: integer }]);

    expect(isAssignable(source, target)).toBe(true);
  });

  it("treats nil as assignable to class types", () => {
    expect(isAssignable(createNilType(), createClassType(createFakeClass("Customer")))).toBe(true);
  });

  it("does not assign nil to a struct, but does to an array of structs", () => {
    const car = createFakeStruct("Car");

    expect(isAssignable(createNilType(), createClassType(car))).toBe(false);
    expect(isAssignable(createNilType(), createClassType(car, 1))).toBe(true);
  });

  it("assigns a struct to a Generic", () => {
    const generic = createClassType(createFakeClass("Generic"));

    expect(isAssignable(createClassType(createFakeStruct("Car")), generic)).toBe(true);
  });

  it("does not assign a class array to a single class", () => {
    const customer = createFakeClass("Customer");

    expect(isAssignable(createClassType(customer, 1), createClassType(customer))).toBe(false);
  });

  it("assigns an array only to an array of the same number of dimensions", () => {
    const customer = createFakeClass("Customer");

    expect(isAssignable(createClassType(customer, 2), createClassType(customer, 2))).toBe(true);
    expect(isAssignable(createClassType(customer, 2), createClassType(customer, 1))).toBe(false);
    expect(isAssignable(createClassType(customer, 1), createClassType(customer, 2))).toBe(false);
  });

  it("assigns any class value and nil to a Generic", () => {
    const generic = createClassType(createFakeClass("Generic"));

    expect(isAssignable(integer, generic)).toBe(true);
    expect(isAssignable(createClassType(createFakeClass("Customer"), 1), generic)).toBe(true);
    expect(isAssignable(createNilType(), generic)).toBe(true);
  });

  it("does not assign a single value to an array of Generic", () => {
    expect(isAssignable(integer, createClassType(createFakeClass("Generic"), 1))).toBe(false);
  });

  it("does not assign a Generic to another class without a cast", () => {
    expect(isAssignable(createClassType(createFakeClass("Generic")), integer)).toBe(false);
  });

  it("reports class assignment errors through the validation acceptor", () => {
    const accept = vi.fn();
    const expr = createFakeBinaryExpression();

    reportNotAssignable(
      createClassType(createFakeClass("User")),
      createClassType(createFakeClass("Ticket")),
      accept,
      { node: expr, property: "right" },
    );

    expect(accept).toHaveBeenCalledTimes(1);
    expect(accept).toHaveBeenCalledWith(
      "error",
      "A value of type 'User' cannot be used where a value of type 'Ticket' is expected.",
      expect.objectContaining({
        node: expr,
        property: "right",
      }),
    );
  });
});
