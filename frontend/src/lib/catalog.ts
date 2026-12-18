export type CatalogImage = { src: string; alt: string };
export type Category = {
  slug: string;
  label: string;
  description: string;
  parent_slug: string | null;
  image: CatalogImage | null;
};
export type Variant = {
  sku: string;
  size: string;
  color: string;
  stock: number;
  price_minor: number | null;
};
export type Product = {
  slug: string;
  name: string;
  category_slug: string;
  description: string;
  fabric: string;
  care: string;
  price_minor: number;
  mrp_minor?: number | null;
  option_label?: string;
  color_label?: string;
  featured: boolean;
  images: CatalogImage[];
  variants: Variant[];
};
export type ProductPage = {
  items: Product[];
  total: number;
  page: number;
  page_size: number;
  demo: boolean;
  options: string[];
};

const rupees = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function formatPrice(minor: number) {
  return rupees.format(minor / 100);
}

export function detailPath(slug: string) {
  return `/products/${encodeURIComponent(slug)}`;
}

export function productApiPath(slug: string) {
  return `/api/v1${detailPath(slug)}`;
}
