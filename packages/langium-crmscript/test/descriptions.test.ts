import { describe, expect, it } from "vite-plus/test";
import {
  createClassType,
  createFunctionType,
  typeToString,
} from "../src/type-system/descriptions.js";
import { createFakeClass } from "./helpers/fake-class.js";

describe("type-system/descriptions", () => {
  it("formats a class type as the class name", () => {
    expect(typeToString(createClassType(createFakeClass("Customer")))).toBe("Customer");
  });

  it("formats an array type with one pair of brackets per dimension", () => {
    const customer = createFakeClass("Customer");

    expect(typeToString(createClassType(customer, 1))).toBe("Customer[]");
    expect(typeToString(createClassType(customer, 2))).toBe("Customer[][]");
  });

  it("formats a function type as its signature", () => {
    const functionType = createFunctionType(createClassType(createFakeClass("String")), [
      { name: "id", type: createClassType(createFakeClass("Integer")) },
    ]);

    expect(typeToString(functionType)).toBe("(id: Integer) => String");
  });
});
