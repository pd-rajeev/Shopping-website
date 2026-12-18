"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Maximize2, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";
import { formatPrice, productApiPath, type Product } from "@/lib/catalog";
import { addToBag } from "./shop-state";
import { WishlistButton } from "./wishlist-button";
import { RestockButton } from "./restock-button";

export function ProductDetail({ product }: { product: Product }) {
  const live = useQuery<Product | null>({
    queryKey: ["product", product.slug], initialData: product, refetchInterval: 15_000,
    queryFn: async ({ signal }) => {
      const response = await fetch(productApiPath(product.slug), { signal, cache: "no-store" });
      if (response.status === 404) return null;
      if (!response.ok) throw new Error("Could not check availability.");
      return response.json();
    },
  });
  if (live.data === null) return <div className="empty-state"><h1>Product unavailable</h1><Link className="button button-dark" href="/shop">Browse the collection</Link></div>;
  return <ProductOptions product={live.data ?? product} />;
}

function ProductOptions({ product }: { product: Product }) {
  const scroller = useRef<HTMLDivElement>(null);
  const zoom = useRef<HTMLDialogElement>(null);
  const sizes = useRef<HTMLFieldSetElement>(null);
  const [index, setIndex] = useState(0);
  const [notice, setNotice] = useState("");
  const colors = [...new Set(product.variants.map((variant) => variant.color))];
  const defaultColor = product.variants.find((variant) => variant.stock > 0)?.color ?? colors[0];
  const [selectedColor, setColor] = useState(defaultColor);
  const color = colors.includes(selectedColor) ? selectedColor : defaultColor;
  const variants = product.variants.filter((variant) => variant.color === color);
  const [selected, setSelected] = useState("");
  const available = variants.filter((variant) => variant.stock > 0);
  const variant = variants.find((variant) => variant.sku === selected) ?? (available.length === 1 ? available[0] : undefined);
  const quantity = variant?.stock ?? variants.reduce((sum, option) => sum + option.stock, 0);
  const canPurchase = variant ? variant.stock > 0 : available.length > 0;
  const price = variant?.price_minor ?? product.price_minor;
  const image = product.images[index] ?? product.images[0];

  function slide(target: number) {
    const nextIndex = Math.max(0, Math.min(target, product.images.length - 1));
    const strip = scroller.current;
    if (strip) strip.scrollTo({ left: nextIndex * strip.clientWidth });
    setIndex(nextIndex);
  }

  function purchase() {
    if (!variant) {
      const option = product.option_label || "Size";
      setNotice(option === "Size"
        ? "Choose a size to add this item to your bag."
        : `Select ${option.toLowerCase()} to add this item to your bag.`);
      sizes.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
      return;
    }
    setNotice(addToBag(product.slug, variant.sku, variant.stock));
  }

  return (
    <div className="product-detail">
      <div className="gallery">
        <div className="gallery-top">
          <div
            ref={scroller}
            className="gallery-strip"
            onScroll={(event) => {
              const { clientWidth, scrollLeft } = event.currentTarget;
              if (clientWidth) setIndex(Math.round(scrollLeft / clientWidth));
            }}
          >
            {product.images.map((item, itemIndex) => (
              <div className="gallery-frame" key={`${item.src}-${itemIndex}`}>
                <Image src={item.src} alt={item.alt} fill sizes="(max-width: 740px) 100vw, 50vw" preload={itemIndex === 0} unoptimized={item.src.startsWith("https://")} />
              </div>
            ))}
          </div>
          <WishlistButton slug={product.slug} name={product.name} />
          <button className="gallery-zoom icon-control" onClick={() => zoom.current?.showModal()} aria-label="Open fullscreen gallery"><Maximize2 aria-hidden="true" size={19} /></button>
        </div>
        {product.images.length > 1 && (
          <div className="gallery-controls">
            <button className="icon-control" onClick={() => slide(index - 1)} disabled={index <= 0} aria-label="Previous image"><ChevronLeft aria-hidden="true" /></button>
            <span aria-live="polite">{index + 1} / {product.images.length}</span>
            <button className="icon-control" onClick={() => slide(index + 1)} disabled={index >= product.images.length - 1} aria-label="Next image"><ChevronRight aria-hidden="true" /></button>
          </div>
        )}
        <dialog className="dialog zoom-dialog" ref={zoom} aria-label="Fullscreen image gallery">
          <button className="icon-control zoom-close" aria-label="Close fullscreen gallery" onClick={() => zoom.current?.close()}><X aria-hidden="true" /></button>
          <div className="zoom-frame"><Image src={image.src} alt={image.alt} fill sizes="(max-width: 56rem) calc(100vw - 2rem), 55rem" unoptimized={image.src.startsWith("https://")} /></div>
          {product.images.length > 1 && (
            <div className="gallery-controls">
              <button className="icon-control" aria-label="Previous fullscreen image" onClick={() => slide(index - 1)} disabled={index <= 0}><ChevronLeft aria-hidden="true" /></button>
              <span>{index + 1} / {product.images.length}</span>
              <button className="icon-control" aria-label="Next fullscreen image" onClick={() => slide(index + 1)} disabled={index >= product.images.length - 1}><ChevronRight aria-hidden="true" /></button>
            </div>
          )}
        </dialog>
      </div>
      <section className="product-info">
        <h1>{product.name}</h1>
        <div className="detail-price price-line">
          <span>{formatPrice(price)}</span>
          {product.mrp_minor != null && product.mrp_minor > price && <del>{formatPrice(product.mrp_minor)}</del>}
          <span className={quantity ? "stock-available" : "stock-out"} aria-live="polite">{quantity ? `${quantity} available` : "Out of stock"}</span>
        </div>
        {(colors.length > 1 || colors[0] !== "Standard") && <fieldset>
          <legend>{product.color_label || "Colour"}</legend>
          <div className="choices">
            {colors.map((value) => (
              <button key={value} className="choice" aria-pressed={color === value} onClick={() => {
                setColor(value);
                setSelected("");
                setNotice("");
              }}>{value}</button>
            ))}
          </div>
        </fieldset>}
        {(variants.length > 1 || variants[0]?.size !== "Standard") && <fieldset ref={sizes}>
          <legend>{product.option_label || "Size"}</legend>
          <div className="choices">
            {variants.map((option) => (
              <button className="choice" key={option.sku} disabled={option.stock === 0} aria-pressed={variant?.sku === option.sku} onClick={() => {
                setSelected(option.sku);
                setNotice("");
              }}>{option.size}</button>
            ))}
          </div>
        </fieldset>}
        {canPurchase && variants.some((option) => option.stock === 0) && <RestockButton product={product} color={color} />}
        <div className="purchase-bar">
          <p className="purchase-notice" role="status">{notice}</p>
          {canPurchase ? <button className="button button-dark" onClick={purchase}>Add to bag</button> : <RestockButton product={product} color={color} className="button button-dark" />}
          {notice === "Added to your bag." && <Link href="/bag" className="button button-outline">View bag</Link>}
        </div>
        <p className="product-description">{product.description}</p>
        {product.fabric && <details><summary>Fabric</summary><p>{product.fabric}</p></details>}
        {product.care && <details><summary>Care instructions</summary><p>{product.care}</p></details>}
      </section>
    </div>
  );
}
