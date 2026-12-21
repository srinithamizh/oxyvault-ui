import AuditLogsPage from "@/pages/AuditLogsPage/AuditLogsPage";
import PlansPage from "@/pages/PlansPage/PlansPage";
import ScheduledPage from "@/pages/ScheduledPage/ScheduledPage";
import LendingPage, { InvestmentsPage } from "@/pages/LendingPage/LendingPage";
import DashboardPage from "@/pages/DashboardPage/DashboardPage";
import { UserRole } from "@/types/user";
import type { ReactElement } from "react";
import { Navigate, Route, Routes } from "react-router";
import { pageRoutes, SETTINGS_PATH } from "@/app/navigation";
import { DEFAULT_SETTINGS_SECTION, settingsSections } from "@/app/settingsSections";
import GuestOnly from "@/features/auth/GuestOnly/GuestOnly";
import RequireRole from "@/features/auth/RequireRole/RequireRole";
import RequireAuth from "@/features/auth/RequireAuth/RequireAuth";
import AppShell from "@/layout/AppShell/AppShell";
import AuthLayout from "@/layout/AuthLayout/AuthLayout";
import LoginPage from "@/pages/LoginPage/LoginPage";
import PlaceholderPage from "@/pages/PlaceholderPage/PlaceholderPage";
import RegisterPage from "@/pages/RegisterPage/RegisterPage";
import SettingsPage from "@/pages/SettingsPage/SettingsPage";
import ManageSourcesPage from "@/pages/ManageSourcesPage/ManageSourcesPage";
import PaymentMethodsPage from "@/pages/PaymentMethodsPage/PaymentMethodsPage";
import TransactionCategoriesPage from "@/pages/TransactionCategoriesPage/TransactionCategoriesPage";
import AppearanceSettingsPage from "@/pages/AppearanceSettingsPage/AppearanceSettingsPage";
import AdminPage from "@/pages/AdminPage/AdminPage";
import AdminUsersPage from "@/pages/AdminUsersPage/AdminUsersPage";
import ReportsPage from "@/pages/ReportsPage/ReportsPage";

/** Absolute on purpose: a relative target inside a splat route would be appended to the unknown path and loop. */
const DEFAULT_SETTINGS_PATH = `${SETTINGS_PATH}/${DEFAULT_SETTINGS_SECTION}`;

/** Pages that are not built yet; each is replaced by a real page in its own phase. */
const placeholderRoutes = pageRoutes.filter(({ path }) => path !== SETTINGS_PATH);
const openRoutes = placeholderRoutes.filter(({ roles, path }) => !roles && path !== "/plans" && path !== "/scheduled" && path !== "/reports" && path !== "/dashboard" && path !== "/investments" && path !== "/credits-debits");
const adminRoutes = placeholderRoutes.filter(({ roles }) => roles?.includes(UserRole.Admin));

const settingsPages: Record<string, ReactElement> = {
  appearance: <AppearanceSettingsPage />,
  "audit-logs": <AuditLogsPage />,
  sources: <ManageSourcesPage />,
  "payment-methods": <PaymentMethodsPage />,
  "transaction-categories": <TransactionCategoriesPage />,
};

export default function App() {
  return (
    <Routes>
      <Route element={<GuestOnly />}>
        <Route element={<AuthLayout />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
        </Route>
      </Route>

      <Route element={<RequireAuth />}>
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route element={<AppShell />}>
          {openRoutes.map(({ labelKey, path }) => (
            <Route key={path} path={path} element={<PlaceholderPage titleKey={labelKey} />} />
          ))}
          <Route path="/investments" element={<InvestmentsPage />} />
          <Route path="/credits-debits/*" element={<LendingPage />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/plans" element={<PlansPage />} />
          <Route path="/scheduled" element={<ScheduledPage />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route element={<RequireRole roles={[UserRole.Admin]} />}>
            <Route path="/admin" element={<AdminPage />}>
              <Route index element={<Navigate to="/admin/users" replace />} />
              <Route path="users" element={<AdminUsersPage />} />
              <Route path="*" element={<Navigate to="/admin/users" replace />} />
            </Route>
            {adminRoutes.filter(({ path }) => path !== "/admin").map(({ labelKey, path }) => (
              <Route key={path} path={path} element={<PlaceholderPage titleKey={labelKey} />} />
            ))}
          </Route>

          <Route path={SETTINGS_PATH} element={<SettingsPage />}>
            <Route index element={<Navigate to={DEFAULT_SETTINGS_PATH} replace />} />
            {settingsSections.map(({ path }) => (
              <Route key={path} path={path} element={settingsPages[path]} />
            ))}
            <Route path="*" element={<Navigate to={DEFAULT_SETTINGS_PATH} replace />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
