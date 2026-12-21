import { API_BASE_URL } from "@/config/apiBaseUrl/apiBaseUrl";
import { getSession } from "@/services/sessionState/sessionState";

/** The server answered with a non-2xx status. */
export class ApiError extends Error {
  readonly status: number;
  readonly body: unknown;

  constructor(status: number, body: unknown) {
    super(`Request failed with status ${status}`);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
  }
}

/** The request never got an answer (offline, DNS, CORS rejection, timeout). */
export class NetworkError extends Error {
  constructor(options?: ErrorOptions) {
    super("Network request failed", options);
    this.name = "NetworkError";
  }
}

export const REQUEST_TIMEOUT_MS = 15_000;

export interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  query?: Record<string, string>;
  signal?: AbortSignal;
  /** Require an exact response status instead of accepting any 2xx response. */
  expectedStatus?: number;
  /** Use the current session. Set to `false` for public endpoints such as login. Defaults to `true`. */
  auth?: boolean;
}

let onUnauthorized: (() => void) | null = null;

/** Registers what happens when an authenticated request is rejected with 401 (e.g. sign the user out). */
export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorized = handler;
}

async function readBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  return sendRequest<T>(path, options);
}

async function sendRequest<T>(path: string, options: RequestOptions): Promise<T> {
  const { method = "GET", body, query, signal, auth = true, expectedStatus } = options;

  const url = new URL(`${API_BASE_URL}${path}`);
  for (const [key, value] of Object.entries(query ?? {})) url.searchParams.set(key, value);

  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const session = auth ? getSession() : null;
  if (session) headers["X-OxyVault-User"] = session.userId;
  if (method !== "GET") headers["X-OxyVault-Client"] = "web";

  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), REQUEST_TIMEOUT_MS);
  const onCallerAbort = () => timeout.abort();
  signal?.addEventListener("abort", onCallerAbort);

  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: auth || path === "/auth/login" ? "include" : "omit",
      cache: "no-store",
      referrerPolicy: "no-referrer",
      mode: "cors",
      signal: timeout.signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error; // the caller cancelled; let it handle the abort
    throw new NetworkError({ cause: error });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onCallerAbort);
  }

  const data = await readBody(response);
  // A late mutation result must never repopulate the next account's cache.
  if (session && session !== getSession() && path !== "/auth/logout") {
    throw new DOMException("Session changed", "AbortError");
  }
  if (!response.ok || (expectedStatus !== undefined && response.status !== expectedStatus)) {
    if (response.status === 423 && session && session === getSession()) window.dispatchEvent(new Event("schedule-blocked"));
    if (response.status === 401 && session && session === getSession()) onUnauthorized?.();
    throw new ApiError(response.status, data);
  }
  return data as T;
}

/** The browser includes the HttpOnly cookie during the WebSocket upgrade. */
export function openAccountSocket(signal: AbortSignal, onRevision: (value: string) => Promise<void>) {
  return new Promise<void>((resolve, reject) => {
    const session = getSession();
    if (!session || signal.aborted) return resolve();
    const url = new URL(API_BASE_URL + "/changes/ws");
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    const socket = new WebSocket(url);
    let closed = false;
    let refreshing = false;
    let pending: string | undefined;
    let timer = window.setTimeout(close, REQUEST_TIMEOUT_MS);

    function close() {
      if (closed) return;
      closed = true;
      window.clearTimeout(timer);
      signal.removeEventListener("abort", close);
      socket.close();
      if (!refreshing) resolve();
    }

    async function refresh() {
      refreshing = true;
      try {
        // Each revision carries both counters. During a refresh only the newest one matters.
        while (pending && !closed) {
          const revision = pending;
          pending = undefined;
          await onRevision(revision);
        }
      } catch (error) {
        reject(error);
        close();
      } finally {
        refreshing = false;
        if (closed) resolve();
      }
    }

    signal.addEventListener("abort", close);
    socket.onopen = () => {
      if (closed || getSession() !== session) return close();
    };
    socket.onmessage = ({ data }) => {
      if (closed || getSession() !== session) return close();
      window.clearTimeout(timer);
      timer = window.setTimeout(close, 40000);
      if (data === "ping") return;
      if (typeof data !== "string" || !/^\d+(\.\d+)?$/.test(data)) return close();
      pending = data;
      if (!refreshing) void refresh();
    };
    socket.onerror = close;
    socket.onclose = ({ code }) => {
      if (!closed && code === 4401 && getSession() === session) onUnauthorized?.();
      close();
    };
  });
}
