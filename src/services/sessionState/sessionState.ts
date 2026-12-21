// Each login has a unique identity for detecting late responses, even for the same user.
let session: Readonly<{ userId: string }> | null = null;

try {
  window.sessionStorage.removeItem("oxyvault-access-token");
} catch {
  // Storage can be disabled by the browser.
}

export const getSession = () => session;

export function beginSession(userId: string) {
  session = { userId };
}

export function clearSessionState() {
  session = null;
}
