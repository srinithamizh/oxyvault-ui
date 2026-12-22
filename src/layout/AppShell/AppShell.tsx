import QuickAdd from "@/features/quickAdd/QuickAdd";
import SiteFooter from "@/components/SiteFooter/SiteFooter";
import AccountAppearance from "@/theme/AccountAppearance";
import ScheduleGate from "@/pages/ScheduledPage/ScheduleGate";
import { watchAccount } from "@/data/accountSync";
import { getSession } from "@/services/sessionState/sessionState";
import { useQueryClient } from "@tanstack/react-query";
import { Component, Suspense, type ReactNode, useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router";
import { useAuth } from "@/hooks/useAuth/useAuth";
import Header from "@/layout/Header/Header";
import MobileNav from "@/layout/MobileNav/MobileNav";
import Sidebar from "@/layout/Sidebar/Sidebar";
import SourcesProvider from "@/features/settings/sources/SourcesProvider/SourcesProvider";
import PaymentMethodsProvider from "@/features/settings/paymentMethods/PaymentMethodsProvider/PaymentMethodsProvider";
import TransactionCategoriesProvider from "@/features/settings/transactionCategories/TransactionCategoriesProvider/TransactionCategoriesProvider";

// Keep navigation usable when an old tab requests a page chunk removed by a deployment.
class PageBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return <div role="alert" className="rounded-2xl border border-border bg-surface p-5">
      <p>This page couldn’t load. Check your connection or reload the app.</p>
      <button className="mt-3 font-semibold text-accent-dark" onClick={() => window.location.reload()}>Reload app</button>
    </div>;
  }
}

export default function AppShell() {
  const { user } = useAuth();
  const client = useQueryClient();
  const userId = user?.id;
  useEffect(() => {
    if (userId && getSession()) return watchAccount(client, userId);
  }, [client, userId]);
  const { pathname } = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const route = pathname.replace(/\/+$/, "");
  const needsAll = quickOpen || ["/reports", "/scheduled", "/plans"].includes(route);
  const needsSources = needsAll || ["/dashboard", "/transfers", "/settings/sources"].includes(route);
  const needsCategories = needsAll || ["/budgets", "/settings/transaction-categories"].includes(route);

  // The route guard keeps signed-out users out; this only narrows the type.
  if (!user) return null;

  return (
    <AccountAppearance key={user.id} userId={user.id}>
    <ScheduleGate>
    <SourcesProvider shouldLoad={needsSources}>
      <PaymentMethodsProvider shouldLoad={needsAll || route === "/settings/payment-methods"}>
        <TransactionCategoriesProvider
          shouldLoad={needsCategories}
        >
          <div className="min-h-screen">
            <Sidebar collapsed={collapsed} onToggle={() => setCollapsed((value) => !value)} />
            <div
              className={`flex min-h-screen flex-col transition-[margin] duration-200 max-[800px]:ml-0 ${
                collapsed ? "ml-[78px]" : "ml-[250px]"
              }`}
            >
              <Header user={user} />
              <main className="mx-auto flex w-full max-w-[1540px] flex-1 flex-col px-8 pb-4 pt-[30px] max-[800px]:px-[15px] max-[800px]:pb-0 max-[800px]:pt-[22px]">
                <PageBoundary key={pathname}>
                  <Suspense fallback={<p className="py-6 text-sm text-muted" role="status">Loading…</p>}>
                    <Outlet />
                  </Suspense>
                </PageBoundary>
              </main>
              <div className="hidden max-[800px]:block max-[800px]:pb-[100px]">
                <SiteFooter />
              </div>
            </div>
            <QuickAdd open={quickOpen} setOpen={setQuickOpen} />
            <MobileNav />
          </div>
        </TransactionCategoriesProvider>
      </PaymentMethodsProvider>
    </SourcesProvider>
    </ScheduleGate>
    </AccountAppearance>
  );
}
