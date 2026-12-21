import QuickAdd from "@/features/quickAdd/QuickAdd";
import SiteFooter from "@/components/SiteFooter/SiteFooter";
import AccountAppearance from "@/theme/AccountAppearance";
import ScheduleGate from "@/pages/ScheduledPage/ScheduleGate";
import { watchAccount } from "@/data/accountSync";
import { getSession } from "@/services/sessionState/sessionState";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router";
import { useAuth } from "@/hooks/useAuth/useAuth";
import Header from "@/layout/Header/Header";
import MobileNav from "@/layout/MobileNav/MobileNav";
import Sidebar from "@/layout/Sidebar/Sidebar";
import SourcesProvider from "@/features/settings/sources/SourcesProvider/SourcesProvider";
import PaymentMethodsProvider from "@/features/settings/paymentMethods/PaymentMethodsProvider/PaymentMethodsProvider";
import TransactionCategoriesProvider from "@/features/settings/transactionCategories/TransactionCategoriesProvider/TransactionCategoriesProvider";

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
  const shouldLoadSharedData = quickOpen || pathname === "/dashboard" || pathname === "/reports" || pathname === "/scheduled" || pathname === "/plans";

  // The route guard keeps signed-out users out; this only narrows the type.
  if (!user) return null;

  return (
    <AccountAppearance key={user.id} userId={user.id}>
    <ScheduleGate>
    <SourcesProvider shouldLoad={shouldLoadSharedData || pathname === "/settings/sources"}>
      <PaymentMethodsProvider shouldLoad={shouldLoadSharedData || pathname === "/settings/payment-methods"}>
        <TransactionCategoriesProvider
          shouldLoad={shouldLoadSharedData || pathname === "/settings/transaction-categories"}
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
                <Outlet />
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
