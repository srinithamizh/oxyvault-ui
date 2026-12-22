import { Suspense } from "react";
import { useTranslation } from "react-i18next";
import { Outlet } from "react-router";
import PageHeader from "@/components/PageHeader/PageHeader";
import SettingsNav from "@/features/settings/SettingsNav/SettingsNav";

/** Settings shell: a side navigation plus the selected sub-page rendered through <Outlet />. */
export default function SettingsPage() {
  const { t } = useTranslation();

  return (
    <div className="flex flex-1 flex-col gap-[22px]">
      <PageHeader title={t("settings.title")} subtitle={t("settings.subtitle")} />
      <div className="grid grid-cols-[210px_1fr] items-start gap-4 max-[800px]:grid-cols-1">
        <SettingsNav />
        <div className="flex min-w-0 flex-col gap-[15px]">
          <Suspense fallback={<p role="status">{t("common.loading")}</p>}>
            <Outlet />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
