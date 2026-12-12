import { describe, expect, it } from "vite-plus/test";
import {
  isSignInCancelled,
  SignInCancelledError,
  untilAborted,
} from "../src/shared/auth/signInCancelled";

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

describe("untilAborted", () => {
  it("resolves with the step's result when the sign-in is not aborted", async () => {
    await expect(untilAborted(Promise.resolve("ok"), new AbortController().signal)).resolves.toBe(
      "ok",
    );
  });

  it("stops waiting for a step that never settles when the sign-in is aborted", async () => {
    const abort = new AbortController();
    const waiting = untilAborted(new Promise<string>(() => {}), abort.signal);
    abort.abort(new Error("Sign-in timed out. Try signing in again."));
    await expect(waiting).rejects.toThrow("Sign-in timed out.");
  });

  it("rejects at once, as a cancellation when the reason is no error, if already aborted", async () => {
    const abort = new AbortController();
    abort.abort("stopped");
    await expect(untilAborted(Promise.resolve("ok"), abort.signal)).rejects.toBeInstanceOf(
      SignInCancelledError,
    );
  });
});
