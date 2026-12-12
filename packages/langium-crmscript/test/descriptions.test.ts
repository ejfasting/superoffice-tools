import { describe, expect, it } from "vite-plus/test";
import {
  createClassArrayType,
  createClassType,
  createFunctionType,
  isClassType,
  typeToString,
} from "../src/type-system/descriptions.js";
import { createFakeClass } from "./helpers/fake-class.js";

describe("type-system/descriptions", () => {
  it("creates class descriptions and preserves array state", () => {
    const classType = createClassType(createFakeClass("Customer"));
    const arrayType = createClassArrayType(createFakeClass("Customer"));

    expect(isClassType(classType)).toBe(true);
    expect(isClassType(arrayType)).toBe(true);
    expect(arrayType.isArray).toBe(true);
  });

  it("formats a class type as the class name", () => {
    expect(typeToString(createClassType(createFakeClass("Customer")))).toBe("Customer");
  });

  it("formats a function type as its signature", () => {
    const functionType = createFunctionType(createClassType(createFakeClass("String")), [
      { name: "id", type: createClassType(createFakeClass("Integer")) },
    ]);

    expect(typeToString(functionType)).toBe("(id: Integer) => String");
  });
});
