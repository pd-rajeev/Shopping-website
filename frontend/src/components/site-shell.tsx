"use client";

import { useQuery } from "@tanstack/react-query";
import { Grid2X2, Heart, House, Package, Search, ShoppingBag, UserRound, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import type { Category } from "@/lib/catalog";
import { api } from "@/lib/management";
import { useShopState } from "./shop-state";

export function Wordmark() {
  return (
    <Link href="/" className="wordmark" aria-label="Soundarya Readymades home">
      <span>Soundarya</span><span>Readymades</span>
    </Link>
  );
}

const mobileLinks = [
  { path: "/", label: "Home", Icon: House },
  { path: "/categories", label: "Categories", Icon: Grid2X2 },
  { path: "/wishlist", label: "Wishlist", Icon: Heart },
  { path: "/account/orders", label: "Orders", Icon: Package },
  { path: "/account", label: "Account", Icon: UserRound },
];

export function SiteHeader() {
  const search = useRef<HTMLDialogElement>(null);
  const pathname = usePathname();
  const { bag } = useShopState();
  const ownerPage = pathname === "/owner" || pathname.startsWith("/owner/");
  const checkoutPage = pathname === "/checkout";
  const categories = useQuery({
    queryKey: ["public-categories"], enabled: !ownerPage, staleTime: 30_000,
    queryFn: ({ signal }) => api<Category[]>("/categories", { signal }),
  });
  const departments = categories.data?.filter((category) => !category.parent_slug).slice(0, 3) ?? [];
  const quantity = bag.reduce((total, line) => total + line.quantity, 0);
  if (ownerPage) return null;
  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="header">
        <div className="wrap header-inner">
          <Wordmark />
          <nav className="desktop-nav" aria-label="Shop">
            <Link href="/shop">Shop All</Link>
            {departments.map((category) => (
              <Link className="nav-category" key={category.slug} href={`/shop?category=${encodeURIComponent(category.slug)}`}><span>{category.label}</span></Link>
            ))}
            <Link href="/categories">Categories</Link>
          </nav>
          <div className="header-tools">
            <button className="icon-control" aria-label="Search products" onClick={() => search.current?.showModal()}>
              <Search aria-hidden="true" />
            </button>
            <Link className="icon-control desktop-tool" href="/wishlist" aria-label="Wishlist"><Heart aria-hidden="true" /></Link>
            <Link className="icon-control desktop-tool" href="/account" aria-label="Account"><UserRound aria-hidden="true" /></Link>
            <Link className="icon-control bag-link" href="/bag" aria-label={`Shopping bag, ${quantity} items`}>
              <ShoppingBag aria-hidden="true" />
              {quantity > 0 && <span aria-hidden="true" className="bag-count">{quantity}</span>}
            </Link>
          </div>
        </div>
      </header>
      {!checkoutPage && <nav aria-label="Mobile navigation" className="mobile-nav">
          {mobileLinks.map(({ path, label, Icon }) => {
            const current = pathname === path;
            return (
              <Link href={path} key={path} aria-current={current ? "page" : undefined}>
                <Icon aria-hidden="true" /><span>{label}</span>
              </Link>
            );
          })}
      </nav>}
      <dialog ref={search} className="dialog search-dialog" aria-labelledby="search-title">
        <div className="dialog-head">
          <h2 id="search-title">Search the collection</h2>
          <button className="icon-control" aria-label="Close search" onClick={() => search.current?.close()}>
            <X aria-hidden="true" />
          </button>
        </div>
        <form action="/shop" className="search-form" onSubmit={() => search.current?.close()}>
          <label className="sr-only" htmlFor="site-search">Search products</label>
          <input id="site-search" name="q" type="search" maxLength={100} placeholder="Search by product name" autoFocus />
          <button className="button button-dark" type="submit">Search</button>
        </form>
      </dialog>
    </>
  );
}

export function SiteFooter() {
  const pathname = usePathname();
  if (pathname === "/owner" || pathname.startsWith("/owner/")) return null;
  return (
    <footer className="footer">
      <div className="wrap footer-inner">
        <Wordmark />
        <nav aria-label="Footer" className="footer-links">
          <Link href="/shop">Shop all</Link>
          <Link href="/categories">Categories</Link>
          <a href="https://www.instagram.com/_soundarya__readymades_" rel="noopener noreferrer" target="_blank">Instagram</a>
        </nav>
      </div>
    </footer>
  );
}
