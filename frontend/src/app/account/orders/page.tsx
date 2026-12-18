import type { Metadata } from "next";
import { Account } from "@/components/account";

export const metadata: Metadata = { title: "Your orders", robots: { index: false } };

export default async function AccountOrders({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { view } = await searchParams;
  return <Account customerView={view === "past" ? "past" : "current"} />;
}
