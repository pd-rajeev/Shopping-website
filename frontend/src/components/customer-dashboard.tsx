"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Clock, Heart, LogOut, MapPin, Package, Plus, UserRound } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { formatPrice } from "@/lib/catalog";
import { api, dateLabel, save, type AddressBook, type Order, type Page, type Profile, type SavedAddress } from "@/lib/management";
import { AddressInputs, AddressText, Empty, Notice, OrderDetails, Pager, Status, readAddress } from "./management-ui";

const links = [
  { view: "current", label: "Current orders", href: "/account/orders", Icon: Package },
  { view: "past", label: "Past orders", href: "/account/orders?view=past", Icon: Clock },
  { view: "addresses", label: "Saved addresses", href: "/account?view=addresses", Icon: MapPin },
  { view: "profile", label: "Profile", href: "/account?view=profile", Icon: UserRound },
  { view: "alerts", label: "Restock alerts", href: "/account?view=alerts", Icon: Bell },
] as const;

export type CustomerView = typeof links[number]["view"];
type Alert = { id: string; slug: string; name: string; sku: string | null; size: string | null; color: string | null; ready: boolean };
const getAlerts = ({ signal }: { signal: AbortSignal }) => api<Alert[]>("/account/restock", { signal });

export function CustomerDashboard({ name, view, signOut, signingOut, error }: {
  name: string; view: CustomerView; signOut: () => void; signingOut: boolean; error: string;
}) {
  const alerts = useQuery({ queryKey: ["customer", "restock"], queryFn: getAlerts, refetchInterval: 20_000 });
  const availableAlerts = alerts.data?.filter((alert) => alert.ready).length ?? 0;
  return (
    <div className="wrap manage-customer">
      <div className="manage-customer-heading">
        <div><h1>Your account</h1><p>Welcome, {name}</p></div>
        <button className="button button-outline" disabled={signingOut} onClick={signOut}><LogOut size={17} /> Sign out</button>
      </div>
      <Notice error={error && new Error(error)} />
      <div className="customer-layout">
        <nav className="customer-menu" aria-label="Your account">
          {links.map(({ view: key, label, href, Icon }) => (
            <Link className="manage-nav-link" key={key} href={href} aria-current={key === view ? "page" : undefined}><Icon size={18} aria-hidden="true" />{label}{key === "alerts" && availableAlerts > 0 && <span className="order-status order-status-in_stock" aria-label={`${availableAlerts} available`}>{availableAlerts}</span>}</Link>
          ))}
          <Link className="manage-nav-link" href="/wishlist"><Heart size={18} aria-hidden="true" />Wishlist</Link>
        </nav>
        <section className="manage-content">
          <h2>{links.find((link) => link.view === view)?.label}</h2>
          {(view === "past" || view === "current") && <CustomerOrders key={view} view={view} />}
          {view === "addresses" && <AddressBookPanel />}
          {view === "profile" && <ProfilePanel />}
          {view === "alerts" && <RestockAlerts />}
        </section>
      </div>
    </div>
  );
}

function CustomerOrders({ view }: { view: "current" | "past" }) {
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState("");
  const orders = useQuery({
    queryKey: ["customer", "orders", view, page],
    queryFn: ({ signal }) => api<Page<Order>>(`/account/orders?view=${view}&page=${page}`, { signal }),
    refetchInterval: view === "current" ? 20_000 : false,
  });
  const detail = useQuery({
    queryKey: ["customer", "order", selected], enabled: !!selected,
    queryFn: ({ signal }) => api<Order>(`/account/orders/${encodeURIComponent(selected)}`, { signal }),
    refetchInterval: selected ? 20_000 : false,
  });
  if (selected) return (
    <div className="manage-stack">
      <button className="text-link manage-back" onClick={() => setSelected("")}>Back to {view} orders</button>
      <Notice error={detail.error} />
      {detail.isPending && <p role="status">Loading order…</p>}
      {detail.data && <>
        <div className="manage-toolbar"><div><h3>{detail.data.number}</h3><p>{dateLabel(detail.data.created_at)}</p></div><div className="manage-buttons"><Status value={detail.data.fulfilment_status} /><Status value={detail.data.payment_status} />{detail.data.return_status !== "none" && <Status value={detail.data.return_status} />}</div></div>
        <OrderDetails order={detail.data} />
      </>}
    </div>
  );
  return (
    <>
      <Notice error={orders.error} />
      {orders.isPending && <p role="status">Loading orders…</p>}
      {!orders.data?.items.length && orders.isSuccess && (
        <Empty title={view === "current" ? "No current orders" : "No past orders"}>
          <p>{view === "current" ? "Orders linked to this account will appear here." : "Delivered and cancelled orders will appear here."}</p>
          <Link className="button button-outline" href="/shop">Browse collection</Link>
        </Empty>
      )}
      <div className="manage-stack">
        {orders.data?.items.map((order) => (
          <article className="manage-panel customer-order-card" key={order.number}>
            <div><h3>{order.number}</h3><p>{dateLabel(order.created_at)} · {order.items.reduce((total, line) => total + line.quantity, 0)} items</p></div>
            <div className="manage-buttons"><Status value={order.fulfilment_status} /><strong>{formatPrice(order.total_minor)}</strong></div>
            <button className="button button-outline" onClick={() => setSelected(order.number)}>View order</button>
          </article>
        ))}
      </div>
      <Pager data={orders.data} onPage={setPage} />
    </>
  );
}

