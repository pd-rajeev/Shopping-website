"use client";

import { useQueries } from "@tanstack/react-query";
import { Heart, Minus, Plus, ShoppingBag } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { detailPath, formatPrice, productApiPath, type Product } from "@/lib/catalog";
import { ProductCard } from "./product-card";
import { setBagQuantity, toggleWishlist, useShopState } from "./shop-state";

function useProducts(slugs: string[]) {
  return useQueries({
    queries: slugs.map((slug) => ({
      queryKey: ["product", slug],
      queryFn: async ({ signal }): Promise<Product | null> => {
        const response = await fetch(productApiPath(slug), { cache: "no-store", signal });
        if (response.status === 404) return null;
        if (!response.ok) throw new Error("This product is temporarily unavailable.");
        return response.json();
      },
    })),
  });
}

export function Wishlist() {
  const { wishlist } = useShopState();
  const records = useProducts(wishlist);
  if (wishlist.length === 0) {
    return (
      <div className="empty-state">
        <Heart size={31} aria-hidden="true" />
        <h2>Your wishlist is empty</h2>
        <p>Save pieces you’d like to come back to.</p>
        <Link href="/shop" className="button button-dark">Browse the collection</Link>
      </div>
    );
  }
  return (
    <div className="product-grid">
      {records.map((result, index) => {
        const slug = wishlist[index];
        if (result.data) return <ProductCard key={slug} product={result.data} />;
        return (
          <article className="bag-summary" key={slug}>
            <p>{result.isPending ? "Loading saved item…" : result.isError ? "Couldn’t load this item." : "This item is no longer available."}</p>
            {result.isError && <button className="text-link" onClick={() => result.refetch()}>Try again</button>}
            {!result.isPending && <button className="text-link" onClick={() => toggleWishlist(slug)}>Remove item</button>}
          </article>
        );
      })}
    </div>
  );
}

export function Bag() {
  const { bag } = useShopState();
  const slugs = [...new Set(bag.map((line) => line.slug))];
  const results = useProducts(slugs);
  const products = new Map(slugs.map((slug, index) => [slug, results[index]]));
  if (bag.length === 0) {
    return (
      <div className="empty-state">
        <ShoppingBag size={31} aria-hidden="true" />
        <h2>Your bag is empty</h2>
        <Link href="/shop" className="button button-dark">Continue shopping</Link>
      </div>
    );
  }
  let subtotal = 0;
  let needsReview = false;
  const lines = bag.map((line) => {
    const result = products.get(line.slug);
    const product = result?.data;
    const variant = product?.variants.find((item) => item.sku === line.sku);
    const unit = variant?.price_minor ?? product?.price_minor;
    if (variant && unit !== undefined && line.quantity <= variant.stock) {
      subtotal += unit * line.quantity;
    } else {
      needsReview = true;
    }
    return { line, result, product, variant, unit };
  });
  return (
    <div className="bag-grid">
      <div>
        {lines.map(({ line, result, product, variant, unit }) => {
          const image = product?.images[0];
          const title = product?.name ?? "Bag item";
          return (
            <article className="bag-line" key={line.sku}>
              <div className="bag-photo">
                {image && <Image src={image.src} alt={image.alt} fill sizes="80px" unoptimized={image.src.startsWith("https://")} />}
              </div>
              <div>
                <div className="bag-line-description">
                  <h2>{product ? <Link href={detailPath(product.slug)}>{title}</Link> : title}</h2>
                  {unit !== undefined && variant && <span>{formatPrice(unit * line.quantity)}</span>}
                </div>
                {variant && (variant.color !== "Standard" || variant.size !== "Standard") && <p>
                  {[variant.color !== "Standard" && variant.color, variant.size !== "Standard" && `${product?.option_label || "Size"} ${variant.size}`].filter(Boolean).join(" · ")}
                </p>}
                {result?.isPending && <p role="status">Checking availability…</p>}
                {result?.isError && <button className="text-link" onClick={() => result.refetch()}>Retry availability check</button>}
                {result?.isSuccess && (!variant || line.quantity > variant.stock) && (
                  <p role="status">{variant?.stock ? `Only ${variant.stock} available. Update the quantity.` : "This variant is no longer available."}</p>
                )}
                <div className="bag-actions">
                  <button className="icon-control" aria-label={`Decrease quantity of ${title}`} disabled={line.quantity <= 1} onClick={() => setBagQuantity(line.sku, line.quantity - 1)}><Minus aria-hidden="true" /></button>
                  <span aria-label={`Quantity ${line.quantity}`}>{line.quantity}</span>
                  <button className="icon-control" aria-label={`Increase quantity of ${title}`} disabled={!variant || line.quantity >= variant.stock} onClick={() => setBagQuantity(line.sku, line.quantity + 1)}><Plus aria-hidden="true" /></button>
                  <button className="text-link" aria-label={`Remove ${title} from bag`} onClick={() => setBagQuantity(line.sku, 0)}>Remove</button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
      <aside className="bag-summary" aria-label="Bag summary">
        <h2>Subtotal</h2>
        <p role="status">{needsReview ? "Review availability to see the subtotal." : formatPrice(subtotal)}</p>
        {!needsReview && <Link className="button button-dark bag-checkout-link" href="/checkout">Proceed to checkout</Link>}
        <Link href="/shop" className="text-link">Continue shopping</Link>
      </aside>
    </div>
  );
}
