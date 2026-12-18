"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronUp, ImagePlus, Plus, Trash2 } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { detailPath, formatPrice, type CatalogImage, type Variant } from "@/lib/catalog";
import {
  api, dateLabel, localDateTime, minor, rupeeInput, save, slugify,
  type OwnerCategory, type OwnerProduct, type Page,
} from "@/lib/management";
import { Empty, Notice, Pager, SearchBox, Status } from "./management-ui";

type VariantDraft = { sku: string; size: string; color: string; stock: string; price: string };
const emptyVariant: VariantDraft = { sku: "", size: "", color: "", stock: "0", price: "" };
const itemPath = (slug: string) => `/owner/products/${encodeURIComponent(slug)}`;
const NEW_PRODUCT = "__new__";

function ProductPhoto({ image }: { image?: CatalogImage }) {
  return (
    <div className="manage-thumb">
      {image ? <Image src={image.src} alt={image.alt} fill sizes="52px" unoptimized /> : <ImagePlus size={18} aria-hidden="true" />}
    </div>
  );
}

function Images({ items, onChange, title, onUploading, limit = 16 }: {
  items: CatalogImage[]; onChange: (next: CatalogImage[]) => void; title: string; onUploading: (value: boolean) => void; limit?: number;
}) {
  const upload = useRef<HTMLInputElement>(null);
  const replace = useRef<HTMLInputElement>(null);
  const target = useRef<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function receive(files: FileList | null, index: number | null) {
    if (!files?.length || busy) return;
    setError(null);
    setBusy(true);
    onUploading(true);
    const next = [...items];
    try {
      for (const file of Array.from(files).slice(0, index === null ? limit - next.length : 1)) {
        if (file.size > 8 * 1024 * 1024) throw new Error(`${file.name} exceeds 8 MB.`);
        const photo = await api<CatalogImage>("/owner/images", { method: "POST", body: file });
        const labelled = { ...photo, alt: index === null ? title : (next[index].alt || title) };
        if (index === null) next.push(labelled);
        else next[index] = labelled;
      }
    } catch (failure) {
      setError(failure);
    } finally {
      onChange(next);
      setBusy(false);
      onUploading(false);
    }
  }

  function move(index: number, targetIndex: number) {
    const next = [...items];
    [next[index], next[targetIndex]] = [next[targetIndex], next[index]];
    onChange(next);
  }

  return (
    <fieldset className="manage-stack">
      <legend>{limit === 1 ? "Category image" : "Product photos"}</legend>
      {limit !== 1 && <p className="manage-muted">The first photo appears on the shop card. Upload up to 16 images, 8 MB each.</p>}
      <div className="manage-media-grid">
        {items.map((image, index) => (
          <div className="manage-media-card" key={`${image.src}-${index}`}>
            <div className="manage-preview"><Image src={image.src} alt={image.alt} fill sizes="192px" unoptimized />{index === 0 && limit !== 1 && <span>Main photo</span>}</div>
            <label className="field">Image description<input disabled={busy} value={image.alt} maxLength={250} onChange={(event) => onChange(items.map((photo, i) => i === index ? { ...photo, alt: event.target.value } : photo))} /></label>
            <div className="manage-buttons">
              {limit !== 1 && <>
                <button type="button" className="icon-control" aria-label={`Move photo ${index + 1} earlier`} disabled={busy || index === 0} onClick={() => move(index, index - 1)}><ChevronUp /></button>
                <button type="button" className="icon-control" aria-label={`Move photo ${index + 1} later`} disabled={busy || index === items.length - 1} onClick={() => move(index, index + 1)}><ChevronDown /></button>
              </>}
              <button type="button" className="text-link" disabled={busy} onClick={() => { target.current = index; replace.current?.click(); }}>Replace</button>
              <button type="button" className="icon-control" aria-label={`Remove photo ${index + 1}`} disabled={busy} onClick={() => onChange(items.filter((_, i) => i !== index))}><Trash2 /></button>
            </div>
          </div>
        ))}
      </div>
      <input type="file" ref={upload} className="manage-file" aria-label="Upload photos" accept="image/jpeg,image/png,image/webp,image/avif" multiple={limit > 1}
        onChange={(event) => { void receive(event.target.files, null); event.target.value = ""; }} />
      <input type="file" ref={replace} className="manage-file" aria-label="Replace photo" accept="image/jpeg,image/png,image/webp,image/avif"
        onChange={(event) => { void receive(event.target.files, target.current); event.target.value = ""; }} />
      <button type="button" className="button button-outline manage-back" onClick={() => upload.current?.click()} disabled={busy || items.length >= limit}><ImagePlus size={18} /> {busy ? "Uploading…" : "Upload photos"}</button>
      <Notice error={error} />
    </fieldset>
  );
}

