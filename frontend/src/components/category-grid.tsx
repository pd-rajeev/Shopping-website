import Image from "next/image";
import Link from "next/link";
import type { Category } from "@/lib/catalog";

export function CategoryGrid({ items }: { items: Category[] }) {
  const names = new Map(items.map(({ slug, label }) => [slug, label]));
  return (
    <div className="category-grid">
      {items.map(({ slug, label, description, image, parent_slug }) => (
        <Link className="category-card" href={`/shop?category=${encodeURIComponent(slug)}`} key={slug}>
          <div className="category-copy">
            {parent_slug && names.has(parent_slug) && <small className="category-parent">{names.get(parent_slug)}</small>}
            <h3>{label}</h3>
            {description && <p>{description}</p>}
            <span className="category-action">Explore collection</span>
          </div>
          {image && (
            <div className="category-photo">
              <Image src={image.src} alt={image.alt} fill sizes="(max-width: 850px) 45vw, 24vw" unoptimized={image.src.startsWith("https://")} />
            </div>
          )}
        </Link>
      ))}
    </div>
  );
}
