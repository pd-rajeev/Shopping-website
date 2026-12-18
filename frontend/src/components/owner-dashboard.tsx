"use client";

import { useQuery } from "@tanstack/react-query";
import { BarChart3, Boxes, Ellipsis, ExternalLink, LayoutGrid, LogOut, PackageCheck, Shirt, Tags, Truck, Users, X } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { formatPrice } from "@/lib/catalog";
import { api, dateLabel, statusLabel } from "@/lib/management";
import { Notice } from "./management-ui";
import { OwnerCategories, OwnerProducts } from "./owner-catalog";
import { OwnerDeliveryFees } from "./owner-delivery-fees";
import { OwnerCustomers, OwnerOrders } from "./owner-orders";

const sections = [
  { key: "overview", label: "Overview", Icon: LayoutGrid },
  { key: "products", label: "Products", Icon: Shirt },
  { key: "inventory", label: "Inventory", Icon: Boxes },
  { key: "categories", label: "Categories", Icon: Tags },
  { key: "orders", label: "Orders", Icon: PackageCheck },
  { key: "delivery", label: "Delivery fees", Icon: Truck },
  { key: "analytics", label: "Analytics", Icon: BarChart3 },
  { key: "customers", label: "Customers", Icon: Users },
] as const;
export type OwnerView = typeof sections[number]["key"];
const primaryViews = new Set<OwnerView>(["overview", "products", "inventory", "orders"]);
const primarySections = sections.filter(({ key }) => primaryViews.has(key));
const secondarySections = sections.filter(({ key }) => !primaryViews.has(key));
const ownerHref = (key: OwnerView) => key === "overview" ? "/owner" : `/owner?view=${key}`;

function OwnerMobileNavigation({ view }: { view: OwnerView }) {
  const more = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <nav className="owner-mobile-nav" aria-label="Owner mobile navigation">
        {primarySections.map(({ key, label, Icon }) => (
          <Link key={key} href={ownerHref(key)} aria-current={view === key ? "page" : undefined}>
            <Icon size={20} aria-hidden="true" /><span>{label}</span>
          </Link>
        ))}
        <button type="button" aria-haspopup="dialog" aria-controls="owner-more-sections" aria-expanded={open} data-active={secondarySections.some(({ key }) => view === key)} onClick={() => {
          more.current?.showModal();
          setOpen(true);
        }}>
          <Ellipsis size={21} aria-hidden="true" /><span>More</span>
        </button>
      </nav>
      <dialog className="dialog owner-more-sheet" id="owner-more-sections" aria-labelledby="owner-more-title" ref={more} onClose={() => setOpen(false)}>
        <div className="dialog-head">
          <h2 id="owner-more-title">More sections</h2>
          <button type="button" className="icon-control" aria-label="Close more sections" onClick={() => more.current?.close()}><X aria-hidden="true" /></button>
        </div>
        <nav className="owner-more-links" aria-label="More owner sections">
          {secondarySections.map(({ key, label, Icon }) => (
            <Link key={key} className="manage-nav-link" href={ownerHref(key)} aria-current={view === key ? "page" : undefined} onClick={() => more.current?.close()}>
              <Icon size={19} aria-hidden="true" />{label}
            </Link>
          ))}
        </nav>
      </dialog>
    </>
  );
}

export function OwnerDashboard({ name, view, signOut, signingOut, error }: {
  name: string; view: OwnerView; signOut: () => void; signingOut: boolean; error: string;
}) {
  return (
    <div className="owner-workspace">
      <header className="owner-topbar">
        <Link className="owner-brand" href="/owner"><strong>Soundarya</strong><small>Owner dashboard</small></Link>
        <div className="manage-buttons">
          <Link className="button button-outline" href="/" target="_blank" rel="noopener noreferrer" aria-label="View shop"><ExternalLink size={17} aria-hidden="true" /><span className="owner-action-label">View shop</span></Link>
          <button className="button button-outline" disabled={signingOut} onClick={signOut} aria-label="Sign out"><LogOut size={17} aria-hidden="true" /><span className="owner-action-label">Sign out</span></button>
        </div>
      </header>
      <div className="owner-workspace-grid">
        <nav className="owner-menu" aria-label="Owner dashboard">
          {sections.map(({ key, label, Icon }) => (
            <Link key={key} className="manage-nav-link" aria-current={view === key ? "page" : undefined} href={ownerHref(key)}><Icon size={18} aria-hidden="true" />{label}</Link>
          ))}
        </nav>
        <section className="manage-content owner-content">
          <div className="owner-area-heading"><h1>{sections.find((item) => item.key === view)?.label}</h1>{view === "overview" && <p>Welcome, {name}</p>}</div>
          <Notice error={error && new Error(error)} />
          {view === "overview" && <Overview />}
          {view === "products" && <OwnerProducts key="products" />}
          {view === "inventory" && <OwnerProducts key="inventory" inventory />}
          {view === "categories" && <OwnerCategories />}
          {view === "orders" && <OwnerOrders />}
          {view === "delivery" && <OwnerDeliveryFees />}
          {view === "analytics" && <Analytics />}
          {view === "customers" && <OwnerCustomers />}
        </section>
      </div>
      <OwnerMobileNavigation view={view} />
    </div>
  );
}

