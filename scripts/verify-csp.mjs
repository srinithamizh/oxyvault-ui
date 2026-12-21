import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const [, , target, backend] = process.argv;
assert(target && backend, "Usage: npm run verify:csp -- <build-directory-or-https-ui-url> <https-api-url>");
const api = new URL(backend);
assert.equal(api.protocol, "https:");
const read = file => readFileSync(file, "utf8");

function directives(policy) {
  assert(policy, "Missing Content-Security-Policy");
  const rules = new Map();
  for (const part of policy.split(";").filter(p => p.trim())) {
    const [name, ...values] = part.trim().split(/\s+/);
    assert(!rules.has(name), "Duplicate CSP directive " + name);
    rules.set(name, values.sort());
  }
  return rules;
}

function verify(policy, header) {
  const expected = {
    "script-src": "'self'", "script-src-attr": "'none'", "base-uri": "'none'",
    "object-src": "'none'", "form-action": "'self'", "frame-src": "'none'",
    "worker-src": "'none'", "upgrade-insecure-requests": "",
    "style-src": "'self' https://fonts.googleapis.com",
    "font-src": "'self' https://fonts.gstatic.com", "img-src": "'self' data:",
  };
  if (header) expected["frame-ancestors"] = "'none'";
  else {
    expected["default-src"] = "'none'";
    expected["connect-src"] = "'self' " + api.origin + " wss://" + api.host;
  }
  const rules = directives(policy);
  for (const [key, value] of Object.entries(expected)) {
    assert.deepEqual(rules.get(key), value.split(" ").filter(Boolean).sort(), "Unexpected " + key);
  }
  for (const key of rules.keys()) assert(Object.hasOwn(expected, key), "Review unexpected directive " + key);
}

let html;
if (/^https:\/\//.test(target)) {
  const response = await fetch(target, { redirect: "error", signal: AbortSignal.timeout(10000) });
  assert(response.ok, "UI returned " + response.status);
  verify(response.headers.get("content-security-policy"), true);
  html = await response.text();
} else {
  html = read(join(target, "index.html"));
  verify(read(join(target, "_headers")).match(/^\s*Content-Security-Policy: (.+)$/mi)?.[1], true);
  const site = JSON.parse(read("vercel.json")).headers.find(rule => rule.source === "/(.*)");
  verify(site?.headers.find(h => h.key === "Content-Security-Policy")?.value, true);
}
const meta = /<meta http-equiv="Content-Security-Policy" content="([^"]+)"/i.exec(html);
assert(meta && meta.index < html.search(/<(script|link|style)\b/i), "CSP must precede resource loads");
verify(meta[1].replaceAll("&#39;", "'"), false);
console.log("Verified CSP headers and HTML policy for " + api.origin);
