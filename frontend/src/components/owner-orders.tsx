"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { formatPrice } from "@/lib/catalog";
import { api, dateLabel, minor, rupeeInput, save, statusLabel, type DirectoryCustomer, type OwnerOrder, type OwnerProduct, type Page } from "@/lib/management";
import { AddressInputs, Empty, Notice, OrderDetails, Pager, SearchBox, Status, readAddress } from "./management-ui";

const statuses = ["placed", "confirmed", "packing", "ready_to_ship", "shipped", "out_for_delivery", "delivered", "delivery_failed", "cancelled"];
const paymentMethods = ["upi", "cash", "card", "bank_transfer", "other"];
const path = (number: string) => `/owner/orders/${encodeURIComponent(number)}`;

export function OwnerOrders() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState("");
  const [creating, setCreating] = useState(false);
  const orders = useQuery({
    queryKey: ["owner", "orders", search, status, page],
    queryFn: ({ signal }) => api<Page<OwnerOrder>>(`/owner/orders?${new URLSearchParams({ q: search, status, page: String(page) })}`, { signal }),
  });
  const order = useQuery({
    queryKey: ["owner", "order", selected], enabled: !!selected,
    queryFn: ({ signal }) => api<OwnerOrder>(path(selected), { signal }),
  });
  if (creating || selected) return (
    <div className="manage-stack">
      <button className="text-link manage-back" onClick={() => { setSelected(""); setCreating(false); }}>Back to orders</button>
      {creating ? <CreateOrder finish={(number) => { setCreating(false); setSelected(number); }} /> : <>
        <Notice error={order.error} />
        {order.isPending && <p role="status">Loading order…</p>}
        {order.data && <ManageOrder order={order.data} />}
      </>}
    </div>
  );
  return (
    <>
      <div className="manage-toolbar">
        <SearchBox label="Find an order" onSearch={(value) => { setSearch(value); setPage(1); }} />
        <div className="manage-buttons">
          <select aria-label="Order status filter" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}><option value="">All statuses</option>{statuses.map((value) => <option key={value} value={value}>{statusLabel(value)}</option>)}</select>
          <button className="button button-dark" onClick={() => setCreating(true)}><Plus size={18} /> Record order</button>
        </div>
      </div>
      <Notice error={orders.error} />
      {orders.isPending && <p role="status">Loading orders…</p>}
      {orders.data?.items.length === 0 && <Empty title="No orders found"><p>{search || status ? "Try a different search or status." : "Record an order to start tracking fulfilment."}</p></Empty>}
      <div className="manage-rows">
        {orders.data?.items.map((row) => (
          <article className="manage-row" key={row.number}>
            <div><strong>{row.number}</strong><small>{row.buyer_name} · {dateLabel(row.created_at)}{row.source === "website" && " · Website request"}</small></div>
            <div className="manage-buttons"><Status value={row.fulfilment_status} /><Status value={row.payment_status} /><strong>{formatPrice(row.total_minor)}</strong></div>
            <button aria-label={`Manage order ${row.number}`} className="button button-outline" onClick={() => setSelected(row.number)}>Manage order</button>
          </article>
        ))}
      </div>
      <Pager data={orders.data} onPage={setPage} />
    </>
  );
}

type DraftLine = { slug: string; sku: string; name: string; variant: string; quantity: string; price: string };

