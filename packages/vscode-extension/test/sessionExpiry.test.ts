import { describe, expect, it } from "vite-plus/test";
import {
  computeExpiresAt,
  DEFAULT_TOKEN_LIFETIME_SECONDS,
  EXPIRY_MARGIN_MS,
  expiryTimerDelay,
  isExpired,
} from "../src/providers/sessionExpiry";

const NOW = 1_700_000_000_000;

describe("computeExpiresAt", () => {
  it("adds expires_in seconds to now", () => {
    expect(computeExpiresAt(NOW, 1800)).toBe(NOW + 1800 * 1000);
  });

  it.each([undefined, null, "3600", 0, -5, Number.NaN, Number.POSITIVE_INFINITY])(
    "falls back to the default lifetime for %s",
    (expiresIn) => {
      expect(computeExpiresAt(NOW, expiresIn)).toBe(NOW + DEFAULT_TOKEN_LIFETIME_SECONDS * 1000);
    },
  );
});

describe("isExpired", () => {
  it("is false well before expiry", () => {
    expect(isExpired(NOW + 10 * 60 * 1000, NOW)).toBe(false);
  });

  it("is true within the margin before expiry", () => {
    expect(isExpired(NOW + EXPIRY_MARGIN_MS - 1, NOW)).toBe(true);
    expect(isExpired(NOW + EXPIRY_MARGIN_MS, NOW)).toBe(true);
    expect(isExpired(NOW + EXPIRY_MARGIN_MS + 1, NOW)).toBe(false);
  });

  it("is true after expiry", () => {
    expect(isExpired(NOW - 1, NOW)).toBe(true);
  });

  it("honours a custom margin", () => {
    expect(isExpired(NOW + 1, NOW, 0)).toBe(false);
    expect(isExpired(NOW, NOW, 0)).toBe(true);
  });

  it.each([undefined, null, "123", Number.NaN])("treats %s as expired", (expiresAt) => {
    expect(isExpired(expiresAt, NOW)).toBe(true);
  });
});

describe("expiryTimerDelay", () => {
  it("waits until the margin before expiry", () => {
    expect(expiryTimerDelay(NOW + 3600 * 1000, NOW)).toBe(3600 * 1000 - EXPIRY_MARGIN_MS);
  });

  it("is zero for a session that is already expired", () => {
    expect(expiryTimerDelay(NOW - 1000, NOW)).toBe(0);
  });

  it("is capped at the largest setTimeout delay", () => {
    expect(expiryTimerDelay(NOW + 365 * 24 * 3600 * 1000, NOW)).toBe(2 ** 31 - 1);
  });
});
