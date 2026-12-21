import { useTranslation } from "react-i18next";
import { PORTFOLIO_URL } from "@/app/links";

/** Mobile page footer and desktop sidebar credit share the same copy and link. */
export default function SiteFooter({ sidebar = false }: { sidebar?: boolean }) {
  const { t } = useTranslation();
  const Container = sidebar ? "div" : "footer";
  const placement = sidebar ? "mt-auto pt-5" : "mt-auto hidden pt-6 max-[800px]:block";

  return (
    <Container className={`${placement} text-center text-[10px] leading-relaxed text-muted`}>
      <p>{t("footer.copyright", { year: new Date().getFullYear() })}</p>
      <p className="text-fg">
        {t("footer.developedBy")}{" "}
        <a
          href={PORTFOLIO_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-accent-dark underline-offset-2 hover:underline"
        >
          {t("footer.developerName")}
        </a>
      </p>
    </Container>
  );
}
