import { describe, expect, it } from "vite-plus/test";
import type { Class } from "../../src/generated/ast.js";
import {
  createClassArrayType,
  createClassType,
  createFunctionType,
  createIntegerType,
  createStringType,
  isClassType,
  isFunctionType,
  typeToString,
} from "../../src/type-system/descriptions.js";

function createFakeClass(name: string): Class {
  return {
    $type: "Class",
    name,
    constructors: [],
    members: [],
    $container: {} as Class["$container"],
  } as Class;
}

describe("type-system/descriptions", () => {
  it("creates class descriptions and preserves array state", () => {
    const classType = createClassType(createFakeClass("Customer"));
    const arrayType = createClassArrayType(createFakeClass("Customer"));

    expect(isClassType(classType)).toBe(true);
    expect(isClassType(arrayType)).toBe(true);
    expect(arrayType.isArray).toBe(true);
  });

  it("formats function and class types as readable strings", () => {
    const functionType = createFunctionType(createStringType(), [
      { name: "id", type: createIntegerType() },
    ]);

    expect(isFunctionType(functionType)).toBe(true);
    expect(typeToString(createClassType(createFakeClass("Customer")))).toBe("Customer");
    expect(typeToString(functionType)).toBe("(id: Integer) => String");
  });
});
