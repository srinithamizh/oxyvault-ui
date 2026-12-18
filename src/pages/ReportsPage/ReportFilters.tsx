import { useState } from "react";
import { useTranslation } from "react-i18next";
import Button from "@/components/Button/Button";
import DropdownSelect from "@/components/DropdownSelect/DropdownSelect";
import SegmentedControl from "@/components/SegmentedControl/SegmentedControl";
import TextField from "@/components/TextField/TextField";
import { useSources } from "@/hooks/useSources/useSources";
import { usePaymentMethods } from "@/hooks/usePaymentMethods/usePaymentMethods";
import { useTransactionCategories } from "@/hooks/useTransactionCategories/useTransactionCategories";
import type { TransactionFilters } from "@/services/transactionsService/transactionsService";

export type Filters = Omit<TransactionFilters, "page" | "size">;

export default function ReportFilters({ initial, onApply }: { initial: Filters; onApply: (filters: Filters) => void }) {
  const { t } = useTranslation();
  const { allSources: sources } = useSources();
  const { methods } = usePaymentMethods();
  const { categories } = useTransactionCategories();
  const [draft, setDraft] = useState<Filters>(initial);
  const invalid = Boolean(draft.from && draft.to && draft.from > draft.to);
  const available = categories.filter(c => !draft.type || c.type.toUpperCase() === draft.type);

  function select(field: "sourceId" | "paymentId" | "categoryId", label: string,
                  items: { id: string; name: string }[]) {
    const all = t("reports.filters.all");
    return <DropdownSelect label={label} value={draft[field] ?? ""} placeholder={all}
      options={items.map(item => ({ value: item.id, label: item.name }))}
      onChange={value => setDraft({ ...draft, [field]: value || undefined })} />;
  }

  return <form id="report-filters" className="p-4 sm:p-5" noValidate
    onSubmit={event => {
      event.preventDefault();
      if (invalid) return;
      onApply(draft);
    }}>
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 [&_fieldset_label_span]:px-1 [&_fieldset_label_span]:py-2">
      <SegmentedControl<"ALL" | "EXPENSE" | "INCOME"> label={t("reports.form.typeLabel")} name="filter-type"
        value={draft.type ?? "ALL"} options={[
          { value: "ALL", label: t("reports.filters.all") },
          { value: "EXPENSE", tone: "expense", label: t("transactionOptions.kinds.expense") },
          { value: "INCOME", tone: "income", label: t("transactionOptions.kinds.income") },
        ]}
        onChange={value => {
          const type = value === "ALL" ? undefined : value;
          const category = categories.find(c => c.id === draft.categoryId);
          setDraft({ ...draft, type, categoryId: type && category?.type.toUpperCase() !== type ? undefined : draft.categoryId });
        }} />
      {select("categoryId", t("reports.columns.category"), available)}
      {select("sourceId", t("reports.columns.source"), sources)}
      {select("paymentId", t("reports.columns.payment"), methods)}
      <TextField label={t("reports.filters.from")} type="date" value={draft.from ?? ""}
        onChange={e => setDraft({ ...draft, from: e.target.value })} />
      <TextField label={t("reports.filters.to")} type="date" value={draft.to ?? ""}
        error={invalid ? t("reports.filters.invalid") : undefined}
        onChange={e => setDraft({ ...draft, to: e.target.value })} />
    </div>
    <div className="mt-5 flex flex-wrap justify-end gap-2">
      <Button variant="ghost" onClick={() => { setDraft({}); onApply({}); }}>{t("reports.filters.clear")}</Button>
      <Button type="submit" disabled={invalid}>{t("reports.filters.apply")}</Button>
    </div>
  </form>;
}