function Metrics({ data }: { data: [string, string | number][] }) {
  return <dl className="manage-metrics">{data.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}

function Overview() {
  const catalog = useQuery({
    queryKey: ["owner", "overview"],
    queryFn: ({ signal }) => api<{ products: number; categories: number; customers: number; low_stock_products: number; out_of_stock_products: number }>("/owner/overview", { signal }),
  });
  const sales = useQuery({ queryKey: ["owner", "analytics", "default"], queryFn: ({ signal }) => api<AnalyticsReport>("/owner/analytics", { signal }) });
  return (
    <>
      <Notice error={catalog.error || sales.error} />
      {(catalog.isPending || sales.isPending) && <p role="status">Loading overview…</p>}
      {catalog.data && <Metrics data={[
        ["Products", catalog.data.products], ["Categories", catalog.data.categories],
        ["Customers", catalog.data.customers], ["Low-stock products", catalog.data.low_stock_products],
        ["Out-of-stock products", catalog.data.out_of_stock_products],
      ]} />}
      <div className="manage-toolbar"><h2>Last 30 days</h2><Link className="text-link" href="/owner?view=analytics">View analytics</Link></div>
      {sales.data && <>
        <Metrics data={[
          ["Orders", sales.data.stats.orders], ["Paid orders", sales.data.stats.paid_orders],
          ["Net collected", formatPrice(sales.data.stats.net_minor)], ["Cancelled orders", sales.data.stats.cancelled_orders],
        ]} />
        <div className="manage-two">
          <Ranked title="Fulfilment status" rows={sales.data.statuses} />
          <Ranked title="Top products by units sold" rows={sales.data.products} />
        </div>
      </>}
    </>
  );
}

type Rank = { label: string; value: number };
type AnalyticsReport = {
  start: string; end: string;
  stats: {
    orders: number; paid_orders: number; gross_minor: number; discount_minor: number; shipping_minor: number; tax_minor: number;
    collected_minor: number; net_minor: number; refunded_minor: number; average_minor: number; refunds: number;
    payment_success_rate: number | null; failed_orders: number; cancelled_orders: number; return_orders: number;
    cancellation_rate: number | null; refund_rate: number | null; repeat_buyer_rate: number | null;
    new_accounts: number; new_buyers: number; returning_customers: number;
  };
  statuses: Rank[]; payment_methods: Rank[]; categories: Rank[]; products: Rank[]; sizes: Rank[]; colors: Rank[]; cities: Rank[];
  series: { date: string; orders: number; collected_minor: number; refunded_minor: number }[];
};

function Ranked({ rows, title, money = false }: { rows: Rank[]; title: string; money?: boolean }) {
  const max = Math.max(1, ...rows.map((item) => item.value));
  return (
    <section className="manage-panel">
      <h3>{title}</h3>
      {rows.length ? <ul className="ranked-list">{rows.map(({ label, value }) => (
        <li key={label}><div><span>{title === "Fulfilment status" || title === "Payment methods" ? statusLabel(label) : label}</span><strong>{money ? formatPrice(value) : value}</strong></div><div className="ranked-track" aria-hidden="true"><span style={{ width: `${100 * value / max}%` }} /></div></li>
      ))}</ul> : <p className="manage-muted">No data for this period.</p>}
    </section>
  );
}

function indiaToday(offset = 0) {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

function Analytics() {
  const [range, setRange] = useState({ start: indiaToday(-29), end: indiaToday() });
  const [draft, setDraft] = useState(range);
  const [metric, setMetric] = useState<"orders" | "collected_minor" | "refunded_minor">("collected_minor");
  const report = useQuery({
    queryKey: ["owner", "analytics", range],
    queryFn: ({ signal }) => api<AnalyticsReport>(`/owner/analytics?${new URLSearchParams(range)}`, { signal }),
  });
  const data = report.data;
  const stats = data?.stats;
  const maxDailyValue = Math.max(1, ...(data?.series.map((point) => point[metric]) ?? []));
  const percent = (value: number | null) => value == null ? "—" : `${value}%`;
  function preset(duration: number, offset = 0) {
    const next = { start: indiaToday(offset - duration + 1), end: indiaToday(offset) };
    setDraft(next); setRange(next);
  }
  return (
    <div className="manage-stack">
      <section className="manage-panel">
        <div className="manage-buttons manage-date-presets">
          <button className="button button-outline" onClick={() => preset(1)}>Today</button><button className="button button-outline" onClick={() => preset(1, -1)}>Yesterday</button>
          <button className="button button-outline" onClick={() => preset(7)}>Last 7 days</button><button className="button button-outline" onClick={() => preset(30)}>Last 30 days</button>
          <button className="button button-outline" onClick={() => { const end = indiaToday(); const next = { start: `${end.slice(0, 7)}-01`, end }; setDraft(next); setRange(next); }}>This month</button>
          <button className="button button-outline" onClick={() => {
            const first = new Date(`${indiaToday().slice(0, 7)}-01T00:00:00Z`);
            first.setUTCDate(0);
            const end = first.toISOString().slice(0, 10);
            const next = { start: `${end.slice(0, 7)}-01`, end };
            setDraft(next); setRange(next);
          }}>Previous month</button>
        </div>
        <form className="manage-toolbar manage-date-form" onSubmit={(event) => { event.preventDefault(); setRange(draft); }}>
          <label className="field">From<input type="date" required value={draft.start} max={draft.end} onChange={(event) => setDraft({ ...draft, start: event.target.value })} /></label>
          <label className="field">To<input type="date" required value={draft.end} min={draft.start} onChange={(event) => setDraft({ ...draft, end: event.target.value })} /></label>
          <button className="button button-dark">Apply date range</button>
          <small className="manage-muted">India Standard Time</small>
        </form>
      </section>
      <Notice error={report.error} />
      {report.isPending && <p role="status">Loading analytics…</p>}
      {data && stats && <>
        <Metrics data={[
          ["Orders placed", stats.orders], ["Payments received", stats.paid_orders], ["Net collected", formatPrice(stats.net_minor)],
          ["Average paid order", formatPrice(stats.average_minor)], ["Cancelled orders", stats.cancelled_orders],
          ["Orders with returns", stats.return_orders], ["Failed payments", stats.failed_orders],
          ["Payment success rate", percent(stats.payment_success_rate)], ["Cancellation rate", percent(stats.cancellation_rate)],
          ["Refunds recorded", stats.refunds], ["Refund rate on paid orders", percent(stats.refund_rate)],
          ["New customer accounts", stats.new_accounts], ["First-time buyers", stats.new_buyers], ["Returning buyers", stats.returning_customers],
          ["Repeat buyer rate", percent(stats.repeat_buyer_rate)],
        ]} />
        <div className="manage-two">
          <section className="manage-panel">
            <h3>Sales breakdown</h3>
            <dl className="order-amounts">
              {([
                ["Gross merchandise sales", stats.gross_minor], ["Discounts", -stats.discount_minor], ["Shipping collected", stats.shipping_minor],
                ["Tax collected", stats.tax_minor], ["Collected", stats.collected_minor], ["Refunds recorded", -stats.refunded_minor], ["Net collected", stats.net_minor],
              ] as const).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{formatPrice(value)}</dd></div>)}
            </dl>
          </section>
          <section className="manage-panel">
            <div className="manage-toolbar"><h3>Daily activity</h3><select aria-label="Daily activity metric" value={metric} onChange={(event) => setMetric(event.target.value as typeof metric)}><option value="collected_minor">Collected</option><option value="orders">Orders</option><option value="refunded_minor">Refunds</option></select></div>
            {data.series.some((day) => day[metric]) ? (
              <ul className="ranked-list manage-trend">
                {data.series.map((day) => <li key={day.date}><div><span>{dateLabel(day.date)}</span><strong>{metric === "orders" ? day[metric] : formatPrice(day[metric])}</strong></div><div className="ranked-track" aria-hidden="true"><span style={{ width: `${100 * day[metric] / maxDailyValue}%` }} /></div></li>)}
              </ul>
            ) : <p className="manage-muted">No activity for this metric.</p>}
          </section>
          <Ranked title="Fulfilment status" rows={data.statuses} />
          <Ranked title="Payment methods" rows={data.payment_methods} money />
          <Ranked title="Gross sales by category" rows={data.categories} money />
          <Ranked title="Top products by units sold" rows={data.products} />
          <Ranked title="Sizes and options by units sold" rows={data.sizes} />
          <Ranked title="Colours and finishes by units sold" rows={data.colors} />
          <Ranked title="Sales by city" rows={data.cities} money />
        </div>
      </>}
    </div>
  );
}
