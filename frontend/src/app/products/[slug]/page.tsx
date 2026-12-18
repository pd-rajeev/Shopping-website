import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ProductDetail } from "@/components/product-detail";
import { product } from "@/lib/server-catalog";

const getProduct = cache(product);
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const item = await getProduct((await params).slug);
  return item ? { title: item.name, description: item.description } : { title: "Product unavailable" };
}

export default async function ProductPage({ params }: Props) {
  const item = await getProduct((await params).slug);
  if (!item) notFound();
  return (
    <div className="wrap page-space detail-page">
      <Link href="/shop" className="text-link back-to-shop">Shop the collection</Link>
      <ProductDetail product={item} />
    </div>
  );
}