function CreateOrder({ finish }: { finish: (number: string) => void }) {
  const cache = useQueryClient();
  const requestId = useRef<string | null>(null);
  const [q, setQ] = useState("");
  const [customerQ, setCustomerQ] = useState("");
  const [customer, setCustomer] = useState<DirectoryCustomer | null>(null);
  const [variant, setVariant] = useState("");
  const [buyer, setBuyer] = useState("");
  const [hasAddress, setHasAddress] = useState(false);
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [error, setError] = useState<unknown>(null);
  const catalog = useQuery({
    queryKey: ["owner", "order-products", q],
    queryFn: ({ signal }) => api<Page<OwnerProduct>>(`/owner/products?${new URLSearchParams({ q })}`, { signal }),
  });
  const customers = useQuery({
    queryKey: ["owner", "order-customers", customerQ],
    queryFn: ({ signal }) => api<Page<DirectoryCustomer>>(`/owner/customers?${new URLSearchParams({ q: customerQ })}`, { signal }),
  });
  const create = useMutation({
    mutationFn: (data: unknown) => save<OwnerOrder>("/owner/orders", "POST", data),
    onSuccess: (order) => {
      cache.setQueryData(["owner", "order", order.number], order);
      void cache.invalidateQueries({ queryKey: ["owner", "orders"] });
      void cache.invalidateQueries({ queryKey: ["owner", "analytics"] });
      finish(order.number);
    },
  });

  function addLine() {
    const [slug, sku] = variant.split(":");
    const item = catalog.data?.items.find((row) => row.slug === slug);
    const option = item?.variants.find((row) => row.sku === sku);
    if (!item || !option) return;
    if (lines.some((line) => line.sku === sku)) { setError(new Error("This variant is already on the order. Update its quantity.")); return; }
    setError(null);
    setLines([...lines, { slug, sku, name: item.name, variant: `${option.color} · ${option.size}`, quantity: "1", price: rupeeInput(option.price_minor ?? item.price_minor) }]);
    setVariant("");
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const data = new FormData(event.currentTarget);
    try {
      if (!lines.length) throw new Error("Add at least one product variant.");
      requestId.current ||= globalThis.crypto.randomUUID();
      const delivery = hasAddress ? readAddress(data, "delivery_") : null;
      create.mutate({
        request_id: requestId.current, buyer_name: buyer.trim(), customer_id: customer?.id ?? null,
        reference: data.get("reference"), city: delivery?.city || data.get("city"), delivery_address: delivery,
        items: lines.map((row) => ({ slug: row.slug, sku: row.sku, quantity: Number(row.quantity), unit_minor: minor(row.price) })),
        discount_minor: minor(String(data.get("discount") || "0")), shipping_minor: minor(String(data.get("shipping") || "0")), tax_minor: minor(String(data.get("tax") || "0")),
      });
    } catch (failure) { setError(failure); }
  }

  const choices = customers.data?.items ?? [];
  const linked = customer && !choices.some((row) => row.id === customer.id) ? [customer, ...choices] : choices;
  return (
    <form className="manage-panel manage-stack" onSubmit={submit}>
      <h3>Record order</h3>
      <p className="manage-muted">Use this for orders taken outside the website. Record any stock changes in Inventory.</p>
      <div className="manage-form-grid">
        <label className="field">Find a customer account<input type="search" value={customerQ} onChange={(event) => setCustomerQ(event.target.value)} placeholder="Search by name or sign-in ID" /></label>
        <label className="field">Link customer account <small>(optional)</small><select value={customer?.id || ""} onChange={(event) => {
          const selected = linked.find((item) => item.id === event.target.value) || null;
          setCustomer(selected); if (selected) setBuyer(selected.name);
        }}><option value="">No account linked</option>{linked.map((row) => <option key={row.id} value={row.id}>{row.name} · {row.login}</option>)}</select></label>
        <label className="field">Buyer name<input required maxLength={100} value={buyer} onChange={(event) => setBuyer(event.target.value)} /></label>
        <label className="field">External reference <small>(optional)</small><input name="reference" maxLength={150} placeholder="In-store receipt or order reference" /></label>
        <label className="field">City <small>(optional)</small><input name="city" maxLength={80} /></label>
        <label className="check-field"><input type="checkbox" checked={hasAddress} onChange={(event) => setHasAddress(event.target.checked)} /> Add delivery address</label>
      </div>
      {hasAddress && <AddressInputs prefix="delivery_" />}
      <fieldset className="manage-stack">
        <legend>Order items</legend>
        <div className="manage-form-grid">
          <label className="field">Find a product<input type="search" value={q} onChange={(event) => { setQ(event.target.value); setVariant(""); }} placeholder="Search by product or SKU" /></label>
          <label className="field">Product variant<select value={variant} onChange={(event) => setVariant(event.target.value)}><option value="">Choose a variant</option>{catalog.data?.items.map((product) => <optgroup key={product.slug} label={product.name}>{product.variants.map((option) => <option key={option.sku} value={`${product.slug}:${option.sku}`}>{option.color} · {option.size} · {option.sku}</option>)}</optgroup>)}</select></label>
        </div>
        <button type="button" className="button button-outline manage-back" disabled={!variant || lines.length >= 30} onClick={addLine}><Plus size={17} /> Add item</button>
        {lines.map((line, index) => (
          <div className="order-line-edit" key={line.sku}>
            <div><strong>{line.name}</strong><small>{line.variant}</small></div>
            <label className="field">Quantity<input type="number" min="1" max="100" step="1" required value={line.quantity}
              onChange={(event) => setLines(lines.map((row, i) => i === index ? { ...row, quantity: event.target.value } : row))} /></label>
            <label className="field">Unit price (₹)<input type="number" min="0" step=".01" required value={line.price}
              onChange={(event) => setLines(lines.map((row, i) => i === index ? { ...row, price: event.target.value } : row))} /></label>
            <button type="button" className="icon-control" aria-label={`Remove ${line.name}`} onClick={() => setLines(lines.filter((_, i) => i !== index))}><Trash2 /></button>
          </div>
        ))}
      </fieldset>
      <div className="manage-form-grid">
        <label className="field">Discount (₹)<input type="number" name="discount" min="0" step=".01" defaultValue="0" /></label>
        <label className="field">Shipping (₹)<input type="number" name="shipping" min="0" step=".01" defaultValue="0" /></label>
        <label className="field">Tax (₹)<input type="number" name="tax" min="0" step=".01" defaultValue="0" /></label>
      </div>
      <Notice error={error || create.error || catalog.error || customers.error} />
      <button className="button button-dark manage-back" disabled={create.isPending}>Save order</button>
    </form>
  );
}

