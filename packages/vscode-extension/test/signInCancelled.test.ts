import { describe, expect, it } from "vite-plus/test";
import { isSignInCancelled, SignInCancelledError } from "../src/shared/auth/signInCancelled";

describe("isSignInCancelled", () => {
  it("recognizes our own cancellation, also after it lost its class", () => {
    expect(isSignInCancelled(new SignInCancelledError())).toBe(true);
    const relayed = Object.assign(new Error("Sign-in was cancelled."), {
      name: "SignInCancelledError",
    });
    expect(isSignInCancelled(relayed)).toBe(true);
  });

  it("recognizes VS Code's consent dialog and its CancellationError", () => {
    expect(isSignInCancelled(new Error("User did not consent to login."))).toBe(true);
    expect(isSignInCancelled(Object.assign(new Error("Canceled"), { name: "Canceled" }))).toBe(
      true,
    );
  });

  it("does not treat other failures as cancelling", () => {
    expect(isSignInCancelled(new Error("fetch failed"))).toBe(false);
    expect(isSignInCancelled("User did not consent to login.")).toBe(false);
  });
});