export function OwnerProducts({ inventory = false }: { inventory?: boolean }) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
  const items = useQuery({
    queryKey: ["owner", "products", search, filter, page],
    queryFn: ({ signal }) => api<Page<OwnerProduct>>(`/owner/products?${new URLSearchParams({ q: search, state: filter, page: String(page) })}`, { signal }),
  });
  const detail = useQuery({
    queryKey: ["owner", "product", selected], enabled: !!selected && selected !== NEW_PRODUCT,
    queryFn: ({ signal }) => api<OwnerProduct>(itemPath(selected!), { signal }),
  });
  if (selected !== null) return (
    <div className="manage-stack">
      <button className="text-link manage-back" onClick={() => setSelected(null)}>Back to {inventory ? "inventory" : "products"}</button>
      {detail.isPending && selected !== NEW_PRODUCT && <p role="status">Loading product…</p>}
      <Notice error={detail.error} />
      {inventory && detail.data && <StockEditor product={detail.data} />}
      {!inventory && (selected === NEW_PRODUCT || detail.data) && <ProductEditor key={selected} product={detail.data} finish={() => setSelected(null)} />}
    </div>
  );
  return (
    <>
      <div className="manage-toolbar">
        <SearchBox label="Find a product or SKU" onSearch={(value) => { setSearch(value); setPage(1); }} />
        <div className="manage-buttons">
          <select aria-label="Product filter" value={filter} onChange={(event) => { setFilter(event.target.value); setPage(1); }}>
            <option value="all">All products</option><option value="active">Active</option>
            {inventory ? <><option value="low">Low stock</option><option value="out">Sold-out variants</option></> : <option value="archived">Archived or draft</option>}
          </select>
          {!inventory && <button className="button button-dark" onClick={() => setSelected(NEW_PRODUCT)}><Plus size={18} /> Add product</button>}
        </div>
      </div>
      {items.isPending && <p role="status">Loading products…</p>}
      <Notice error={items.error} />
      {items.data?.items.length === 0 && <Empty title="No matching products"><p>{search || filter !== "all" ? "Try a different search or filter." : "Add your first product from Products."}</p></Empty>}
      <div className="manage-rows">
        {items.data?.items.map((product) => {
          const total = product.variants.reduce((sum, variant) => sum + variant.stock, 0);
          return (
            <article className="manage-row" key={product.slug}>
              <div className="manage-row-item"><ProductPhoto image={product.images[0]} /><div><strong>{product.name}</strong><small>{product.variants.length} variants · {formatPrice(product.price_minor)}</small></div></div>
              <div className="manage-buttons"><Status value={!product.active ? "archived" : total ? "active" : "out_of_stock"} /><span>{total} available</span></div>
              <button className="button button-outline" aria-label={`${inventory ? "Manage stock for" : "Edit"} ${product.name}`} onClick={() => setSelected(product.slug)}>{inventory ? "Manage stock" : "Edit product"}</button>
            </article>
          );
        })}
      </div>
      <Pager data={items.data} onPage={setPage} />
      {inventory && <RestockQueue />}
    </>
  );
}

