import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, vi } from "vitest";
import "@/i18n/i18n";
import { clearSessionState } from "@/services/sessionState/sessionState";
import { resetMockUsers } from "./mockAuthService";
import { installMatchMedia } from "./matchMedia";

beforeEach(() => {
  installMatchMedia();
  resetMockUsers();
});

afterEach(() => {
  clearSessionState();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
  window.localStorage.clear();
  window.sessionStorage.clear();
  document.documentElement.classList.remove("dark");
  delete document.documentElement.dataset.accent;
});

vi.mock("@/pages/ScheduledPage/schedules", async importOriginal => ({
  ...await importOriginal<object>(),
  notifications: vi.fn(async () => ({ failures: [] })),
}));
