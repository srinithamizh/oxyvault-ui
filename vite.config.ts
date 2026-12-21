import { execFileSync } from "node:child_process";
import { fileURLToPath, URL } from "node:url";
import { loadEnv, type Plugin } from "vite";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

/**
 * Production builds get a Content-Security-Policy that only allows our own scripts and connections to
 * the configured backend. That limits what an injected script could load or exfiltrate. (Not applied in
 * dev, where Vite's hot reload needs inline scripts.)
 */
function contentSecurityPolicy(apiBaseUrl: string | undefined): Plugin {
  const api = new URL(apiBaseUrl ?? "");
  if (api.protocol !== "https:" || api.username || api.password || api.search || api.hash) {
    throw new Error("Production VITE_API_BASE_URL must be an HTTPS URL without credentials, query or fragment.");
  }

  const policy = [
    "default-src 'none'",
    "script-src 'self'",
    "script-src-attr 'none'",
    "frame-src 'none'",
    "worker-src 'none'",
    "style-src 'self' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data:",
    `connect-src 'self' ${api.origin} wss://${api.host}`,
    "upgrade-insecure-requests",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ].join("; ");

  return {
    name: "oxyvault-content-security-policy",
    apply: "build",
    writeBundle({ dir }) {
      execFileSync(process.execPath, ["scripts/verify-csp.mjs", dir ?? "dist", api.origin], { stdio: "inherit" });
    },
    transformIndexHtml: () => [
      { tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: policy }, injectTo: "head-prepend" },
      { tag: "meta", attrs: { name: "referrer", content: "no-referrer" }, injectTo: "head-prepend" },
    ],
  };
}

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");

  return {
    plugins: [react(), tailwindcss(), command === "build" && contentSecurityPolicy(env.VITE_API_BASE_URL)],
    resolve: {
      alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    },
    test: {
      globals: true,
      environment: "jsdom",
      setupFiles: ["./src/test/setup.ts"],
      css: false,
    },
  };
});
