import type { Metadata } from "next";
import Link from "next/link";
import { CategoryGrid } from "@/components/category-grid";
import { categories } from "@/lib/server-catalog";

export const metadata: Metadata = { title: "Categories" };

export default async function CategoriesPage() {
  const items = await categories();
  return (
    <div className="wrap page-space">
      <h1>Shop by category</h1>
      {items.length > 0 ? <CategoryGrid items={items} /> : (
        <div className="empty-state"><p>Collections are coming soon.</p><Link href="/" className="button button-dark">Go home</Link></div>
      )}
    </div>
  );
}
