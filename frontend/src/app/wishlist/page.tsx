import type { Metadata } from "next";
import { Wishlist } from "@/components/saved-items";

export const metadata: Metadata = { title: "Wishlist", robots: { index: false } };

export default function WishlistPage() {
  return <div className="wrap page-space"><h1>Wishlist</h1><Wishlist /></div>;
}
