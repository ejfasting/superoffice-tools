import { describe, expect, it } from "vite-plus/test";
import { isConflictDiffInput, REMOTE_SCHEME } from "../src/shared/explorer/conflictDiff";

describe("isConflictDiffInput", () => {
  const local = { scheme: "file" };

  it("is true for a diff whose left side is the SuperOffice code of a conflict", () => {
    expect(isConflictDiffInput({ original: { scheme: REMOTE_SCHEME }, modified: local })).toBe(
      true,
    );
  });

  it("is false for other diffs, other tabs and no tab", () => {
    expect(
      isConflictDiffInput({ original: { scheme: "superoffice-original" }, modified: local }),
    ).toBe(false);
    expect(isConflictDiffInput({ uri: { scheme: REMOTE_SCHEME } })).toBe(false);
    expect(isConflictDiffInput(undefined)).toBe(false);
  });
});
