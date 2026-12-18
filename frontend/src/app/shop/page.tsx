import type { Metadata } from "next";
import Link from "next/link";
import { X } from "lucide-react";
import { CatalogControls } from "@/components/catalog-controls";
import { ProductCard } from "@/components/product-card";
import { categories, products } from "@/lib/server-catalog";

export const metadata: Metadata = { title: "Shop the collection" };

type ShopParams = Record<string, string | string[] | undefined>;

function shopParams(raw: ShopParams) {
  const params = new URLSearchParams();
  for (const [name, limit] of [["q", 100], ["category", 100], ["size", 24]] as const) {
    const value = raw[name];
    if (typeof value === "string" && value.trim()) params.set(name, value.trim().slice(0, limit));
  }
  if (raw.available === "true") params.set("available", "true");
  if (raw.sort === "price-asc" || raw.sort === "price-desc") params.set("sort", raw.sort);
  const page = Number(raw.page);
  if (Number.isSafeInteger(page) && page > 1 && page <= 1000) params.set("page", String(page));
  return params;
}

export default async function ShopPage({ searchParams }: { searchParams: Promise<ShopParams> }) {
  const params = shopParams(await searchParams);
  const catalogParams = new URLSearchParams(params);
  catalogParams.set("facets", "true");
  const [catalog, allCategories] = await Promise.all([products(catalogParams), categories()]);
  const query = params.get("q");
  const categorySlug = params.get("category");
  const category = allCategories.find(({ slug }) => slug === categorySlug);
  const chips = new Map([
    ["q", query], ["category", category?.label || categorySlug],
    ["size", params.get("size")], ["available", params.has("available") ? "In stock" : null],
  ]);
  const lastPage = Math.min(Math.ceil(catalog.total / catalog.page_size), 1000);

  function changePage(page: number) {
    const next = new URLSearchParams(params);
    next.set("page", String(page));
    return `/shop?${next}`;
  }

  return (
    <div className="wrap page-space">
      <h1>{query ? `Results for “${query}”` : category?.label || "Shop the collection"}</h1>
      {catalog.demo && <p className="catalog-notice">Sample collection</p>}
      <div className="catalog-bar">
        <p>{catalog.total} {catalog.total === 1 ? "product" : "products"}</p>
        <CatalogControls key={params.toString()} query={params.toString()} categories={allCategories} options={catalog.options ?? []} />
      </div>
      {Array.from(chips.values()).some(Boolean) && (
        <div className="chip-list" aria-label="Applied filters">
          {Array.from(chips, ([key, value]) => {
            if (!value) return null;
            const next = new URLSearchParams(params);
            next.delete(key);
            next.delete("page");
            return <Link key={key} className="chip" href={next.size ? `/shop?${next}` : "/shop"} aria-label={`Remove ${value} filter`}>{value} <X size={15} aria-hidden="true" /></Link>;
          })}
        </div>
      )}
      {catalog.items.length > 0 ? (
        <div className="product-grid">
          {catalog.items.map((product, index) => <ProductCard key={product.slug} product={product} eager={index < 2} />)}
        </div>
      ) : (
        <div className="empty-state">
          <h2>No products to show</h2>
          <p>Try a different search or clear the filters.</p>
          <Link href="/shop" className="button button-dark">Shop all</Link>
        </div>
      )}
      {(lastPage > 1 || catalog.page > 1) && (
        <nav className="pagination" aria-label="Catalog pages">
          {catalog.page > 1 && <Link href={changePage(catalog.page - 1)} className="button button-outline">Previous</Link>}
          {catalog.page < lastPage && <Link href={changePage(catalog.page + 1)} className="button button-outline">Next</Link>}
        </nav>
      )}
    </div>
  );
}
