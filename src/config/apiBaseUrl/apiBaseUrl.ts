/**
 * Validates the configured backend URL. Fails loudly so a bad deployment is noticed immediately
 * instead of sending requests (or credentials) to the wrong place.
 */
export function parseApiBaseUrl(raw: string | undefined, isProduction: boolean): string {
  if (!raw?.trim()) {
    throw new Error("VITE_API_BASE_URL is not set. Copy .env.example to .env.development and set the backend URL.");
  }

  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new Error(`VITE_API_BASE_URL is not a valid URL: "${raw}"`);
  }

  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("VITE_API_BASE_URL must start with http:// or https://");
  }
  if (isProduction && url.protocol !== "https:") {
    throw new Error("VITE_API_BASE_URL must use https:// in production builds.");
  }
  if (url.username || url.password) {
    throw new Error("VITE_API_BASE_URL must not contain credentials.");
  }

  return `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
}

/** Backend base URL with no trailing slash, e.g. "https://api.example.com". */
const configured = parseApiBaseUrl(import.meta.env.VITE_API_BASE_URL, import.meta.env.PROD);

// Keep local development same-site when switching between localhost and a LAN address.
const api = new URL(configured);
const isLocalHost = (host: string) => host === "localhost" || /^192\.168\.\d{1,3}\.\d{1,3}$/.test(host);
if (import.meta.env.MODE === "development" && api.protocol === "http:" &&
    isLocalHost(api.hostname) && isLocalHost(location.hostname)) {
  api.hostname = location.hostname;
}
export const API_BASE_URL = api.href.replace(/\/$/, "");
