import { describe, expect, it } from "vite-plus/test";
import {
  ApiRequestService,
  REQUEST_TIMEOUT_MS,
  requestErrorMessage,
  TenantChangedError,
} from "../src/services/apiRequestService";
import type { FetchFunction } from "../src/services/apiRequestService";
import type { ApiSession } from "../src/shared/auth/session";
import {
  NotSignedInError,
  SessionExpiredError,
  SESSION_EXPIRED_MESSAGE,
} from "../src/shared/auth/sessionGuard";
import type { HttpRequest } from "../src/shared/webapiTester/apiRequest";
import { MAX_DISPLAY_BYTES } from "../src/shared/webapiTester/responseFormat";
import { FakeGuard } from "./helpers/fakeGuard";

const SESSION: ApiSession = { webApiUri: "https://host/Cust1/api/", accessToken: "token-1" };

interface Call {
  readonly url: string;
  readonly init: RequestInit;
}

function fakeFetch(response: Response, calls: Call[]): FetchFunction {
  return async (url, init) => {
    calls.push({ url, init });
    return response;
  };
}

/**
 * A clock that advances 25 ms per reading.
 * @returns A function that gives the next reading.
 */
function clock(): () => number {
  let time = 0;
  return () => (time += 25);
}

const REQUEST: HttpRequest = {
  method: "GET",
  url: "https://host/Cust1/api/v1/Contact/3",
  headers: { Accept: "application/json" },
};

describe("ApiRequestService.send", () => {
  it("adds the access token and returns status, time, size and headers", async () => {
    const calls: Call[] = [];
    const service = new ApiRequestService(
      new FakeGuard(),
      () => SESSION,
      fakeFetch(
        new Response('{"Name":"Æ"}', {
          status: 200,
          statusText: "OK",
          headers: { "Content-Type": "application/json" },
        }),
        calls,
      ),
      clock(),
    );

    const sent = await service.send(REQUEST, SESSION.webApiUri);

    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe("https://host/Cust1/api/v1/Contact/3");
    expect(calls[0]?.init.method).toBe("GET");
    expect(calls[0]?.init.headers).toEqual({
      Accept: "application/json",
      Authorization: "Bearer token-1",
    });
    expect(sent.fullBody).toBe('{"Name":"Æ"}');
    expect(sent.response).toMatchObject({
      status: 200,
      statusText: "OK",
      durationMs: 25,
      sizeBytes: 13,
      contentType: "application/json",
      body: '{"Name":"Æ"}',
      truncated: false,
    });
    expect(sent.response.headers).toContainEqual(["content-type", "application/json"]);
  });

  it("returns 4xx and 5xx responses instead of throwing", async () => {
    const service = new ApiRequestService(
      new FakeGuard(),
      () => SESSION,
      fakeFetch(new Response("Not found", { status: 404 }), []),
    );
    const sent = await service.send(REQUEST, SESSION.webApiUri);
    expect(sent.response.status).toBe(404);
  });

  it("cuts large bodies for display but keeps the full body", async () => {
    const big = "x".repeat(MAX_DISPLAY_BYTES + 10);
    const service = new ApiRequestService(
      new FakeGuard(),
      () => SESSION,
      fakeFetch(new Response(big), []),
    );
    const sent = await service.send(REQUEST, SESSION.webApiUri);
    expect(sent.fullBody).toHaveLength(MAX_DISPLAY_BYTES + 10);
    expect(sent.response.body).toHaveLength(MAX_DISPLAY_BYTES);
    expect(sent.response.truncated).toBe(true);
    expect(sent.response.sizeBytes).toBe(MAX_DISPLAY_BYTES + 10);
  });

  it("signs out on 401 and throws SessionExpiredError", async () => {
    const guard = new FakeGuard();
    const service = new ApiRequestService(
      guard,
      () => SESSION,
      fakeFetch(new Response("", { status: 401 }), []),
    );
    await expect(service.send(REQUEST, SESSION.webApiUri)).rejects.toBeInstanceOf(
      SessionExpiredError,
    );
    expect(guard.rejectedSessionIds).toEqual(["session-a"]);
  });

  it("sends nothing when signed out", async () => {
    const guard = new FakeGuard();
    guard.sessionId = undefined;
    const calls: Call[] = [];
    const service = new ApiRequestService(
      guard,
      () => undefined,
      fakeFetch(new Response(""), calls),
    );
    await expect(service.send(REQUEST, SESSION.webApiUri)).rejects.toBeInstanceOf(NotSignedInError);
    expect(calls).toHaveLength(0);
  });

  it("sends nothing when another tenant is signed in", async () => {
    const calls: Call[] = [];
    const service = new ApiRequestService(
      new FakeGuard(),
      () => ({ ...SESSION, webApiUri: "https://other/Cust2/api/" }),
      fakeFetch(new Response(""), calls),
    );
    await expect(service.send(REQUEST, SESSION.webApiUri)).rejects.toBeInstanceOf(
      TenantChangedError,
    );
    expect(calls).toHaveLength(0);
  });
});

describe("requestErrorMessage", () => {
  const url = "https://host/Cust1/api/v1/Contact/3";

  it("explains network errors with their cause", () => {
    const error = Object.assign(new TypeError("fetch failed"), {
      cause: new Error("getaddrinfo ENOTFOUND host"),
    });
    expect(requestErrorMessage(error, url)).toBe(
      "Could not reach host (fetch failed: getaddrinfo ENOTFOUND host).",
    );
  });

  it("explains timeouts", () => {
    const error = Object.assign(new Error("aborted"), { name: "TimeoutError" });
    expect(requestErrorMessage(error, url)).toBe(
      `The request timed out after ${REQUEST_TIMEOUT_MS / 1000} s.`,
    );
  });

  it("passes session and other errors through", () => {
    expect(requestErrorMessage(new SessionExpiredError(), url)).toBe(SESSION_EXPIRED_MESSAGE);
    expect(requestErrorMessage(new Error("Other"), url)).toBe("Other.");
    expect(requestErrorMessage("text", url)).toBe("text.");
  });
});