function ProductEditor({ product, finish }: { product?: OwnerProduct; finish: () => void }) {
  const cache = useQueryClient();
  const [photos, setPhotos] = useState(product?.images ?? []);
  const [uploading, setUploading] = useState(false);
  const [variants, setVariants] = useState<VariantDraft[]>(product?.variants.map((item) => ({
    sku: item.sku, size: item.size, color: item.color, stock: String(item.stock), price: item.price_minor == null ? "" : rupeeInput(item.price_minor),
  })) ?? [{ ...emptyVariant }]);
  const [name, setName] = useState(product?.name ?? "");
  const [optionLabel, setOptionLabel] = useState(product?.option_label ?? "Size");
  const [colorLabel, setColorLabel] = useState(product?.color_label ?? "Colour");
  const [error, setError] = useState<unknown>(null);
  const categories = useQuery({ queryKey: ["owner", "categories"], queryFn: ({ signal }) => api<OwnerCategory[]>("/owner/categories", { signal }) });
  const write = useMutation({
    mutationFn: (data: unknown) => save<OwnerProduct>(product ? itemPath(product.slug) : "/owner/products", product ? "PUT" : "POST", data),
    onSuccess: () => { void cache.invalidateQueries({ queryKey: ["owner"] }); finish(); },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (uploading) return;
    setError(null);
    const values = new FormData(event.currentTarget);
    const value = (key: string) => String(values.get(key) || "").trim();
    try {
      const slug = product?.slug || value("slug") || slugify(name);
      if (!slug) throw new Error("Enter a product URL using letters or numbers.");
      if (!photos.length) throw new Error("Upload at least one photo.");
      const options: Variant[] = variants.map((item) => {
        const size = item.size.trim() || "Standard";
        const color = item.color.trim() || "Standard";
        return {
          sku: item.sku.trim() || [slug, slugify(color), slugify(size)].filter(Boolean).join("-").toUpperCase(),
          color, size, stock: Number(item.stock), price_minor: item.price ? minor(item.price) : null,
        };
      });
      write.mutate({
        slug, name: name.trim(), category_slug: value("category"), description: value("description"),
        fabric: value("fabric"), care: value("care"), price_minor: minor(value("price")),
        mrp_minor: value("mrp") ? minor(value("mrp")) : null,
        option_label: optionLabel.trim() || "Size", color_label: colorLabel.trim() || "Colour",
        featured: values.has("featured"), active: values.has("active"), revision: product?.revision ?? 0,
        published_at: value("publish") ? new Date(value("publish")).toISOString() : new Date().toISOString(),
        variants: options, images: photos.map((photo) => ({ ...photo, alt: photo.alt.trim() || name.trim() })),
      });
    } catch (failure) { setError(failure); }
  }

  return (
    <form className="manage-panel manage-stack" onSubmit={submit}>
      <div className="manage-toolbar"><h3>{product ? "Edit product" : "Add product"}</h3>{product?.active && <Link className="text-link" href={detailPath(product.slug)} target="_blank" rel="noopener">View product</Link>}</div>
      <div className="manage-form-grid">
        <label className="field">Product name<input value={name} onChange={(event) => setName(event.target.value)} required maxLength={140} /></label>
        {!product && <label className="field">Product URL <small>(optional)</small><input name="slug" placeholder={slugify(name) || "linen-kurta"} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" maxLength={100} /></label>}
        <label className="field">Category<select name="category" required defaultValue={product?.category_slug || ""}><option value="">Choose category</option>{categories.data?.filter((category) => category.active || category.slug === product?.category_slug).map((category) => <option key={category.slug} value={category.slug}>{category.label}</option>)}</select></label>
        <label className="field">Selling price (₹)<input name="price" type="number" min="0" step=".01" required defaultValue={product && rupeeInput(product.price_minor)} /></label>
        <label className="field">MRP (₹) <small>(optional)</small><input name="mrp" type="number" min="0" step=".01" defaultValue={product?.mrp_minor != null ? rupeeInput(product.mrp_minor) : ""} /></label>
        <label className="field">Fabric<input name="fabric" maxLength={200} defaultValue={product?.fabric} /></label>
        <label className="field manage-span">Description<textarea name="description" rows={3} maxLength={5000} required defaultValue={product?.description} /></label>
        <label className="field manage-span">Care instructions<textarea name="care" rows={2} maxLength={1000} defaultValue={product?.care} /></label>
        <label className="field">Publish date and time <small>(optional)</small><input name="publish" type="datetime-local" defaultValue={product ? localDateTime(product.published_at) : ""} /></label>
        <div className="manage-stack"><label className="check-field"><input name="active" type="checkbox" defaultChecked={product?.active ?? true} /> Publish to storefront</label><label className="check-field"><input name="featured" type="checkbox" defaultChecked={product?.featured} /> Feature on the homepage</label></div>
      </div>
      <Images items={photos} onChange={setPhotos} title={name} onUploading={setUploading} />
      <fieldset className="manage-stack">
        <legend>Product options and inventory</legend>
        <p className="manage-muted">Rename Size or Colour to suit the product, such as Dimensions or Finish. Leave option values blank for an item with one standard version.</p>
        <div className="manage-form-grid">
          <label className="field">First option label<input value={optionLabel} onChange={(event) => setOptionLabel(event.target.value)} maxLength={30} placeholder="Size or Dimensions" /></label>
          <label className="field">Second option label<input value={colorLabel} onChange={(event) => setColorLabel(event.target.value)} maxLength={30} placeholder="Colour or Finish" /></label>
        </div>
        {variants.map((item, index) => (
          <div className="variant-edit" key={index}>
            {([
              ["size", optionLabel.trim() || "Size", "text"], ["color", colorLabel.trim() || "Colour", "text"], ["sku", "SKU", "text"],
              ["stock", "Stock", "number"], ["price", "Price override (₹)", "number"],
            ] as const).map(([field, label, type]) => (
              <label className="field" key={field}>{label}<input aria-label={`${label} for variant ${index + 1}`} type={type}
                value={item[field]} required={field === "stock"} min={type === "number" ? "0" : undefined}
                step={field === "price" ? ".01" : "1"} maxLength={field === "sku" ? 64 : field === "size" ? 24 : field === "color" ? 40 : undefined}
                onChange={(event) => setVariants(variants.map((row, i) => i === index ? { ...row, [field]: event.target.value } : row))} /></label>
            ))}
            <button type="button" className="icon-control" aria-label={`Remove variant ${index + 1}`} disabled={variants.length <= 1} onClick={() => setVariants(variants.filter((_, i) => i !== index))}><Trash2 /></button>
          </div>
        ))}
        <button type="button" className="button button-outline manage-back" disabled={variants.length >= 100} onClick={() => setVariants([...variants, { ...emptyVariant }])}><Plus size={17} /> Add variant</button>
      </fieldset>
      <Notice error={error || write.error || categories.error} />
      <div className="manage-buttons"><button className="button button-dark" disabled={write.isPending || uploading}>Save product</button><button type="button" className="button button-outline" disabled={uploading} onClick={finish}>Cancel</button></div>
    </form>
  );
}

function StockEditor({ product }: { product: OwnerProduct }) {
  const cache = useQueryClient();
  const [message, setMessage] = useState("");
  const change = useMutation({
    mutationFn: (data: unknown) => save<OwnerProduct>(`${itemPath(product.slug)}/stock`, "POST", data),
    onSuccess: (updated) => {
      cache.setQueryData(["owner", "product", product.slug], updated);
      void cache.invalidateQueries({ queryKey: ["owner"] });
      setMessage("Stock updated.");
    },
  });
  return (
    <>
      <section className="manage-panel manage-stack">
        <h3>{product.name}</h3>
        <ul className="manage-list">{product.variants.map((item) => <li key={item.sku}><div><strong>{item.color} · {item.size}</strong><small>{item.sku}</small></div><strong>{item.stock ? `${item.stock} available` : "Out of stock"}</strong></li>)}</ul>
        <form className="manage-stack" onSubmit={(event) => {
          event.preventDefault(); setMessage("");
          const form = new FormData(event.currentTarget);
          const units = Number(form.get("units"));
          change.mutate({ revision: product.revision, sku: form.get("sku"), delta: form.get("direction") === "remove" ? -units : units, reason: form.get("reason") });
        }}>
          <h3>Adjust stock</h3>
          <div className="manage-form-grid">
            <label className="field">Variant<select name="sku" required>{product.variants.map((item) => <option key={item.sku} value={item.sku}>{item.color} · {item.size} · {item.sku}</option>)}</select></label>
            <label className="field">Adjustment<select name="direction"><option value="add">Add units</option><option value="remove">Remove units</option></select></label>
            <label className="field">Units<input type="number" name="units" min="1" max="1000000" step="1" required /></label>
            <label className="field">Reason<input name="reason" required maxLength={250} placeholder="New stock received" /></label>
          </div>
          <Notice error={change.error} />
          {message && <p className="manage-success" role="status">{message}</p>}
          <button className="button button-dark manage-back" disabled={change.isPending}>Update stock</button>
        </form>
      </section>
      <section className="manage-panel">
        <h3>Recent stock changes</h3>
        {product.stock_history.length ? <ul className="manage-list">{product.stock_history.map((item, index) => <li key={`${item.at}-${index}`}><div><strong>{item.sku}</strong><small>{item.reason} · {item.actor} · {dateLabel(item.at)}</small></div><span>{item.before} → {item.after}</span></li>)}</ul> : <p className="manage-muted">No stock changes recorded.</p>}
      </section>
    </>
  );
}

export function OwnerCategories() {
  const cache = useQueryClient();
  const [editing, setEditing] = useState<OwnerCategory | "new" | null>(null);
  const [photos, setPhotos] = useState<CatalogImage[]>([]);
  const [uploading, setUploading] = useState(false);
  const categories = useQuery({ queryKey: ["owner", "categories"], queryFn: ({ signal }) => api<OwnerCategory[]>("/owner/categories", { signal }) });
  const change = useMutation({
    mutationFn: (data: { path: string; method: "POST" | "PUT"; body: unknown }) => save(data.path, data.method, data.body),
    onSuccess: () => {
      void cache.invalidateQueries({ queryKey: ["owner"] });
      void cache.invalidateQueries({ queryKey: ["public-categories"] });
      setEditing(null);
    },
  });
  const item = editing && editing !== "new" ? editing : null;
  return (
    <>
      <Notice error={categories.error || change.error} />
      {editing ? (
        <form className="manage-panel manage-stack" onSubmit={(event) => {
          event.preventDefault();
          if (uploading) return;
          const data = new FormData(event.currentTarget);
          const label = String(data.get("label")).trim();
          change.mutate({
            path: item ? `/owner/categories/${encodeURIComponent(item.slug)}` : "/owner/categories", method: item ? "PUT" : "POST",
            body: { label, slug: item?.slug || String(data.get("slug") || "").trim() || slugify(label),
              description: data.get("description"), parent_slug: data.get("parent") || null,
              image: photos[0] ? { ...photos[0], alt: photos[0].alt.trim() || label } : null,
              sort_order: Number(data.get("sort")), active: data.has("active"), revision: item?.revision ?? 0 },
          });
        }}>
          <h3>{item ? "Edit category" : "Add category"}</h3>
          <div className="manage-form-grid">
            <label className="field">Category name<input name="label" required maxLength={100} defaultValue={item?.label} placeholder="Curtains, accessories or another category" /></label>
            {!item && <label className="field">Category URL <small>(optional)</small><input name="slug" pattern="[a-z0-9]+(?:-[a-z0-9]+)*" maxLength={100} /></label>}
            <label className="field">Parent category<select name="parent" defaultValue={item?.parent_slug || ""}><option value="">Top-level category</option>{categories.data?.filter((category) => category.slug !== item?.slug && category.active).map((category) => <option key={category.slug} value={category.slug}>{category.label}</option>)}</select></label>
            <label className="field">Sort order<input name="sort" type="number" min="0" max="9999" defaultValue={item?.sort_order || 0} required /></label>
            <label className="field manage-span">Description<textarea name="description" maxLength={500} defaultValue={item?.description} /></label>
            <label className="check-field"><input name="active" type="checkbox" defaultChecked={item?.active ?? true} /> Show category</label>
          </div>
          <Images items={photos} onChange={setPhotos} title={item?.label ?? ""} onUploading={setUploading} limit={1} />
          <div className="manage-buttons"><button className="button button-dark" disabled={change.isPending || uploading}>Save category</button><button type="button" className="button button-outline" disabled={uploading} onClick={() => { change.reset(); setEditing(null); }}>Cancel</button></div>
        </form>
      ) : (
        <>
          <button className="button button-dark manage-add" onClick={() => { setPhotos([]); setEditing("new"); }}><Plus size={17} /> Add category</button>
          {categories.isPending && <p role="status">Loading categories…</p>}
          {categories.data?.length === 0 && <Empty title="No categories yet" />}
          <div className="manage-rows">{categories.data?.map((category) => (
            <article className="manage-row" key={category.slug}>
              <div className="manage-row-item"><ProductPhoto image={category.image ?? undefined} /><div><strong>{category.label}</strong><small>{category.parent_slug ? categories.data.find((row) => row.slug === category.parent_slug)?.label : "Top-level category"}</small></div></div>
              <Status value={category.active ? "active" : "archived"} />
              <button className="button button-outline" onClick={() => { setPhotos(category.image ? [category.image] : []); setEditing(category); }}>Edit category</button>
            </article>
          ))}</div>
        </>
      )}
    </>
  );
}

type RestockRequest = { id: string; name: string; email: string | null; size: string | null; color: string | null; ready: boolean; sent: boolean; created_at: string };

function RestockQueue() {
  const [page, setPage] = useState(1);
  const queue = useQuery({
    queryKey: ["owner", "restock", page], refetchInterval: 20_000,
    queryFn: ({ signal }) => api<Page<RestockRequest>>(`/owner/restock?page=${page}`, { signal }),
  });
  return (
    <section className="manage-panel manage-add">
      <h3>Restock requests</h3>
      <Notice error={queue.error} />
      {queue.isPending && <p role="status">Loading requests…</p>}
      {queue.data?.items.length === 0 && <p className="manage-muted">No restock requests yet.</p>}
      <ul className="manage-list">
        {queue.data?.items.map((row) => (
          <li key={row.id}><div><strong>{row.name}</strong><small>{[row.color, row.size, row.email].filter(Boolean).join(" · ")}</small></div><Status value={row.sent ? "email_sent" : row.ready ? "restocked" : "waiting"} /></li>
        ))}
      </ul>
      <Pager data={queue.data} onPage={setPage} />
    </section>
  );
}
