"use client";

import { ChevronLeft, ChevronRight, MapPin, Package, Search } from "lucide-react";
import { useState, type ReactNode } from "react";
import { formatPrice } from "@/lib/catalog";
import { dateLabel, statusLabel, type AddressFields, type Order, type Page } from "@/lib/management";

export function Notice({ error }: { error: unknown }) {
  return error ? <p className="manage-error" role="alert">{error instanceof Error ? error.message : "Something went wrong."}</p> : null;
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="manage-empty"><Package aria-hidden="true" size={23} /><h3>{title}</h3>{children}</div>;
}

export function SearchBox({ label, onSearch }: { label: string; onSearch: (value: string) => void }) {
  const [value, setValue] = useState("");
  return (
    <form className="manage-search" onSubmit={(event) => { event.preventDefault(); onSearch(value); }}>
      <input type="search" aria-label={label} placeholder={label} value={value} maxLength={100}
        onChange={(event) => { setValue(event.target.value); if (!event.target.value) onSearch(""); }} />
      <button className="button button-outline" aria-label="Search"><Search size={17} aria-hidden="true" /></button>
    </form>
  );
}

export function Pager({ data, onPage }: { data?: Page<unknown>; onPage: (value: number) => void }) {
  if (!data || (data.total <= data.page_size && data.page === 1)) return null;
  return (
    <nav className="manage-pagination" aria-label="Results pages">
      <button className="button button-outline" aria-label="Previous page" disabled={data.page <= 1} onClick={() => onPage(data.page - 1)}><ChevronLeft size={16} /></button>
      <span>Page {data.page} of {Math.max(1, Math.ceil(data.total / data.page_size))}</span>
      <button className="button button-outline" aria-label="Next page" disabled={data.page * data.page_size >= data.total} onClick={() => onPage(data.page + 1)}><ChevronRight size={16} /></button>
    </nav>
  );
}

export function Status({ value }: { value: string }) {
  return <span className={`order-status order-status-${value}`}>{statusLabel(value)}</span>;
}

export function AddressInputs({ address, prefix = "" }: { address?: AddressFields; prefix?: string }) {
  return (
    <div className="manage-form-grid">
      <label className="field">Recipient<input name={`${prefix}recipient`} autoComplete="name" defaultValue={address?.recipient} maxLength={100} required /></label>
      <label className="field">Mobile number<input name={`${prefix}phone`} type="tel" autoComplete="tel" defaultValue={address?.phone} pattern="(?:\+91)?[6-9][0-9]{9}" required /></label>
      <label className="field manage-span">Street address<input name={`${prefix}line1`} autoComplete="address-line1" defaultValue={address?.line1} maxLength={160} required /></label>
      <label className="field manage-span">Apartment or landmark <small>(optional)</small><input name={`${prefix}line2`} autoComplete="address-line2" defaultValue={address?.line2} maxLength={160} /></label>
      <label className="field">City<input name={`${prefix}city`} autoComplete="address-level2" defaultValue={address?.city} maxLength={80} required /></label>
      <label className="field">State<input name={`${prefix}state`} autoComplete="address-level1" defaultValue={address?.state} maxLength={80} required /></label>
      <label className="field">PIN code<input name={`${prefix}postal_code`} autoComplete="postal-code" inputMode="numeric" defaultValue={address?.postal_code} pattern="[1-9][0-9]{5}" required /></label>
    </div>
  );
}

export function readAddress(data: FormData, prefix = ""): AddressFields {
  const read = (key: string) => String(data.get(prefix + key) || "").trim();
  return { recipient: read("recipient"), phone: read("phone"), line1: read("line1"), line2: read("line2"),
    city: read("city"), state: read("state"), postal_code: read("postal_code") };
}

export function AddressText({ address }: { address: AddressFields }) {
  return (
    <address className="order-address">
      <strong>{address.recipient}</strong>
      <span>{[address.building, address.line1, address.line2, address.area].filter(Boolean).join(", ")}</span>
      <span>{[address.city, address.district, `${address.state} ${address.postal_code}`].filter(Boolean).join(", ")}</span>
      <span>{address.phone}</span>
    </address>
  );
}

export function OrderDetails({ order, showActor = false }: { order: Order; showActor?: boolean }) {
  const waitingForCharges = order.source === "website" && order.charges_confirmed === false;
  const amounts: [string, number][] = waitingForCharges ? [["Items subtotal", order.subtotal_minor]] : [
    ["Items", order.subtotal_minor], ["Discount", -order.discount_minor],
    ["Shipping", order.shipping_minor], ["Tax", order.tax_minor],
    ["Total", order.total_minor],
  ];
  if (waitingForCharges && order.quoted_delivery_fee_minor != null) {
    amounts.push(["Delivery estimate", order.shipping_minor], ["Estimated total", order.total_minor]);
  }
  if (order.refunded_minor) amounts.push(["Refund recorded", order.refunded_minor]);
  const history = order.history ? [...order.history].reverse() : [];
  return (
    <div className="order-details">
      <section className="manage-panel">
        <h3>Items and totals</h3>
        <ul className="manage-list">
          {order.items.map((line, index) => (
            <li key={`${line.sku}-${index}`}><div><strong>{line.name}</strong><small>{[line.color !== "Standard" && line.color, line.size !== "Standard" && line.size, `Qty ${line.quantity}`].filter(Boolean).join(" · ")}</small></div><span>{formatPrice(line.line_minor)}</span></li>
          ))}
        </ul>
        <dl className="order-amounts">
          {amounts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{formatPrice(value)}</dd></div>)}
        </dl>
        {waitingForCharges && <p className="manage-muted">Final charges are awaiting confirmation.</p>}
      </section>
      <section className="manage-panel">
        <h3>Delivery</h3>
        {order.address_type && <p className="manage-muted">{order.address_type} address</p>}
        {order.delivery_address && <AddressText address={order.delivery_address} />}
        {order.delivery_instructions && <p>Delivery instructions · {order.delivery_instructions}</p>}
        {order.tracking.courier && <p>{order.tracking.courier}</p>}
        {order.tracking.tracking_number && <p>Tracking number {order.tracking.tracking_number}</p>}
        {order.tracking.estimated_delivery && <p>Estimated delivery {dateLabel(order.tracking.estimated_delivery)}</p>}
        {order.tracking.tracking_url && order.tracking.tracking_url.startsWith("https://") && (
          <a className="text-link" href={order.tracking.tracking_url} target="_blank" rel="noopener noreferrer"><MapPin size={16} aria-hidden="true" /> Track shipment</a>
        )}
        {!order.delivery_address && !order.tracking.courier && !order.tracking.tracking_number && !order.tracking.tracking_url && !order.tracking.estimated_delivery && <p className="manage-muted">No delivery details recorded.</p>}
      </section>
      {history.length > 0 && (
        <section className="manage-panel manage-span">
          <h3>Order timeline</h3>
          <ol className="order-timeline">
            {history.map((entry, index) => (
              <li key={`${entry.at}-${index}`}>
                <strong>{entry.kind === "tracking" ? "Tracking updated" : statusLabel(entry.status)}</strong>
                <small>{dateLabel(entry.at)}{showActor && entry.actor && ` · ${entry.actor}`}</small>
                {entry.note && <p>{entry.note}</p>}
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
