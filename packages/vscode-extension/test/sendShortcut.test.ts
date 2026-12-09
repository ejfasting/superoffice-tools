import { describe, expect, it } from "vite-plus/test";
import { isSendShortcut } from "../src/shared/keyboard/sendShortcut";

describe("isSendShortcut", () => {
  it("accepts Enter with Ctrl or Cmd", () => {
    expect(isSendShortcut({ key: "Enter", ctrlKey: true, metaKey: false })).toBe(true);
    expect(isSendShortcut({ key: "Enter", ctrlKey: false, metaKey: true })).toBe(true);
  });

  it("rejects Enter alone and other keys with Ctrl", () => {
    expect(isSendShortcut({ key: "Enter", ctrlKey: false, metaKey: false })).toBe(false);
    expect(isSendShortcut({ key: "s", ctrlKey: true, metaKey: false })).toBe(false);
  });
});
