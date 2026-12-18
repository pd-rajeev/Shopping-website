import Image from "next/image";
import Link from "next/link";
import { CategoryGrid } from "@/components/category-grid";
import { ProductCard } from "@/components/product-card";
import { categories, products } from "@/lib/server-catalog";

export default async function Home() {
  const [catalog, allCategories] = await Promise.all([
    products(new URLSearchParams({ featured: "true", page_size: "4" })),
    categories(),
  ]);
  const topCategories = allCategories.filter((category) => !category.parent_slug);
  const hasMoreDepartments = topCategories.some((category) => !["women", "men"].includes(category.slug));
  const hero = catalog.demo
    ? { src: "/demo/hero.webp", alt: "Sage cotton and ivory linen styled in a sandstone courtyard" }
    : catalog.items[0]?.images[0];

  return (
    <>
      {catalog.demo && <div className="preview-banner">Storefront preview · Sample collection</div>}
      <div className="wrap">
        <section className={`hero${hero ? "" : " hero-without-photo"}`}>
          <div className="hero-copy">
            {hasMoreDepartments ? <h1>Find your next<br /><em>favourite.</em></h1> : <h1>Everyday,<br /><em>beautifully</em><br className="hero-break" /> dressed.</h1>}
            <p>{hasMoreDepartments ? "Browse the Soundarya Readymades collections." : "Explore ready-to-wear collections for women and men."}</p>
            <Link href="/shop" className="button button-dark">Explore the collection</Link>
          </div>
          {hero && (
            <div className="hero-photo">
              <Image src={hero.src} alt={hero.alt} fill sizes="(max-width: 740px) 100vw, 60vw" preload unoptimized={hero.src.startsWith("https://")} />
            </div>
          )}
        </section>
        {topCategories.length > 0 && (
          <section className="home-section" aria-labelledby="category-title">
            <div className="section-heading">
              <h2 id="category-title">Shop by category</h2>
              <Link className="text-link" href="/categories">All categories</Link>
            </div>
            <CategoryGrid items={topCategories} />
          </section>
        )}
        {catalog.items.length > 0 && (
          <section className="home-section" aria-labelledby="featured-title">
            <div className="section-heading">
              <h2 id="featured-title">Featured pieces</h2>
              <Link className="text-link" href="/shop">View all</Link>
            </div>
            <div className="product-grid">
              {catalog.items.map((product) => <ProductCard key={product.slug} product={product} />)}
            </div>
          </section>
        )}
      </div>
    </>
  );
}
