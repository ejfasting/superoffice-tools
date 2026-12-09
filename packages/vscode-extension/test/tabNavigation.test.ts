import { describe, expect, it } from "vite-plus/test";
import { nextTabIndex } from "../src/shared/keyboard/tabNavigation";

describe("nextTabIndex", () => {
  it("moves left and right, wrapping around", () => {
    expect(nextTabIndex(3, 0, "ArrowRight")).toBe(1);
    expect(nextTabIndex(3, 2, "ArrowRight")).toBe(0);
    expect(nextTabIndex(3, 0, "ArrowLeft")).toBe(2);
  });

  it("jumps to the first and last tab", () => {
    expect(nextTabIndex(3, 1, "Home")).toBe(0);
    expect(nextTabIndex(3, 1, "End")).toBe(2);
  });
});
