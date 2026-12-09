import { describe, expect, it } from "vite-plus/test";
import { errorMessage, errorSentence } from "../src/shared/errors";

describe("errorMessage", () => {
  it("gives an Error's message, or the thrown value as text", () => {
    expect(errorMessage(new Error("boom"))).toBe("boom");
    expect(errorMessage("text")).toBe("text");
  });
});

describe("errorSentence", () => {
  it("adds a period only when the message has no final punctuation", () => {
    expect(errorSentence(new Error("fetch failed"))).toBe("fetch failed.");
    expect(errorSentence(new Error("Sign in again."))).toBe("Sign in again.");
    expect(errorSentence(new Error("Really?"))).toBe("Really?");
  });
});
