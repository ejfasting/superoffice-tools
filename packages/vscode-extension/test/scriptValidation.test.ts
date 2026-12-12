import { describe, expect, it } from "vite-plus/test";
import { validationBodyOf, validationProblemOf } from "../src/shared/superoffice/scriptValidation";

describe("validationProblemOf", () => {
  it("finds no problem when the code is valid or there is no result", () => {
    expect(validationProblemOf({ validationResult: { valid: true } })).toBeUndefined();
    expect(validationProblemOf({})).toBeUndefined();
  });

  it("prefers the error information over the deprecated fields", () => {
    const problem = validationProblemOf({
      validationResult: {
        valid: false,
        errorMessage: "old",
        lineNumber: 1,
        errorInformation: { errorMessage: "Missing ';'.", lineNumber: 7 },
      },
    });
    expect(problem).toEqual({ message: "Missing ';'.", line: 7 });
  });

  it("falls back to the deprecated fields, and leaves out a line that is not a line", () => {
    expect(
      validationProblemOf({
        validationResult: { valid: false, errorMessage: "Bad.", lineNumber: 0 },
      }),
    ).toEqual({ message: "Bad.", line: undefined });
  });

  it("says so when SuperOffice gave no reason", () => {
    expect(validationProblemOf({ validationResult: { valid: false } })?.message).toBe(
      "SuperOffice gave no reason.",
    );
  });
});

describe("validationBodyOf", () => {
  const body = { EjscriptId: 3, ValidationResult: { Valid: false } };

  it("reads the script from an error response that carries a validation result", () => {
    expect(validationBodyOf({ response: { status: 400, data: body } })).toBe(body);
  });

  it("leaves other errors, and a 401, to the caller", () => {
    expect(validationBodyOf({ response: { status: 401, data: body } })).toBeUndefined();
    expect(validationBodyOf({ response: { status: 500, data: "oops" } })).toBeUndefined();
    expect(validationBodyOf(new Error("fetch failed"))).toBeUndefined();
  });
});