function AddressBookPanel() {
  const [editor, setEditor] = useState<string | null>(null);
  const key = ["customer", "addresses"];
  const cache = useQueryClient();
  const addresses = useQuery({ queryKey: key, queryFn: ({ signal }) => api<AddressBook>("/account/addresses", { signal }) });
  const change = useMutation({
    mutationFn: ({ path, method, data }: { path: string; method: "POST" | "PUT" | "DELETE"; data?: unknown }) =>
      method === "DELETE" ? api<AddressBook>(path, { method }) : save<AddressBook>(path, method, data),
    onSuccess: (updated) => { cache.setQueryData(key, updated); setEditor(null); },
    onError: () => { void cache.invalidateQueries({ queryKey: key }); },
  });
  const book = addresses.data;
  const current = book?.items.find((item) => item.id === editor);
  const path = (id: string) => `/account/addresses/${encodeURIComponent(id)}`;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!book) return;
    const data = new FormData(event.currentTarget);
    change.mutate({
      path: current ? path(current.id) : "/account/addresses", method: current ? "PUT" : "POST",
      data: { ...readAddress(data), label: data.get("label"), make_default: data.has("default"), revision: book.revision },
    });
  }

  return (
    <>
      <Notice error={addresses.error || change.error} />
      {addresses.isPending && <p role="status">Loading saved addresses…</p>}
      {book && editor === null && <button className="button button-dark manage-add" onClick={() => { change.reset(); setEditor("new"); }}><Plus size={17} /> Add address</button>}
      {book && editor && (
        <form className="manage-panel manage-stack" key={editor} onSubmit={submit}>
          <h3>{current ? "Edit address" : "Add address"}</h3>
          <label className="field">Address type<select name="label" defaultValue={current?.label || "Home"}><option>Home</option><option>Work</option><option>Other</option></select></label>
          <AddressInputs address={current} />
          <label className="check-field"><input type="checkbox" name="default" defaultChecked={!book.items.length || book.default_id === current?.id} /> Set as default</label>
          <div className="manage-buttons"><button className="button button-dark" disabled={change.isPending}>Save address</button><button type="button" className="button button-outline" onClick={() => { change.reset(); setEditor(null); }}>Cancel</button></div>
        </form>
      )}
      {book && !book.items.length && !editor && <Empty title="No saved addresses"><p>Add an address for future deliveries.</p></Empty>}
      <div className="address-grid">
        {book?.items.map((address: SavedAddress) => (
          <article className="manage-panel manage-stack" key={address.id}>
            <div className="manage-toolbar"><h3>{address.label}</h3>{book.default_id === address.id && <span className="order-status">Default</span>}</div>
            <AddressText address={address} />
            <div className="manage-buttons">
              <button className="text-link" onClick={() => { change.reset(); setEditor(address.id); }}>Edit</button>
              {book.default_id !== address.id && <button className="text-link" disabled={change.isPending} onClick={() => change.mutate({ path: path(address.id), method: "PUT", data: { ...address, revision: book.revision, make_default: true } })}>Make default</button>}
              <button className="text-link" disabled={change.isPending} onClick={() => {
                if (window.confirm(`Remove this ${address.label.toLowerCase()} address?`)) change.mutate({ path: `${path(address.id)}?revision=${book.revision}`, method: "DELETE" });
              }}>Remove</button>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}

function ProfilePanel() {
  const cache = useQueryClient();
  const profile = useQuery({ queryKey: ["customer", "profile"], queryFn: ({ signal }) => api<Profile>("/account/profile", { signal }) });
  const edit = useMutation({
    mutationFn: (data: { name: string; email: string | null }) => save<Profile>("/account/profile", "PATCH", data),
    onSuccess: (updated) => {
      cache.setQueryData(["customer", "profile"], updated);
      void cache.invalidateQueries({ queryKey: ["account"] });
    },
  });
  const password = useMutation({
    mutationFn: (data: { current_password: string; new_password: string }) => save<void>("/account/password", "POST", data),
    onSuccess: async () => {
      await api("/auth/logout", { method: "POST" }).catch(() => {});
      cache.removeQueries({ queryKey: ["customer"] });
      cache.setQueryData(["account"], null);
    },
  });
  return (
    <div className="manage-stack">
      <Notice error={profile.error} />
      {profile.isPending && <p role="status">Loading profile…</p>}
      {profile.data && <form className="manage-panel" onSubmit={(event) => {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        edit.mutate({ name: String(values.get("name")).trim(), email: String(values.get("email")).trim() || null });
      }}>
        <h3>Personal details</h3>
        <label className="field">Name<input name="name" autoComplete="name" required maxLength={100} defaultValue={profile.data.name} /></label>
        <label className="field">Email<input type="email" name="email" autoComplete="email" maxLength={254} defaultValue={profile.data.email || ""} /></label>
        <p className="manage-muted">Sign-in ID <strong>{profile.data.login}</strong></p>
        <Notice error={edit.error} />
        {edit.isSuccess && <p className="manage-success" role="status">Profile saved.</p>}
        <button className="button button-dark" disabled={edit.isPending}>Save profile</button>
      </form>}
      <details className="manage-panel">
        <summary>Change password</summary>
        <form className="manage-password" onSubmit={(event) => {
          event.preventDefault();
          const values = new FormData(event.currentTarget);
          password.mutate({ current_password: String(values.get("current")), new_password: String(values.get("next")) });
        }}>
          <p className="manage-muted">Use at least 15 characters. You’ll sign in again after saving.</p>
          <label className="field">Current password<input name="current" type="password" autoComplete="current-password" required maxLength={256} /></label>
          <label className="field">New password<input name="next" type="password" autoComplete="new-password" required minLength={15} maxLength={256} /></label>
          <Notice error={password.error} />
          <button className="button button-dark" disabled={password.isPending}>Update password</button>
        </form>
      </details>
    </div>
  );
}

function RestockAlerts() {
  const cache = useQueryClient();
  const alerts = useQuery({
    queryKey: ["customer", "restock"], refetchInterval: 20_000,
    queryFn: getAlerts,
  });
  const remove = useMutation({
    mutationFn: (id: string) => api<void>(`/account/restock/${id}`, { method: "DELETE" }),
    onSuccess: () => cache.invalidateQueries({ queryKey: ["customer", "restock"] }),
  });
  return (
    <>
      <Notice error={alerts.error || remove.error} />
      {alerts.isPending && <p role="status">Loading restock alerts…</p>}
      {alerts.data?.length === 0 && <Empty title="No restock alerts"><p>Choose Notify me on a sold-out item to watch for restocks.</p></Empty>}
      <div className="manage-stack">
        {alerts.data?.map((alert) => (
          <article className="manage-panel manage-toolbar" key={alert.id}>
            <div><Link className="text-link" href={`/products/${encodeURIComponent(alert.slug)}`}>{alert.name}</Link><p>{[alert.color, alert.size].filter(Boolean).join(" · ")}</p></div>
            <div className="manage-buttons"><Status value={alert.ready ? "in_stock" : "watching"} /><button className="text-link" disabled={remove.isPending} onClick={() => remove.mutate(alert.id)}>Remove alert</button></div>
          </article>
        ))}
      </div>
    </>
  );
}
