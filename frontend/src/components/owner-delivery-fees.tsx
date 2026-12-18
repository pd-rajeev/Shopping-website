"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { api, deliveryRegions, minor, rupeeInput, save, type DeliveryFees, type DeliveryRegion } from "@/lib/management";
import { Notice } from "./management-ui";

const feesKey = ["owner", "delivery-fees"];

export function OwnerDeliveryFees() {
  const cache = useQueryClient();
  const [message, setMessage] = useState("");
  const fees = useQuery({ queryKey: feesKey, queryFn: ({ signal }) => api<DeliveryFees>("/owner/delivery-fees", { signal }), refetchOnWindowFocus: false });
  const regions = useQuery({ queryKey: ["delivery-regions"], queryFn: deliveryRegions, staleTime: Infinity });
  const change = useMutation({
    mutationFn: (data: DeliveryFees) => save<DeliveryFees>("/owner/delivery-fees", "PUT", data),
    onMutate: () => { setMessage(""); },
    onSuccess: (result) => {
      cache.setQueryData(feesKey, result);
      void cache.invalidateQueries({ queryKey: ["checkout", "quote"] });
      setMessage("Delivery fees saved.");
    },
  });
  return (
    <div className="manage-stack">
      <Notice error={fees.error || regions.error} />
      {(fees.isPending || regions.isPending) && <p role="status">Loading delivery fees…</p>}
      {message && <p className="manage-success" role="status">{message}</p>}
      {fees.data && regions.data && <DeliveryFeeForm key={fees.data.revision} settings={fees.data} regions={regions.data}
        saveFees={change.mutate} busy={change.isPending} error={change.error}
        reload={() => { setMessage(""); change.reset(); void fees.refetch(); }} />}
    </div>
  );
}

function DeliveryFeeForm({ settings, regions, saveFees, busy, error, reload }: {
  settings: DeliveryFees; regions: DeliveryRegion[]; saveFees: (value: DeliveryFees) => void;
  busy: boolean; error: unknown; reload: () => void;
}) {
  const [defaultFee, setDefaultFee] = useState(settings.default_minor === null ? "" : rupeeInput(settings.default_minor));
  const [rows, setRows] = useState<Record<string, string>>(() => Object.fromEntries(
    Object.entries(settings.state_fees).map(([code, amount]) => [code, rupeeInput(amount)]),
  ));
  const [selection, setSelection] = useState("");
  const [validation, setValidation] = useState<unknown>(null);
  const configured = regions.filter(({ code }) => Object.hasOwn(rows, code));
  const remaining = regions.filter(({ code }) => !Object.hasOwn(rows, code));

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      setValidation(null);
      saveFees({
        revision: settings.revision,
        default_minor: defaultFee === "" ? null : minor(defaultFee),
        state_fees: Object.fromEntries(Object.entries(rows).map(([code, fee]) => [code, minor(fee)])),
      });
    } catch (failure) { setValidation(failure); }
  }

  return (
    <form className="manage-panel manage-stack" onSubmit={submit}>
      <div>
        <h3>Default delivery fee</h3>
        <p className="manage-muted">Applies to states and union territories without a specific rate. Leave it empty to confirm those fees after the order request. Enter 0 for free delivery.</p>
        <label className="field delivery-fee-field">Default fee (₹)<input type="number" min="0" max="1000000" step=".01" value={defaultFee}
          onChange={(event) => setDefaultFee(event.target.value)} disabled={busy} /></label>
      </div>
      <div>
        <h3>State and union territory rates</h3>
        <p className="manage-muted">Each rate applies per order and overrides the default. Changes apply to new requests.</p>
        <div className="manage-toolbar delivery-add-region">
          <label className="field">State or union territory<select value={selection} disabled={busy || !remaining.length}
            onChange={(event) => setSelection(event.target.value)}>
            <option value="">Choose an area</option>
            {remaining.map(({ code, name }) => <option key={code} value={code}>{name}</option>)}
          </select></label>
          <button type="button" className="button button-outline" disabled={busy || !selection} onClick={() => {
            setRows({ ...rows, [selection]: "" });
            setSelection("");
          }}><Plus size={17} aria-hidden="true" /> Add rate</button>
        </div>
        {!configured.length && <p className="manage-muted">No state rates set.</p>}
        {configured.map(({ code, name }) => (
          <div className="delivery-fee-row" key={code}>
            <label className="field">{name}<input aria-label={`Delivery fee for ${name} (₹)`} type="number" min="0" max="1000000" step=".01"
              value={rows[code]} required disabled={busy} placeholder="Fee in ₹"
              onChange={(event) => setRows({ ...rows, [code]: event.target.value })} /></label>
            <button type="button" className="icon-control" aria-label={`Remove the ${name} rate`} disabled={busy} onClick={() => {
              const next = { ...rows };
              delete next[code];
              setRows(next);
            }}><Trash2 aria-hidden="true" /></button>
          </div>
        ))}
      </div>
      <Notice error={validation || error} />
      <div className="manage-buttons">
        <button className="button button-dark" disabled={busy}>{busy ? "Saving…" : "Save delivery fees"}</button>
        {error instanceof Error && error.message.includes("changed") && <button type="button" className="button button-outline" onClick={reload}>Reload saved fees</button>}
      </div>
    </form>
  );
}