function ManageOrder({ order }: { order: OwnerOrder }) {
  const cache = useQueryClient();
  const [message, setMessage] = useState("");
  const [formError, setFormError] = useState<unknown>(null);
  const paymentOpen = ["pending", "failed"].includes(order.payment_status);
  const refundOpen = ["paid", "partially_refunded"].includes(order.payment_status) && order.total_minor > order.refunded_minor;
  const mutation = useMutation({
    mutationFn: ({ route, body }: { route: string; body: Record<string, unknown> }) =>
      save<OwnerOrder>(`${path(order.number)}/${route}`, "PATCH", { ...body, revision: order.revision }),
    onSuccess: (updated) => {
      cache.setQueryData(["owner", "order", order.number], updated);
      void cache.invalidateQueries({ queryKey: ["owner", "orders"] });
      void cache.invalidateQueries({ queryKey: ["owner", "analytics"] });
      setMessage("Order updated.");
    },
  });
  function apply(route: string, body: Record<string, unknown>) {
    setMessage("");
    setFormError(null);
    mutation.mutate({ route, body });
  }
  function changeStatus(route: string, event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    apply(route, { status: data.get("status"), note: data.get("note") });
  }
  return (
    <div className="manage-stack">
      <div className="manage-toolbar"><div><h3>{order.number}</h3><p>{order.buyer_name} · {dateLabel(order.created_at)}{order.reference && ` · ${order.reference}`}</p></div>
        <div className="manage-buttons"><Status value={order.fulfilment_status} /><Status value={order.payment_status} />{order.return_status !== "none" && <Status value={order.return_status} />}</div></div>
      <Notice error={formError || mutation.error} />
      {message && <p role="status" className="manage-success">{message}</p>}
      {order.source === "website" && (
        <section className="manage-panel">
          <h3>Website order request</h3>
          <p>{order.contact_email}{order.contact_phone && ` · ${order.contact_phone}`}</p>
        </section>
      )}
      <div className="owner-order-actions">
        {order.next_statuses.length > 0 && (
          <form className="manage-panel" key={`status-${order.revision}`} onSubmit={(event) => changeStatus("status", event)}>
            <h3>Fulfilment status</h3>
            <label className="field">Next status<select name="status" required><option value="">Choose next status</option>{order.next_statuses.map((value) => <option key={value} value={value}>{statusLabel(value)}</option>)}</select></label>
            <label className="field">Customer-facing note<textarea name="note" maxLength={500} rows={2} /></label>
            <button className="button button-dark" disabled={mutation.isPending}>Update status</button>
          </form>
        )}
        <form className="manage-panel" key={`tracking-${order.revision}`} onSubmit={(event) => {
          event.preventDefault(); const data = new FormData(event.currentTarget);
          apply("tracking", { courier: data.get("courier"), tracking_number: data.get("tracking_number"), tracking_url: data.get("url") || null, estimated_delivery: data.get("estimate") || null, note: data.get("note") });
        }}>
          <h3>Shipment tracking</h3>
          <div className="manage-form-grid">
            <label className="field">Courier<input name="courier" defaultValue={order.tracking.courier} maxLength={80} /></label>
            <label className="field">Tracking number<input name="tracking_number" defaultValue={order.tracking.tracking_number} maxLength={100} /></label>
            <label className="field">Tracking URL<input type="url" name="url" defaultValue={order.tracking.tracking_url || ""} placeholder="https://" /></label>
            <label className="field">Estimated delivery<input type="date" name="estimate" defaultValue={order.tracking.estimated_delivery || ""} /></label>
          </div>
          <label className="field">Customer-facing note<textarea name="note" maxLength={500} rows={2} /></label>
          <button className="button button-dark" disabled={mutation.isPending}>Save tracking</button>
        </form>
        {order.source === "website" && paymentOpen && order.fulfilment_status !== "cancelled" && (
          <form className="manage-panel" key={`charges-${order.revision}`} onSubmit={(event) => {
            event.preventDefault();
            const values = new FormData(event.currentTarget);
            try {
              apply("charges", {
                discount_minor: minor(String(values.get("discount") || "0")),
                shipping_minor: minor(String(values.get("shipping") || "0")),
                tax_minor: minor(String(values.get("tax") || "0")),
              });
            } catch (error) { setFormError(error); }
          }}>
            <h3>Confirm order charges</h3>
            <div className="manage-form-grid">
              <label className="field">Delivery fee (₹)<input name="shipping" type="number" min="0" step=".01" defaultValue={rupeeInput(order.shipping_minor)} /></label>
              <label className="field">Tax (₹)<input name="tax" type="number" min="0" step=".01" defaultValue={rupeeInput(order.tax_minor)} /></label>
              <label className="field">Discount (₹)<input name="discount" type="number" min="0" step=".01" defaultValue={rupeeInput(order.discount_minor)} /></label>
            </div>
            <button className="button button-outline manage-add" disabled={mutation.isPending}>Save order charges</button>
          </form>
        )}
        {paymentOpen && order.fulfilment_status !== "cancelled" && (
          <form className="manage-panel" key={`pay-${order.revision}`} onSubmit={(event) => {
            event.preventDefault(); const data = new FormData(event.currentTarget);
            apply("payment", { action: data.get("action"), method: data.get("method") || null, note: data.get("note") });
          }}>
            <h3>Record payment</h3>
            <label className="field">Outcome<select name="action"><option value="paid">Payment received</option>{order.payment_status === "pending" && <option value="failed">Payment failed</option>}</select></label>
            <label className="field">Payment method<select name="method"><option value="">Choose a method</option>{paymentMethods.map((method) => <option key={method} value={method}>{statusLabel(method)}</option>)}</select></label>
            <label className="field">Customer-facing note<textarea name="note" maxLength={500} rows={2} /></label>
            <button className="button button-dark" disabled={mutation.isPending}>Save payment record</button>
          </form>
        )}
        {refundOpen && (
          <form className="manage-panel" key={`refund-${order.revision}`} onSubmit={(event) => {
            event.preventDefault(); const data = new FormData(event.currentTarget);
            apply("payment", { action: "refund", amount_minor: minor(String(data.get("refund"))), note: data.get("reason") });
          }}>
            <h3>Record external refund</h3>
            <p className="manage-muted">Remaining refundable amount {formatPrice(order.total_minor - order.refunded_minor)}</p>
            <label className="field">Refund amount (₹)<input name="refund" type="number" min=".01" max={(order.total_minor - order.refunded_minor) / 100} step=".01" required /></label>
            <label className="field">Customer-facing reason<textarea name="reason" maxLength={500} rows={2} required /></label>
            <button className="button button-outline" disabled={mutation.isPending}>Save refund record</button>
          </form>
        )}
        {order.next_return_statuses.length > 0 && (
          <form className="manage-panel" key={`return-${order.revision}`} onSubmit={(event) => changeStatus("returns", event)}>
            <h3>Return or exchange</h3>
            <label className="field">Next step<select name="status" required><option value="">Choose next step</option>{order.next_return_statuses.map((value) => <option key={value} value={value}>{statusLabel(value)}</option>)}</select></label>
            <label className="field">Customer-facing note<textarea name="note" maxLength={500} rows={2} /></label>
            <button className="button button-outline" disabled={mutation.isPending}>Save return update</button>
          </form>
        )}
      </div>
      <OrderDetails order={order} showActor />
    </div>
  );
}

export function OwnerCustomers() {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const customers = useQuery({
    queryKey: ["owner", "customers", query, page],
    queryFn: ({ signal }) => api<Page<DirectoryCustomer>>(`/owner/customers?${new URLSearchParams({ q: query, page: String(page) })}`, { signal }),
  });
  return (
    <>
      <SearchBox label="Find a customer" onSearch={(value) => { setQuery(value); setPage(1); }} />
      <Notice error={customers.error} />
      {customers.isPending && <p role="status">Loading customers…</p>}
      {customers.data?.items.length === 0 && <Empty title="No matching customers" />}
      <div className="manage-rows">
        {customers.data?.items.map((row) => (
          <article className="manage-row" key={row.id}><div><strong>{row.name}</strong><small>{row.login}</small></div><span>{row.email || "No email saved"}</span><small>{row.created_at && `Joined ${dateLabel(row.created_at)}`}</small></article>
        ))}
      </div>
      <Pager data={customers.data} onPage={setPage} />
    </>
  );
}
