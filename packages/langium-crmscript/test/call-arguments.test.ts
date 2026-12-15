import { describe, expect, it } from "vite-plus/test";
import {
  createClassType,
  createEnumType,
  createErrorType,
  createNilType,
} from "../src/type-system/descriptions.js";
import { argumentsFit, fittingSignature } from "../src/type-system/call-arguments.js";
import type { Enum } from "../src/generated/ast.js";
import { createFakeClass } from "./helpers/fake-class.js";

describe("type-system/call-arguments", () => {
  const integer = createClassType(createFakeClass("Integer"));
  const string = createClassType(createFakeClass("String"));
  const generic = createClassType(createFakeClass("Generic"));

  it("fits arguments that match the parameters in number and type", () => {
    expect(argumentsFit([integer, string], [integer, string])).toBe(true);
  });

  it("does not fit a different number of arguments", () => {
    expect(argumentsFit([integer], [])).toBe(false);
    expect(argumentsFit([integer], [integer, integer])).toBe(false);
  });

  it("does not fit an argument of another class", () => {
    expect(argumentsFit([string], [integer])).toBe(false);
  });

  it("fits nil and any class to a Generic parameter, but not a Generic to another class", () => {
    expect(argumentsFit([generic, generic], [integer, createNilType()])).toBe(true);
    expect(argumentsFit([string], [generic])).toBe(false);
  });

  it("fits an argument or parameter whose type is unknown", () => {
    const error = createErrorType("Unknown");
    expect(argumentsFit([string], [error])).toBe(true);
    expect(argumentsFit([error], [string])).toBe(true);
    // The cast is safe because an enum type only reads the literal's identity.
    expect(argumentsFit([string], [createEnumType({} as Enum)])).toBe(true);
  });

  it("chooses the first signature the arguments fit", () => {
    const signatures = [[], [string], [integer], [generic]];
    expect(fittingSignature(signatures, [integer])).toBe(2);
    expect(fittingSignature(signatures, [createNilType()])).toBe(1);
  });

  it("chooses no signature when none fits", () => {
    expect(fittingSignature([[], [string]], [integer])).toBeUndefined();
  });
});
