import type { Metadata } from "next";
import { Account } from "@/components/account";

export const metadata: Metadata = { title: "Account", robots: { index: false } };

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ view?: string; next?: string }> }) {
  const { view, next } = await searchParams;
  return <Account customerView={view === "addresses" || view === "alerts" || view === "profile" ? view : "current"} returnToCheckout={next === "checkout"} />;
}
