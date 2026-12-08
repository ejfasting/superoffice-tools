import { describe, expect, it } from "vite-plus/test";
import { errorMessage } from "../src/shared/errors";

describe("errorMessage", () => {
  it("gives an Error's message and other values as text", () => {
    expect(errorMessage(new TypeError("boom"))).toBe("boom");
    expect(errorMessage("plain")).toBe("plain");
    expect(errorMessage(42)).toBe("42");
  });
});
