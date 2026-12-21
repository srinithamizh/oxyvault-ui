import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { FiChevronLeft, FiChevronRight, FiCreditCard, FiRefreshCw, FiRepeat, FiSettings, FiShield } from "react-icons/fi";
import Button from "@/components/Button/Button";
import Card from "@/components/Card/Card";
import IconButton from "@/components/IconButton/IconButton";
import { useAuth } from "@/hooks/useAuth/useAuth";
import { apiRequest } from "@/services/apiClient/apiClient";

const areas = {
  SECURITY: { label: "settings.audit.security", icon: FiShield },
  FINANCE: { label: "settings.audit.finance", icon: FiCreditCard },
  SCHEDULES: { label: "settings.audit.schedules", icon: FiRepeat },
  SETTINGS: { label: "settings.audit.settings", icon: FiSettings },
} as const;
type Area = keyof typeof areas;
type Entry = {
  id: string;
  area: Area;
  occurredAt: string;
  action: string;
  actor: string;
  detail?: string | null;
  targetId?: string | null;
};
type AuditPage = { content: Entry[]; page: { totalPages: number } };

export default function AuditLogsPage() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const [area, setArea] = useState<Area | "">("");
  const [page, setPage] = useState(0);
  const log = useQuery({
    queryKey: ["auditLogs", user?.id, area, page],
    queryFn: ({ signal }) => apiRequest<AuditPage>("/audit-logs", {
      signal, query: { page: String(page), size: "20", ...(area ? { area } : {}) },
    }),
    enabled: !!user,
    meta: { requiresAuth: true, showGlobalLoader: false },
  });
  const total = log.data?.page.totalPages ?? 0;
  const date = new Intl.DateTimeFormat(i18n.language, { dateStyle: "medium", timeStyle: "medium" });

  return (
    <Card aria-labelledby="audit-title">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="audit-title" className="text-[17px]">{t("settings.nav.auditLogs")}</h2>
          <p className="mt-1 text-xs text-muted">{t("settings.audit.description")}</p>
        </div>
        <IconButton icon={FiRefreshCw} label={t("settings.audit.refresh")} disabled={log.isFetching}
          className="shrink-0" onClick={() => void log.refetch()} />
      </div>
      <div role="group" aria-label={t("settings.audit.filter")} className="my-4 flex flex-wrap gap-1.5">
        {(["", ...Object.keys(areas)] as (Area | "")[]).map(key => (
          <button key={key} type="button" aria-pressed={area === key}
            className="rounded-lg px-3 py-2 text-xs font-semibold text-muted hover:bg-surface-2 aria-pressed:bg-accent-soft aria-pressed:text-accent-dark"
            onClick={() => { setArea(key); setPage(0); }}>
            {key ? t(areas[key].label) : t("settings.audit.all")}
          </button>
        ))}
      </div>
      {log.isPending && <p role="status" className="py-6 text-center text-sm text-muted">{t("settings.audit.loading")}</p>}
      {log.isError && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 text-sm text-danger">
        {t("settings.audit.error")}
        <Button variant="secondary" onClick={() => void log.refetch()}>{t("settings.audit.retry")}</Button>
      </div>}
      {log.data?.content.length === 0 && <p role="status" className="py-6 text-center text-sm text-muted">{t("settings.audit.empty")}</p>}
      <ol className="divide-y divide-border border-t border-border">
        {log.data?.content.map(entry => {
          const { icon: Icon, label } = areas[entry.area];
          return (
            <li key={entry.id} className="flex items-start gap-3 py-4">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent-dark">
                <Icon aria-hidden="true" size={17} />
              </span>
              <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <h3 className="text-sm">{entry.action}</h3>
                  <time className="text-[11px] tabular-nums text-muted" dateTime={entry.occurredAt}>
                    {date.format(new Date(entry.occurredAt))}
                  </time>
                </div>
                {entry.detail && <p className="mt-1 text-[13px]">{entry.detail}</p>}
                <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted">
                  <span>{t(label)} · {entry.actor}</span>
                  {entry.targetId && <details>
                    <summary className="cursor-pointer">{t("settings.audit.reference")}</summary>
                    <code className="select-all">{entry.targetId}</code>
                  </details>}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      {(total > 1 || page > 0) && <div className="flex items-center justify-end gap-3 border-t border-border pt-3 max-[800px]:justify-center">
        <span className="max-[800px]:order-1 max-[800px]:mr-0 mr-auto text-xs text-muted" aria-live="polite">
          {total > 0 && t("settings.audit.page", { page: page + 1, total })}
        </span>
        <IconButton icon={FiChevronLeft} label={t("settings.audit.previous")} disabled={page === 0}
          onClick={() => setPage(page - 1)} />
        <IconButton className="max-[800px]:order-2" icon={FiChevronRight} label={t("settings.audit.next")} disabled={page + 1 >= total}
          onClick={() => setPage(page + 1)} />
      </div>}
    </Card>
  );
}
