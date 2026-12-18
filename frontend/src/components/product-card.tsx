import Image from "next/image";
import Link from "next/link";
import { detailPath, formatPrice, type Product } from "@/lib/catalog";
import { RestockButton } from "./restock-button";
import { WishlistButton } from "./wishlist-button";

export function ProductCard({ product, eager = false }: { product: Product; eager?: boolean }) {
  const image = product.images[0];
  const quantity = product.variants.reduce((total, option) => total + option.stock, 0);
  return (
    <article className="product-card">
      <div className="product-photo">
        <Link href={detailPath(product.slug)} aria-label={product.name}>
          <Image src={image.src} alt={image.alt} fill loading={eager ? "eager" : "lazy"} sizes="(max-width: 740px) 46vw, (max-width: 920px) 30vw, 23vw" unoptimized={image.src.startsWith("https://")} />
        </Link>
        <WishlistButton slug={product.slug} name={product.name} />
      </div>
      <div className="product-meta">
        <h3><Link href={detailPath(product.slug)}>{product.name}</Link></h3>
        <div className="price-line"><p>{formatPrice(product.price_minor)}</p><span className={quantity ? "stock-available" : "stock-out"}>{quantity ? `${quantity} available` : "Out of stock"}</span></div>
        {!quantity && <RestockButton product={product} />}
      </div>
    </article>
  );
}
