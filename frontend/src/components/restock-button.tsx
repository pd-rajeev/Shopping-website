"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, X } from "lucide-react";
import Link from "next/link";
import { useRef, type FormEvent } from "react";
import type { Product } from "@/lib/catalog";
import { save } from "@/lib/management";
import { Notice } from "./management-ui";

export function RestockButton({ product, color, className = "text-link" }: { product: Product; color?: string; className?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const cache = useQueryClient();
  const stockouts = product.variants.filter((variant) => variant.stock === 0);
  const preferred = stockouts.find((variant) => variant.color === color) ?? stockouts[0];
  const account = useQuery({
    queryKey: ["account"],
    queryFn: async ({ signal }): Promise<{ role: string; name: string } | null> => {
      const response = await fetch("/api/v1/auth/me", { cache: "no-store", signal });
      if (response.status === 401) return null;
      if (!response.ok) throw new Error("Could not check your session.");
      return response.json();
    },
  });
  const watch = useMutation({
    mutationFn: (data: { sku: string; email: string | null }) =>
      save<{ in_app: boolean; email_delivery: boolean }>(`/products/${encodeURIComponent(product.slug)}/restock`, "POST", data),
    onSuccess: () => { void cache.invalidateQueries({ queryKey: ["customer", "restock"] }); },
  });
  const signedIn = account.data?.role === "customer";
  if (!preferred) return null;
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    watch.mutate({ sku: String(data.get("variant")), email: String(data.get("email") || "").trim() || null });
  }
  return (
    <>
      <button type="button" className={className} aria-haspopup="dialog" aria-label={`Notify me when ${product.name} is back in stock`}
        onClick={() => { watch.reset(); dialog.current?.showModal(); }}>
        <Bell size={16} aria-hidden="true" /> Notify me
      </button>
      <dialog className="dialog" ref={dialog} aria-label={`Restock alert for ${product.name}`}>
        <div className="dialog-head">
          <h2>Restock alert</h2>
          <button type="button" className="icon-control" aria-label="Close restock alert" onClick={() => dialog.current?.close()}><X aria-hidden="true" /></button>
        </div>
        {watch.data ? (
          <div className="manage-stack">
            <p role="status">{watch.data.email_delivery ? "We’ll email you when this variant is back in stock." : watch.data.in_app ? "Alert saved. Check Restock alerts in your account when this variant is back in stock." : "Request saved. Email delivery is unavailable at the moment."}</p>
            {watch.data.in_app && <Link className="text-link" href="/account?view=alerts" onClick={() => dialog.current?.close()}>View your alerts</Link>}
            <button type="button" className="button button-outline manage-back" onClick={() => dialog.current?.close()}>Done</button>
          </div>
        ) : (
          <form onSubmit={submit}>
            <p className="manage-muted manage-add">{product.name}</p>
            <label className="field">Sold-out variant<select name="variant" defaultValue={preferred.sku} key={preferred.sku}>
              {stockouts.map((variant) => <option key={variant.sku} value={variant.sku}>
                {[variant.color, variant.size].filter((value) => value !== "Standard").join(" · ") || "Standard"}
              </option>)}
            </select></label>
            <label className="field">Email{signedIn && <small>(optional)</small>}<input name="email" type="email" autoComplete="email" required={!signedIn} maxLength={254} /></label>
            {signedIn && <p className="manage-muted">You can follow this alert in your account.</p>}
            <Notice error={watch.error} />
            <button className="button button-dark manage-add" disabled={watch.isPending}>Save restock alert</button>
          </form>
        )}
      </dialog>
    </>
  );
}
