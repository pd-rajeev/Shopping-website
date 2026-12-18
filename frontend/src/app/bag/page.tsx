import type { Metadata } from "next";
import { Bag } from "@/components/saved-items";

export const metadata: Metadata = { title: "Shopping bag", robots: { index: false } };

export default function BagPage() {
  return <div className="wrap page-space"><h1>Your bag</h1><Bag /></div>;
}
