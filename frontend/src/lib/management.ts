import type { Category, Product } from "./catalog";

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/v1${path}`, { cache: "no-store", ...init });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const detail = body?.detail;
    if (typeof detail === "string") throw new Error(detail);
    if (Array.isArray(detail) && detail[0]?.msg) {
      const issue = detail[0];
      const field = issue.loc?.slice(1).join(" ").replaceAll("_", " ");
      throw new Error(field ? `${field} — ${issue.msg}` : issue.msg);
    }
    throw new Error("The request could not be completed. Try again.");
  }
  if (response.status === 204) return undefined as T;
  return response.json();
}

export function save<T>(path: string, method: "POST" | "PUT" | "PATCH", body: unknown): Promise<T> {
  return api<T>(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

export function minor(value: string) {
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(value)) throw new Error("Enter an amount with up to two decimal places.");
  const [whole, fraction = ""] = value.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

export function rupeeInput(value: number) {
  return (value / 100).toFixed(2).replace(/\.00$/, "");
}

export function dateLabel(value: string) {
  return new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
}

export function localDateTime(value: string) {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function slugify(value: string) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export function statusLabel(value: string) {
  const names: Record<string, string> = {
    placed: "Order placed", ready_to_ship: "Ready to ship", out_for_delivery: "Out for delivery",
    bank_transfer: "Bank transfer", upi: "UPI", partially_refunded: "Partially refunded", none: "No return",
  };
  return names[value] ?? (value.charAt(0).toUpperCase() + value.slice(1).replaceAll("_", " "));
}

export type Page<T> = { items: T[]; total: number; page: number; page_size: number };
export type StockEvent = { sku: string; before: number; after: number; reason: string; at: string; actor: string };
export type OwnerProduct = Product & {
  active: boolean; revision: number; published_at: string; mrp_minor: number | null; stock_history: StockEvent[];
};
export type OwnerCategory = Category & { active: boolean; revision: number; sort_order: number };
export type DirectoryCustomer = { id: string; name: string; login: string; email?: string; created_at?: string };
export type DeliveryRegion = { code: string; name: string };
export type DeliveryFees = { revision: number; default_minor: number | null; state_fees: Record<string, number> };
export const deliveryRegions = ({ signal }: { signal: AbortSignal }) => api<DeliveryRegion[]>("/delivery/regions", { signal });

export type AddressFields = {
  recipient: string; phone: string; line1: string; line2: string; city: string; state: string; postal_code: string;
  building?: string; area?: string; district?: string;
};
export type SavedAddress = AddressFields & { id: string; label: "Home" | "Work" | "Other" };
export type AddressBook = { items: SavedAddress[]; default_id: string | null; revision: number };
export type Profile = { name: string; email: string | null; login: string };

export type HistoryEvent = { at: string; kind: string; status: string; note: string; actor?: string };
export type Line = { sku: string; name: string; quantity: number; color: string; size: string; unit_minor: number; line_minor: number };
export type Tracking = { courier: string; tracking_number: string; tracking_url: string | null; estimated_delivery: string | null };
export type Order = {
  number: string; created_at: string; fulfilment_status: string; payment_status: string; return_status: string;
  items: Line[]; subtotal_minor: number; discount_minor: number; shipping_minor: number; tax_minor: number;
  total_minor: number; refunded_minor: number; tracking: Tracking; delivery_address: AddressFields | null;
  history?: HistoryEvent[];
  source?: "manual" | "website" | null; charges_confirmed?: boolean | null;
  quoted_delivery_fee_minor?: number | null;
  address_type?: string | null; delivery_instructions?: string | null;
};
export type OwnerOrder = Order & {
  buyer_name: string; customer_id: string | null; reference: string; city: string; revision: number;
  next_statuses: string[]; next_return_statuses: string[]; payment_method: string | null;
  contact_email?: string; contact_phone?: string;
};
