import { useTranslation } from "react-i18next";
import { FiAtSign, FiHash, FiMail, FiShield, FiUser } from "react-icons/fi";
import Avatar from "@/components/Avatar/Avatar";
import Card from "@/components/Card/Card";
import PageHeader from "@/components/PageHeader/PageHeader";
import { useAuth } from "@/hooks/useAuth/useAuth";

export default function ProfilePage() {
  const { user } = useAuth();
  const { t } = useTranslation();
  if (!user) return null;

  const fields = [
    { label: t("profile.name"), value: user.name, icon: FiUser },
    { label: t("profile.username"), value: user.username, icon: FiAtSign },
    { label: t("profile.email"), value: user.email, icon: FiMail },
    { label: t("profile.role"), value: t(`roles.${user.role}`), icon: FiShield },
    { label: t("profile.id"), value: user.id, icon: FiHash },
  ];

  return (
    <div className="flex min-w-0 flex-col gap-[22px]">
      <PageHeader title={t("nav.profile")} subtitle={t("profile.subtitle")} />
      <Card className="mx-auto w-full max-w-3xl [overflow-wrap:anywhere]">
        <div className="flex items-center gap-3 border-b border-border pb-5">
          <Avatar name={user.name} className="size-12! text-base!" />
          <h2 className="text-lg font-semibold">{t("profile.details")}</h2>
        </div>
        <dl className="divide-y divide-border">
          {fields.map(({ label, value, icon: Icon }) => (
            <div key={label} className="grid items-center gap-1.5 py-4 last:pb-0 sm:grid-cols-[11rem_minmax(0,1fr)]">
              <dt className="flex items-center gap-2 text-sm text-muted">
                <Icon aria-hidden="true" size={16} />{label}
              </dt>
              <dd className="select-text pl-6 text-sm font-medium text-fg sm:pl-0">{value}</dd>
            </div>
          ))}
        </dl>
      </Card>
    </div>
  );
}
