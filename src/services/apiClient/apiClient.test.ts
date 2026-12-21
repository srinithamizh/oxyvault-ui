import { vi } from "vitest";
import { ApiError, apiRequest, NetworkError, openAccountSocket, setUnauthorizedHandler } from "./apiClient";
import { clearSessionState, beginSession } from "@/services/sessionState/sessionState";
import { fakeBackend } from "@/test/fakeBackend";

describe("apiRequest", () => {
  beforeEach(() => fakeBackend.install());

  afterEach(() => {
    setUnauthorizedHandler(null);
    clearSessionState();
  });

  it("discards late responses when switching accounts", async () => {
    beginSession("alice");
    fakeBackend.failNext(200, { amount: 100 });
    const pending = apiRequest("/transactions", { method: "POST" });
    beginSession("bob");
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
  });

  it("calls the configured backend with safe defaults", async () => {
    await apiRequest("/auth/validate-username", { query: { username: "a b" } });
    const [request] = fakeBackend.requests;
    expect(request.path).toBe("/auth/validate-username");
    expect(request.query).toEqual({ username: "a b" });
    expect(request.init).toMatchObject({
      credentials: "include",
      cache: "no-store",
      referrerPolicy: "no-referrer",
      mode: "cors",
    });
    expect(request.headers.Accept).toBe("application/json");
  });

  it("only sends the account hint on authenticated requests", async () => {
    await apiRequest("/auth/validate-username", { query: { username: "x" } });
    expect(fakeBackend.requests[0].headers.Authorization).toBeUndefined();

    beginSession("user-42");
    await apiRequest("/auth/validate-username", { query: { username: "x" } });
    expect(fakeBackend.requests[1].headers.Authorization).toBeUndefined();
    expect(fakeBackend.requests[1].headers["X-OxyVault-User"]).toBe("user-42");

    await apiRequest("/auth/validate-username", { query: { username: "x" }, auth: false });
    expect(fakeBackend.requests[2].headers.Authorization).toBeUndefined();
  });

  it("sends JSON bodies with a content type", async () => {
    await apiRequest("/auth/login", { method: "POST", auth: false, body: { identifier: "a", password: "b" } }).catch(() => {});
    const [request] = fakeBackend.requests;
    expect(request.headers["Content-Type"]).toBe("application/json");
    expect(request.body).toEqual({ identifier: "a", password: "b" });
  });

  it("parses bare JSON values such as true", async () => {
    await expect(apiRequest("/auth/validate-username", { query: { username: "free" } })).resolves.toBe(true);
  });

  it("throws an ApiError carrying the status and body", async () => {
    fakeBackend.failNext(409, { code: "X" });
    const attempt = apiRequest("/anything");
    await expect(attempt).rejects.toBeInstanceOf(ApiError);
    await expect(attempt).rejects.toMatchObject({ status: 409, body: { code: "X" } });
  });

  it("can require an exact successful response status", async () => {
    await expect(
      apiRequest("/auth/validate-username", { query: { username: "free" }, expectedStatus: 200 }),
    ).resolves.toBe(true);
    await expect(
      apiRequest("/auth/validate-username", { query: { username: "free" }, expectedStatus: 201 }),
    ).rejects.toMatchObject({ name: "ApiError", status: 200 });
  });

  it("throws a NetworkError when the request never completes", async () => {
    fakeBackend.goOfflineOnce();
    await expect(apiRequest("/anything")).rejects.toBeInstanceOf(NetworkError);
  });

  it("signs the user out on 401 for an authenticated request", async () => {
    const handler = vi.fn();
    setUnauthorizedHandler(handler);
    beginSession("expired");
    fakeBackend.failNext(401);
    await expect(apiRequest("/profile")).rejects.toBeInstanceOf(ApiError);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("does not trigger sign-out for a 401 without an active session (e.g. a wrong password at login)", async () => {
    const handler = vi.fn();
    setUnauthorizedHandler(handler);
    fakeBackend.failNext(401);
    await expect(apiRequest("/auth/login", { method: "POST", auth: false, body: {} })).rejects.toBeInstanceOf(ApiError);
    expect(handler).not.toHaveBeenCalled();
  });

  it("lets the caller cancel without reporting a network error", async () => {
    const controller = new AbortController();
    vi.stubGlobal("fetch", (_input: unknown, init: RequestInit) => {
      return new Promise((_resolve, reject) => {
        init.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
      });
    });
    const attempt = apiRequest("/slow", { signal: controller.signal });
    controller.abort();
    await expect(attempt).rejects.toMatchObject({ name: "AbortError" });
  });
});

describe("account WebSocket", () => {
  it("ends the active session on server revocation", async () => {
    beginSession("alice");
    const unauthorized = vi.fn();
    setUnauthorizedHandler(unauthorized);
    let socket!: WebSocket;
    vi.stubGlobal("WebSocket", class {
      close = vi.fn();
      constructor() { socket = this as unknown as WebSocket; }
    });
    try {
      const watching = openAccountSocket(new AbortController().signal, async () => {});
      socket.onclose?.(new CloseEvent("close", { code: 4401 }));
      await watching;
      expect(unauthorized).toHaveBeenCalledOnce();
    } finally {
      setUnauthorizedHandler(null);
    }
  });

  it("uses the cookie handshake, ignores heartbeats and combines pending changes", async () => {
    beginSession("user-123");
    const send = vi.fn();
    const close = vi.fn();
    let socket!: WebSocket;
    vi.stubGlobal("WebSocket", class {
      send = send;
      close = close;
      constructor(public url: URL) { socket = this as unknown as WebSocket; }
    });
    const controller = new AbortController();
    const revisions: string[] = [];
    const watching = openAccountSocket(controller.signal, async value => { revisions.push(value); });
    expect(String(socket.url)).toMatch(/^wss?:\/\/.+\/changes\/ws$/);
    expect(String(socket.url)).not.toContain("user-123");
    socket.onopen?.(new Event("open"));
    expect(send).not.toHaveBeenCalled();
    for (const data of ["0", "ping", "1.4", "2.4"]) socket.onmessage?.(new MessageEvent("message", { data }));
    await vi.waitFor(() => expect(revisions).toEqual(["0", "2.4"]));
    controller.abort();
    await watching;
    expect(close).toHaveBeenCalledTimes(1);
  });
});
