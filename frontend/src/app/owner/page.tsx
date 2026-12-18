import type { Metadata } from "next";
import { Account } from "@/components/account";
import type { OwnerView } from "@/components/owner-dashboard";

export const metadata: Metadata = { title: "Owner dashboard", robots: { index: false } };

export default async function OwnerPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { view } = await searchParams;
  const selected: OwnerView = view === "products" || view === "inventory" || view === "categories" || view === "orders" || view === "delivery" || view === "analytics" || view === "customers" ? view : "overview";
  return <div className="owner-page"><Account owner ownerView={selected} /></div>;
}
