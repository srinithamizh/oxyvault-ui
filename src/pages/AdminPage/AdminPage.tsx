import { useTranslation } from "react-i18next";
import { Outlet } from "react-router";
import { FiUsers } from "react-icons/fi";
import SectionNav from "@/components/SectionNav/SectionNav";
import SiteFooter from "@/components/SiteFooter/SiteFooter";
import PageHeader from "@/components/PageHeader/PageHeader";

export default function AdminPage() {
  const { t } = useTranslation();

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-[22px]">
      <PageHeader title={t("nav.adminPanel")} subtitle={t("adminPanel.subtitle")} />
      <div className="grid grid-cols-[210px_minmax(0,1fr)] items-start gap-4 max-[800px]:grid-cols-1">
        <SectionNav
          label={t("adminPanel.navLabel")}
          sections={[{ path: "/admin/users", label: t("adminPanel.manageUsers"), icon: FiUsers }]}
        />
        <div className="flex min-w-0 flex-col gap-[15px]">
          <Outlet />
        </div>
      </div>
      <SiteFooter className="mt-auto pt-6" />
    </div>
  );
}
