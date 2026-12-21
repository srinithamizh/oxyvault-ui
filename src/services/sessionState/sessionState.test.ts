import { beginSession, clearSessionState, getSession } from "./sessionState";

it("keeps only the account ID in memory and distinguishes successive sessions", () => {
  beginSession("alice");
  const first = getSession();
  expect(first).toEqual({ userId: "alice" });
  beginSession("alice");
  expect(getSession()).not.toBe(first);
  expect(window.sessionStorage.length).toBe(0);
  clearSessionState();
  expect(getSession()).toBeNull();
});
