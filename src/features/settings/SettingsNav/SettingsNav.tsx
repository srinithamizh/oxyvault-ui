import { useTranslation } from "react-i18next";
import { settingsSections } from "@/app/settingsSections";
import SectionNav from "@/components/SectionNav/SectionNav";

export default function SettingsNav() {
  const { t } = useTranslation();
  return <SectionNav wrapOnMobile label={t("settings.navLabel")}
    sections={settingsSections.map(section => ({ ...section, label: t(section.labelKey) }))} />;
}
