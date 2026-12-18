import "server-only";
import { productApiPath, type Category, type Product, type ProductPage } from "./catalog";

const baseUrl = process.env.SOUNDARYA_API_URL || "http://127.0.0.1:8000";

async function api(path: string) {
  return fetch(new URL(path, baseUrl), { cache: "no-store", signal: AbortSignal.timeout(8000) });
}

export async function categories(): Promise<Category[]> {
  const response = await api("/api/v1/categories");
  if (!response.ok) throw new Error("Categories are temporarily unavailable.");
  return response.json();
}

export async function products(params: URLSearchParams): Promise<ProductPage> {
  const response = await api(`/api/v1/products?${params}`);
  if (!response.ok) throw new Error("The catalog is temporarily unavailable.");
  return response.json();
}

export async function product(slug: string): Promise<Product | null> {
  const response = await api(productApiPath(slug));
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("This product is temporarily unavailable.");
  return response.json();
}
