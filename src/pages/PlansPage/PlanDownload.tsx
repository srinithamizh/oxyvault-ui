import { useEffect, useRef, useState } from "react";
import { FiDownload } from "react-icons/fi";
import Button from "@/components/Button/Button";
import { apiRequest } from "@/services/apiClient/apiClient";
import { getSession } from "@/services/sessionState/sessionState";
import { localDay } from "../ReportsPage/reportDates";
import type { Item, Plan } from "./PlansPage";

export default function PlanDownload({ id, name, status }: Pick<Plan, "id" | "name" | "status">) {
  const active = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => () => active.current?.abort(), []);

  async function download() {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    const session = getSession();
    setBusy(true);
    setFailed(false);
    try {
      const items = await apiRequest<Item[]>("/plans/" + id, { signal: controller.signal });
      const generated = new Date();
      const blob = await (await import("./planPdf")).planPdf(name, items, generated, status);
      if (controller.signal.aborted || session !== getSession()) return;
      const link = document.createElement("a");
      const url = URL.createObjectURL(blob);
      try {
        link.href = url;
        const filename = name.replace(/[^\p{L}\p{M}\p{N} -]+/gu, "_");
        link.download = `OxyVault_${filename}_${localDay(generated.toISOString())}.pdf`;
        document.body.append(link);
        link.click();
      } finally {
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 30000);
      }
    } catch {
      if (!controller.signal.aborted) setFailed(true);
    } finally {
      active.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return <>
    {failed && <p role="alert" className="text-sm text-danger">Could not download this plan. Please try again.</p>}
    <Button mobileIconOnly icon={FiDownload} variant="secondary" disabled={busy} onClick={download}>
      {busy ? "Preparing PDF…" : "Download PDF"}
    </Button>
  </>;
}
