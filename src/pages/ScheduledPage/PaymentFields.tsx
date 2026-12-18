import DropdownSelect from "@/components/DropdownSelect/DropdownSelect";
import TextField from "@/components/TextField/TextField";
import { useSources } from "@/hooks/useSources/useSources";
import { usePaymentMethods } from "@/hooks/usePaymentMethods/usePaymentMethods";
import { formatCurrency } from "@/utils/formatCurrency/formatCurrency";
import { useState } from "react";

export function usePayment(linked: boolean, source = "", method = "") {
  const { sources, error, reloadSources } = useSources();
  const { methods, error: methodError, reloadMethods } = usePaymentMethods();
  const [sourceId, setSource] = useState(source);
  const [paymentId, setMethod] = useState(method);
  const accounts = sources.filter(s => s.type !== "loan" && (!linked || s.type !== "card"));
  const account = accounts.find(s => s.id === sourceId);
  const cash = account?.type === "cash";
  return {
    valid: !!account && (cash || methods.some(m => m.id === paymentId)),
    fields: { sourceId, paymentId: cash ? undefined : paymentId },
    controls: <>
      <DropdownSelect label="Account" placeholder="Select account" value={sourceId}
        onChange={id => { setSource(id); setMethod(""); }}
        options={accounts.map(s => ({ value: s.id, label: s.name + " · " + formatCurrency(s.balance) }))} />
      {cash ? <TextField label="Payment method" value="Cash" readOnly /> :
        <DropdownSelect label="Payment method" placeholder="Select payment method" value={paymentId}
          onChange={setMethod} options={methods.map(m => ({ value: m.id, label: m.name }))} />}
      {(error || methodError) && <button type="button" className="text-danger"
        onClick={() => { void reloadSources(); void reloadMethods(); }}>Reload payment options</button>}
    </>,
  };
}
