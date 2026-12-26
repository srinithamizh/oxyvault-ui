import ProfilePage from "@/pages/ProfilePage/ProfilePage";
import Transfers from "@/pages/Money/Transfers";
import Budgets from "@/pages/Money/Budgets";
import DashboardPage from "@/pages/DashboardPage/DashboardPage";
import { UserRole } from "@/types/user";
import { lazy, type ReactElement } from "react";
import { Navigate, Route, Routes } from "react-router";
import { pageRoutes, PROFILE_PATH, SETTINGS_PATH } from "@/app/navigation";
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
import AdminPage from "@/pages/AdminPage/AdminPage";

const SavingsGoals = lazy(() => import("@/pages/Money/SavingsGoals"));
const PlansPage = lazy(() => import("@/pages/PlansPage/PlansPage"));
const ScheduledPage = lazy(() => import("@/pages/ScheduledPage/ScheduledPage"));
const ReportsPage = lazy(() => import("@/pages/ReportsPage/ReportsPage"));
const AdminUsersPage = lazy(() => import("@/pages/AdminUsersPage/AdminUsersPage"));
const AuditLogsPage = lazy(() => import("@/pages/AuditLogsPage/AuditLogsPage"));
const ManageSourcesPage = lazy(() => import("@/pages/ManageSourcesPage/ManageSourcesPage"));
const PaymentMethodsPage = lazy(() => import("@/pages/PaymentMethodsPage/PaymentMethodsPage"));
const TransactionCategoriesPage = lazy(() => import("@/pages/TransactionCategoriesPage/TransactionCategoriesPage"));
const AppearanceSettingsPage = lazy(() => import("@/pages/AppearanceSettingsPage/AppearanceSettingsPage"));
const LendingPage = lazy(() => import("@/pages/LendingPage/LendingPage"));
const InvestmentsPage = lazy(() => import("@/pages/LendingPage/LendingPage").then(module => ({ default: module.InvestmentsPage })));

/** Absolute on purpose: a relative target inside a splat route would be appended to the unknown path and loop. */
const DEFAULT_SETTINGS_PATH = `${SETTINGS_PATH}/${DEFAULT_SETTINGS_SECTION}`;

const pages: Record<string, ReactElement> = {
  [PROFILE_PATH]: <ProfilePage />,
  "/dashboard": <DashboardPage />,
  "/reports": <ReportsPage />,
  "/scheduled": <ScheduledPage />,
  "/investments": <InvestmentsPage />,
  "/credits-debits": <LendingPage />,
  "/plans": <PlansPage />,
  "/transfers": <Transfers />,
  "/budgets": <Budgets />,
  "/savings-goals": <SavingsGoals />,
};
const openRoutes = pageRoutes.filter(({ roles, path }) => !roles && path !== SETTINGS_PATH);
const adminRoutes = pageRoutes.filter(({ roles }) => roles?.includes(UserRole.Admin));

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
            <Route key={path} path={path === "/credits-debits" ? path + "/*" : path}
              element={pages[path] ?? <PlaceholderPage titleKey={labelKey} />} />
          ))}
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
